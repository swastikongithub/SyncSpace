// Collaborators' carets. A caret says whose it is when it arrives and when its owner starts again
// after a pause, for a moment; then only a small coloured tab is left on it, so nobody's name sits
// on the words. Pointing at the tab shows the name again. Everyone's names stay in the copies panel.
import { plyClass } from '../ui/Ply.jsx';

const SHOWN_MS = 2000;
const PAUSE_MS = 5000;

export function createCaretNames() {
  const named = new Map(); // person id → the timer that puts the name away
  let editor = null;

  /** Above the line and inside the sheet, or below it where it would cover the line being written. */
  function place(caret) {
    if (!editor || editor.isDestroyed || !caret.isConnected) return;
    const label = caret.lastElementChild;
    const line = caret.getBoundingClientRect();
    const sheet = editor.view.dom.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = label;
    // Beside the caret, moved along as far as it must to stay between the sheet's edges.
    label.style.left = `${Math.max(sheet.left - line.left, Math.min(-2, sheet.right - line.left - width))}px`;
    const mine = editor.isFocused ? editor.view.coordsAtPos(editor.state.selection.head) : null;
    caret.toggleAttribute('data-below', Boolean(mine) && mine.bottom > line.top - height && mine.top < line.top - 2);
  }

  function show(caret, on) {
    caret.toggleAttribute('data-named', on);
    if (on) place(caret);
  }

  function eachCaret(id, on) {
    if (!editor || editor.isDestroyed) return;
    for (const caret of editor.view.dom.querySelectorAll('.ss-caret')) if (caret.dataset.person === id) show(caret, on);
  }

  function name(id) {
    clearTimeout(named.get(id));
    named.set(
      id,
      setTimeout(() => {
        named.delete(id);
        eachCaret(id, false);
      }, SHOWN_MS),
    );
    eachCaret(id, true);
  }

  return {
    render(user) {
      const caret = document.createElement('span');
      caret.className = `ss-caret ${plyClass(user.ply)}`;
      caret.dataset.person = user.id ?? '';
      const label = document.createElement('span');
      label.className = 'ss-caret__label';
      label.textContent = user.name ?? 'Someone';
      caret.append(label);
      caret.addEventListener('pointerenter', () => show(caret, true));
      caret.addEventListener('pointerleave', () => show(caret, named.has(caret.dataset.person)));
      if (named.has(caret.dataset.person)) {
        caret.toggleAttribute('data-named', true);
        requestAnimationFrame(() => place(caret));
      }
      return caret;
    },

    /** Follows who moves; returns an unsubscribe function. */
    bind(nextEditor, session) {
      editor = nextEditor;
      const moved = new Map(); // client id → { at, cursor }
      const follow = () => {
        const now = Date.now();
        for (const [client, state] of session.awareness.getStates()) {
          if (client === session.doc.clientID || !state?.user?.id) continue;
          const cursor = state.cursor ? JSON.stringify(state.cursor) : null;
          const last = moved.get(client);
          if (last?.cursor === cursor) continue;
          moved.set(client, { at: now, cursor });
          if (cursor && (!last?.cursor || now - last.at > PAUSE_MS)) name(state.user.id);
        }
      };
      const forget = ({ removed }) => removed.forEach((client) => moved.delete(client));
      session.awareness.on('change', follow);
      session.awareness.on('change', forget);
      follow();
      return () => {
        session.awareness.off('change', follow);
        session.awareness.off('change', forget);
        named.forEach(clearTimeout);
        named.clear();
        editor = null;
      };
    },
  };
}
