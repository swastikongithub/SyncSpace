import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { byKeyboard, gsap, reducedMotion, TIME } from './motion.js';

/**
 * Modal dialog on the native <dialog> element: focus trapping, Escape and the inert background
 * come from the browser. It opens on the control marked `data-autofocus`, if there is one, and
 * gives focus back to whatever opened it. It closes at once, so nobody waits to carry on writing.
 * Opened from the keyboard, it appears at once too. `placement="top"` keeps the top edge still while
 * the contents grow.
 */
export function Dialog({ open, onClose, title, description, children, size = 'md', placement = 'center', dismissible = true }) {
  const ref = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  const opener = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return undefined;
    if (open && !dialog.open) {
      opener.current = document.activeElement;
      dialog.showModal();
      // React's autoFocus runs before the dialog is shown, when nothing in it can take focus.
      dialog.querySelector('[data-autofocus]')?.focus();
      if (byKeyboard()) return undefined;
      const entrance = gsap.fromTo(
        dialog,
        { opacity: 0, y: reducedMotion() ? 0 : 8, '--scrim': 0 },
        { opacity: 1, y: 0, '--scrim': 1, duration: TIME.panel, clearProps: 'all' },
      );
      return () => entrance.progress(1);
    }
    if (!open && dialog.open) {
      dialog.close();
      opener.current?.focus?.();
    }
    return undefined;
  }, [open]);

  useEffect(() => () => opener.current?.focus?.(), []);

  const width = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' }[size];

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose?.();
      }}
      onClick={(event) => {
        if (dismissible && event.target === ref.current) onClose?.();
      }}
      className={`ss-dialog ${placement === 'top' ? 'mx-auto mb-auto mt-[min(12dvh,7rem)] max-h-[calc(100dvh-min(12dvh,7rem)-1rem)]' : 'm-auto max-h-[calc(100dvh-2rem)]'} w-[calc(100%-2rem)] overflow-y-auto overscroll-contain ${width} rounded-lg bg-sheet p-0 text-ink shadow-lifted`}
    >
      {open && (
        <div className="flex flex-col gap-5 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1.5">
              <h2 id={titleId} className="text-xl font-bold [overflow-wrap:anywhere]">
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className="text-graphite">
                  {description}
                </p>
              )}
            </div>
            {dismissible && (
              <button
                type="button"
                onClick={onClose}
                className="-mr-2.5 -mt-1.5 grid h-11 w-10 sm:h-10 flex-none place-items-center rounded-md text-graphite hover:bg-ink/6 hover:text-ink active:bg-ink/10"
                aria-label="Close"
              >
                <X aria-hidden="true" size={20} />
              </button>
            )}
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
