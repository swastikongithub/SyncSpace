import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CircleAlert, X } from 'lucide-react';
import { byKeyboard, gsap, reducedMotion, TIME, useGSAP } from './motion.js';

const AnnouncerContext = createContext(() => {});

/**
 * The visible message at the bottom of the window; a new one replaces the words where they are.
 * News leaves by itself. A failure stays until it is dismissed, because it may say what to do.
 */
function Toast({ toast, shown, onDismiss }) {
  const ref = useRef(null);
  const place = useRef(null);
  // A popover, shown anew for each message, lies above a dialog that is open; otherwise what went
  // wrong in the dialog would be said behind its shade.
  useLayoutEffect(() => {
    if (!toast || !place.current.showPopover) return; // older browsers: an ordinary box, still readable
    if (place.current.matches(':popover-open')) place.current.hidePopover();
    place.current.showPopover();
  }, [toast]);
  useGSAP(
    () => {
      const away = reducedMotion() ? 0 : 12;
      const hidden = Number(gsap.getProperty(ref.current, 'opacity')) === 0;
      if (shown && hidden) gsap.set(ref.current, { y: away });
      gsap.to(
        ref.current,
        shown
          ? { autoAlpha: 1, y: 0, duration: TIME.panel }
          : { autoAlpha: 0, y: away, duration: TIME.menu, onComplete: () => place.current?.hidePopover?.() },
      );
    },
    { dependencies: [shown] },
  );
  function dismiss() {
    if (byKeyboard()) gsap.set(ref.current, { autoAlpha: 0 });
    onDismiss();
  }
  // Sit above a standing note in the same place (see RootLayout), whose buttons it would cover,
  // and above a phone's on-screen keyboard, which covers the bottom of the window.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!shown || !viewport) return undefined;
    const lift = () => {
      const covered = document.documentElement.clientHeight - viewport.offsetTop - viewport.height;
      const keyboard = covered > 40 && viewport.scale === 1 ? covered : 0;
      const notes = document.querySelector('.ss-notes')?.getBoundingClientRect();
      const box = ref.current.getBoundingClientRect();
      const note = notes?.height > 0 && notes.left < box.right && notes.right > box.left ? notes.height + 8 : 0;
      place.current.style.translate = keyboard || note ? `0 ${-Math.max(keyboard, note)}px` : '';
    };
    lift();
    viewport.addEventListener('resize', lift);
    viewport.addEventListener('scroll', lift);
    return () => {
      viewport.removeEventListener('resize', lift);
      viewport.removeEventListener('scroll', lift);
    };
  }, [toast, shown]);

  return (
    <div
      ref={place}
      popover="manual"
      className="pointer-events-none fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] top-auto m-0 w-auto justify-center overflow-visible border-0 bg-transparent p-0 text-ink [&:popover-open]:flex"
    >
      <div
        ref={ref}
        inert={!shown}
        style={{ opacity: 0, visibility: 'hidden' }}
        className="flex max-w-[34rem] items-start gap-2 rounded-lg bg-sheet px-4 py-3 text-ink shadow-lifted"
      >
        {toast?.urgent && <CircleAlert aria-hidden="true" size={20} className="mt-0.5 flex-none text-correction" />}
        {/* The live regions below read it out. */}
        <p aria-hidden="true" className="min-w-0">
          {toast?.message}
        </p>
        {toast?.urgent && (
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss message"
            className="pointer-events-auto -my-2 -mr-2.5 grid h-10 w-10 flex-none place-items-center rounded-md text-graphite hover:bg-ink/6 hover:text-ink active:bg-ink/10"
          >
            <X aria-hidden="true" size={20} />
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Screen-reader announcements for state changes that happen without the user acting
 * (going offline, syncing finished, a collaborator restored a version).
 * Also shows a brief visible toast for the same message.
 */
export function AnnouncerProvider({ children }) {
  const [polite, setPolite] = useState('');
  const [assertive, setAssertive] = useState('');
  const [toast, setToast] = useState(null); // kept while it fades out
  const [shown, setShown] = useState(false);
  const timer = useRef(null);

  const announce = useCallback((message, { urgent = false, visible = true } = {}) => {
    // Clearing first makes repeated identical messages announce again.
    const set = urgent ? setAssertive : setPolite;
    set('');
    requestAnimationFrame(() => set(message));
    if (visible) {
      clearTimeout(timer.current);
      setToast({ message, urgent });
      setShown(true);
      if (!urgent) timer.current = setTimeout(() => setShown(false), 5000);
    }
  }, []);

  const value = useMemo(() => announce, [announce]);

  return (
    <AnnouncerContext.Provider value={value}>
      {children}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {polite}
      </div>
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {assertive}
      </div>
      <Toast toast={toast} shown={shown} onDismiss={() => setShown(false)} />
    </AnnouncerContext.Provider>
  );
}

export function useAnnounce() {
  return useContext(AnnouncerContext);
}
