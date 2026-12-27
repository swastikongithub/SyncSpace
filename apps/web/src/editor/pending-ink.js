// "Wet ink": marks top-level blocks containing local changes the server has not confirmed yet.
//
// Every local edit is numbered, and the blocks it touched remember its number. bindPendingInk
// notes which of the sync engine's versions first covered each edit, so an acknowledgement says
// exactly which marks are stored. Those dry (fade out) once their block has been left alone for a
// moment. A mark can linger slightly, but never claims a block is stored when it is not.
//
// Nothing runs for a keystroke beyond keeping the one mark: drying is a single look at the marks
// after a pause, and a single fade for all of them, however many there are.
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { ySyncPluginKey } from '@tiptap/y-tiptap';
import { gsap, reducedMotion } from '../ui/motion.js';

export const pendingInkKey = new PluginKey('syncspacePendingInk');

/** How long a stored block must have been left alone before its mark dries. */
const QUIET_MS = 600;
const DRY_SECONDS = 0.4;

/** `spec` is { edit, at } while wet, { drying: true } while fading out. */
function mark(from, to, spec) {
  return Decoration.node(from, to, { class: spec.drying ? 'ss-wet ss-drying' : 'ss-wet' }, spec);
}

function touchedBlocks(tr) {
  const ranges = [];
  tr.mapping.maps.forEach((map, index) => {
    map.forEach((oldStart, oldEnd, newStart, newEnd) => {
      const rest = tr.mapping.slice(index + 1);
      ranges.push([rest.map(newStart, -1), rest.map(newEnd, 1)]);
    });
  });
  const positions = new Set();
  for (const [from, to] of ranges) {
    const start = Math.max(0, Math.min(from, tr.doc.content.size));
    const end = Math.max(start, Math.min(to, tr.doc.content.size));
    tr.doc.nodesBetween(start, end === start ? Math.min(start + 1, tr.doc.content.size) : end, (node, pos, parent) => {
      if (parent === tr.doc) {
        if (node.type.name !== 'title') positions.add(pos);
        return false;
      }
      return true;
    });
  }
  return [...positions];
}

function markBlocks(marks, doc, positions, spec) {
  let next = marks;
  for (const pos of positions) {
    const node = doc.nodeAt(pos);
    if (!node) continue;
    // find() also returns the neighbours, which touch this block's edges: theirs must stay.
    const own = next.find(pos, pos + node.nodeSize).filter((decoration) => decoration.from === pos);
    next = next.remove(own).add(doc, [mark(pos, pos + node.nodeSize, spec)]);
  }
  return next;
}

/**
 * A collaborator's change arrives as a replacement of the whole document, which would drop every
 * mark. This puts each one back on its block: found by place outside the part that changed, and by
 * content, then by order, inside it.
 */
function carryMarks(marks, before, after) {
  const wet = marks.find();
  if (wet.length === 0) return DecorationSet.empty;
  const starts = (doc) => {
    const list = [];
    doc.forEach((node, offset) => list.push(offset));
    return list;
  };
  const old = starts(before);
  const fresh = starts(after);
  const same = (i, j) => before.child(i).eq(after.child(j));
  const shorter = Math.min(old.length, fresh.length);
  let head = 0;
  while (head < shorter && same(head, head)) head += 1;
  let tail = 0;
  while (tail < shorter - head && same(old.length - 1 - tail, fresh.length - 1 - tail)) tail += 1;

  const place = (index) => {
    if (index < head) return index;
    if (index >= old.length - tail) return index + fresh.length - old.length;
    for (let j = head; j < fresh.length - tail; j += 1) if (same(index, j)) return j;
    return index < fresh.length - tail ? index : -1;
  };
  const kept = [];
  for (const decoration of wet) {
    const index = place(old.indexOf(decoration.from));
    if (index < 1) continue; // gone, or the title
    kept.push(mark(fresh[index], fresh[index] + after.child(index).nodeSize, decoration.spec));
  }
  return DecorationSet.create(after, kept);
}

/** State: { marks, edits }, where edits is how many local changes there have been. */
export function pendingInkPlugin() {
  return new Plugin({
    key: pendingInkKey,
    state: {
      init: () => ({ marks: DecorationSet.empty, edits: 0 }),
      apply(tr, { marks, edits }) {
        const remote = tr.docChanged && Boolean(tr.getMeta(ySyncPluginKey)?.isChangeOrigin);
        let next = remote ? carryMarks(marks, tr.before, tr.doc) : marks.map(tr.mapping, tr.doc);
        const meta = tr.getMeta(pendingInkKey);
        if (meta?.dry) {
          const stored = next.find(undefined, undefined, (spec) => isDry(spec, meta.dry));
          next = next.remove(stored);
          if (meta.fade) next = next.add(tr.doc, stored.map(({ from, to }) => mark(from, to, { drying: true })));
        }
        if (meta?.dried) next = next.remove(next.find(undefined, undefined, (spec) => spec.drying));
        if (tr.docChanged && !remote) {
          edits += 1;
          next = markBlocks(next, tr.doc, touchedBlocks(tr), { edit: edits, at: tr.time });
        }
        return { marks: next, edits };
      },
    },
    props: {
      decorations(state) {
        return pendingInkKey.getState(state).marks;
      },
    },
  });
}

/** Whether a mark's last edit is among those stored, and was made before the pause. */
function isDry(spec, { upTo, before }) {
  return spec.edit <= upTo && spec.at <= before;
}

export const PendingInk = Extension.create({
  name: 'pendingInk',
  addProseMirrorPlugins: () => [pendingInkPlugin()],
});

/**
 * The strength of the drying marks, as a rule in a stylesheet of its own. ProseMirror owns the
 * marked elements and would redraw them if their style changed; a rule leaves them alone, costs
 * the same for one mark or a hundred, and stops applying the moment a block is wet again.
 */
function dryingRule() {
  const sheet = new CSSStyleSheet();
  sheet.insertRule('.ss-prose > .ss-drying::after { opacity: 1 }');
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  return {
    style: sheet.cssRules[0].style,
    remove: () => (document.adoptedStyleSheets = document.adoptedStyleSheets.filter((other) => other !== sheet)),
  };
}

/** Connects the plugin to a sync session; returns an unsubscribe function. */
export function bindPendingInk(editor, session) {
  const rule = dryingRule();
  const covered = []; // [edit, version]: every edit up to `edit` is in the engine's `version`
  let lastLocal = session.state.localVersion;
  let lastDurable = session.state.durableVersion;
  let stored = 0; // the last edit the server has confirmed
  let lastEditAt = 0;
  let timer = null;
  let fade = null;

  const ink = () => pendingInkKey.getState(editor.view.state);
  const send = (meta) => editor.view.dispatch(editor.state.tr.setMeta(pendingInkKey, meta).setMeta('addToHistory', false));

  function look() {
    timer = null;
    if (editor.isDestroyed || fade?.isActive()) return; // the end of the fade looks again
    const { marks, edits } = ink();
    const { localVersion, durableVersion } = session.state;
    const dry = { upTo: durableVersion >= localVersion ? edits : stored, before: Date.now() - QUIET_MS };
    let ripe = false;
    let recent = false;
    marks.find(undefined, undefined, (spec) => {
      if (isDry(spec, dry)) ripe = true;
      else if (spec.edit <= dry.upTo) recent = true;
      return false;
    });
    if (recent) timer = setTimeout(look, QUIET_MS);
    if (!ripe) return;
    if (reducedMotion()) {
      send({ dry });
      return;
    }
    rule.style.opacity = 1;
    send({ dry, fade: true });
    const strength = { value: 1 };
    fade = gsap.to(strength, {
      value: 0,
      duration: DRY_SECONDS,
      ease: 'sine.inOut',
      onUpdate: () => (rule.style.opacity = strength.value),
      onComplete: () => {
        if (editor.isDestroyed) return;
        fade = null;
        send({ dried: true });
        timer ??= setTimeout(look, 0);
      },
    });
  }

  const unsubscribe = session.on('change', (state) => {
    if (state.localVersion !== lastLocal) {
      lastLocal = state.localVersion;
      lastEditAt = Date.now();
      covered.push([ink().edits, state.localVersion]);
    }
    if (state.durableVersion !== lastDurable) {
      lastDurable = state.durableVersion;
      while (covered.length > 0 && covered[0][1] <= state.durableVersion) stored = covered.shift()[0];
      // After a pause (coming back online, say) the ink dries as the copies slide together.
      timer ??= setTimeout(look, Math.max(0, lastEditAt + QUIET_MS - Date.now()));
    }
  });

  return () => {
    unsubscribe();
    clearTimeout(timer);
    fade?.kill();
    rule.remove();
  };
}
