// Runs the light table: plays the story's chapter as it is scrolled to, and hands the table the
// demo's copies when that is in view. Loaded after the page has painted, because it brings Yjs
// and ScrollTrigger; until then the table shows its opening page.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { createReplicaNetwork } from '../../lib/replica-network.js';
import { reducedMotion, TIME } from '../../ui/motion.js';
import { readPages, takeStock } from './pages.js';
import { OPENING_TEXT, SHEET_IDS, SHEET_SPECS, TIMING, VERSION_SPECS } from './sheet-specs.js';
import { createStoryPlayer, storyTextAfter } from './story.js';

gsap.registerPlugin(ScrollTrigger);

const sheetOf = (device) => SHEET_IDS.find((id) => SHEET_SPECS[id].device === device);

/**
 * @param {ReturnType<typeof import('./stage-store.js').createStageStore>} store
 * @returns {{ demo: ReturnType<typeof createReplicaNetwork>, stop: () => void }}
 *   demo: the replicas for the page's own demo, which the visitor edits
 */
export function startTableStory(store) {
  const story = createReplicaNetwork({ seed: OPENING_TEXT });
  const player = createStoryPlayer(story);
  const demo = createReplicaNetwork({ seed: OPENING_TEXT });
  const versions = Object.values(VERSION_SPECS).map(({ after }) => storyTextAfter(createReplicaNetwork, after));

  let flows = 0;
  let jumping = false; // rebuilding the copies as earlier chapters left them: nothing to watch
  let reconnection = null; // { device, before } while words are travelling
  let landing = null;
  const current = () => (store.get().chapter === 'try' ? demo : story);

  let queued = false;
  /** Copies the replicas' state to the table, at most once a frame. */
  function publish() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const network = current();
      store.set({ pages: readPages(network, { carets: network === story ? player.carets() : [], reconnection }) });
    });
  }

  function endFlow() {
    landing?.kill();
    landing = null;
    reconnection = null;
    if (store.get().flow) store.set({ flow: null });
  }

  const follow = (network) => (kind, device) => {
    if (network !== current()) return;
    if (kind === 'reset') endFlow();
    // Announced while each replica still lacks what the others wrote. Only worth showing when
    // something is waiting to be sent.
    if (kind === 'reconnecting' && network.unsent[device] > 0 && !reducedMotion() && !jumping) {
      endFlow();
      reconnection = { device, before: takeStock(network) };
      const source = sheetOf(device);
      flows += 1;
      const id = flows;
      landing = gsap.delayedCall(TIMING.end, () => {
        endFlow();
        publish();
      });
      // After this turn, so the pages it starts from already hold the merged text.
      requestAnimationFrame(() => {
        if (flows === id && reconnection) {
          store.set({ pages: readPages(network, { reconnection }), flow: { id, source, to: source === 'you' ? 'ana' : 'you' } });
        }
      });
      return;
    }
    publish();
  };
  const unfollow = [story.subscribe(follow(story)), demo.subscribe(follow(demo)), player.subscribe(publish)];

  function enter(chapter) {
    if (store.get().chapter !== chapter) endFlow();
    store.set({ chapter, lifted: false, versions: chapter === 'history' ? versions : [] });
    if (chapter === 'try') player.stop();
    else {
      jumping = true; // until its first wait
      void player.enter(chapter, { animate: !reducedMotion() });
      jumping = false;
    }
    publish();
  }

  // The chapter under the reading line is the one the table tells.
  const triggers = gsap.utils.toArray('[data-chapter]').map((section) =>
    ScrollTrigger.create({
      trigger: section,
      start: 'top 58%',
      end: 'bottom 58%',
      onToggle: (self) => self.isActive && enter(section.dataset.chapter),
    }),
  );
  if (!triggers.some((trigger) => trigger.isActive)) enter('hero');

  // While the opening's button is in view the header's is only outlined (landing.css), and on a
  // phone, where they would nearly touch, it is not there at all.
  const opening = document.querySelector('.ss-hero-actions');
  const past = (yes) => document.querySelector('.ss-landing').classList.toggle('is-past-opening', yes);
  triggers.push(ScrollTrigger.create({ trigger: opening, start: 'bottom 64px', onEnter: () => past(true), onLeaveBack: () => past(false) }));
  const phones = gsap.matchMedia();
  phones.add('(max-width: 30rem)', () => {
    const show = (visible) => gsap.to('.ss-landing-cta', { autoAlpha: visible ? 1 : 0, duration: visible ? TIME.panel : TIME.leave });
    ScrollTrigger.create({ trigger: opening, start: 'bottom 64px', onEnter: () => show(true), onLeaveBack: () => show(false) });
  });

  return {
    demo,
    stop() {
      phones.revert();
      triggers.forEach((trigger) => trigger.kill());
      unfollow.forEach((off) => off());
      endFlow();
      player.stop();
      story.stop();
      demo.stop();
    },
  };
}
