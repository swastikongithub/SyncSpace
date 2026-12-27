// The landing page's story, played on real Yjs replicas (lib/replica-network.js): what the light
// table shows is always the replicas' actual text, merged by Yjs, never a drawing of it.
//
// Each chapter is a list of actions: people typing (one character at a time, through their own
// replica and the simulated network), devices going offline, devices reconnecting. Entering a
// chapter rebuilds the replicas as the earlier chapters left them, at once, then plays that
// chapter's actions; so scrolling back up replays a chapter instead of leaving a muddle.
import * as Y from 'yjs';

export const STORY_BASE = 'Lab meeting moved to Thursday. Bring the results.';

export const PEOPLE = {
  you: { device: 'laptop', name: 'You' },
  ana: { device: 'phone', name: 'Ana' },
};

export const STORY = [
  // Ana adds a line while the page opens: it reaches every copy as she types.
  { chapter: 'hero', actions: [{ type: [{ who: 'ana', at: 'end', text: '\nRoom 214 is booked from two.' }] }] },
  // Both of you type at once, in different places; every copy gets both.
  {
    chapter: 'together',
    actions: [
      {
        type: [
          { who: 'you', after: 'the results.', text: ' I’ll bring the spare thermometer.' },
          { who: 'ana', at: 'end', text: '\nBen has the samples.' },
        ],
      },
    ],
  },
  // Your laptop loses the connection. You keep writing; so does Ana.
  {
    chapter: 'offline',
    actions: [
      { offline: 'laptop' },
      {
        type: [
          { who: 'you', at: 'end', text: '\nMethod: weigh the cup first, then the block.' },
          { who: 'ana', after: 'from two.', text: ' Bring a coat.' },
        ],
      },
    ],
  },
  // The connection returns: the copies exchange exactly what each lacks.
  { chapter: 'stored', actions: [{ wait: 500 }, { online: 'laptop' }] },
  { chapter: 'history', actions: [] },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function insertionPoint(network, device, spec) {
  const text = network.text(device);
  if (spec.at === 'end') return text.length;
  const found = text.indexOf(spec.after);
  return found < 0 ? text.length : found + spec.after.length;
}

/** The text of the page after the given chapters, played instantly on a scratch network. */
export function storyTextAfter(createNetwork, chapters) {
  const network = createNetwork({ seed: STORY_BASE, latency: 0 });
  network.instantly(() => {
    for (const { actions } of STORY.filter((entry) => chapters.includes(entry.chapter))) {
      for (const action of actions) applyInstantly(network, action);
    }
  });
  return network.text('server');
}

function applyInstantly(network, action) {
  if (action.offline) network.setOnline(action.offline, false);
  if (action.online) network.setOnline(action.online, true);
  for (const typed of action.type ?? []) {
    const { device } = PEOPLE[typed.who];
    network.insert(device, insertionPoint(network, device, typed), typed.text);
  }
}

/**
 * @param {ReturnType<import('../../lib/replica-network.js').createReplicaNetwork>} network
 * @param {{ keystroke?: number, random?: () => number }} options  keystroke: ms between characters
 */
export function createStoryPlayer(network, { keystroke = 55, random = Math.random } = {}) {
  let run = 0;
  const listeners = new Set();
  /** who -> { device, position (Y.RelativePosition), typing, until (ms timestamp) } */
  const carets = new Map();
  const notify = () => listeners.forEach((listener) => listener());

  async function typeOut(typed, mine) {
    const { device } = PEOPLE[typed.who];
    let at = insertionPoint(network, device, typed);
    for (const character of typed.text) {
      if (mine !== run) return;
      at = network.insert(device, at, character);
      const ytext = network.docs[device].getText('page');
      carets.set(typed.who, { device, position: Y.createRelativePositionFromTypeIndex(ytext, at), typing: true, until: Infinity });
      notify();
      if (keystroke > 0) await sleep(character === ' ' ? keystroke * 0.5 : keystroke * (0.7 + random() * 0.6));
    }
    const caret = carets.get(typed.who);
    if (caret && mine === run) {
      carets.set(typed.who, { ...caret, typing: false, until: performance.now() + 1600 });
      notify();
    }
  }

  async function play(action, mine) {
    if (action.wait) return sleep(action.wait);
    if (action.offline || action.online) {
      applyInstantly(network, action);
      notify();
      return keystroke > 0 ? sleep(450) : undefined;
    }
    // Several people typing at once, the second starting a moment after the first.
    return Promise.all(action.type.map((typed, index) => (keystroke > 0 ? sleep(index * 420) : Promise.resolve()).then(() => typeOut(typed, mine))));
  }

  return {
    /**
     * Rebuilds the replicas as the chapters before `chapter` left them, then plays `chapter`
     * (instantly when `animate` is false). Unknown chapters get the whole story at once.
     * Resolves when the chapter has finished playing or another chapter was entered.
     */
    async enter(chapter, { animate = true } = {}) {
      run += 1;
      const mine = run;
      carets.clear();
      network.reset(STORY_BASE);
      const index = STORY.findIndex((entry) => entry.chapter === chapter);
      const before = index < 0 ? STORY : STORY.slice(0, index);
      network.instantly(() => before.forEach(({ actions }) => actions.forEach((action) => applyInstantly(network, action))));
      notify();
      if (index < 0) return;
      if (!animate) {
        network.instantly(() => STORY[index].actions.forEach((action) => applyInstantly(network, action)));
        notify();
        return;
      }
      for (const action of STORY[index].actions) {
        if (mine !== run) return;
        await play(action, mine);
      }
    },

    /** Stops whatever is playing (the replicas keep their current text). */
    stop() {
      run += 1;
    },

    /** Carets to draw: who, which device's replica holds the position, and whether still typing. */
    carets(now = performance.now()) {
      return [...carets.entries()].filter(([, caret]) => caret.until > now).map(([who, caret]) => ({ who, ...caret }));
    },

    typing(who) {
      return carets.get(who)?.typing ?? false;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
