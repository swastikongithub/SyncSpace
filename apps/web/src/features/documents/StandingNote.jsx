import { useId } from 'react';
import { createPortal } from 'react-dom';

/**
 * What happened to the open document while someone may be writing in it. It stands with the app's
 * other notes at the bottom (see RootLayout), so the page never moves under their hands; beside the
 * sheet where there is room. In a low window, as over a phone's keyboard, only its title is shown.
 */
export function StandingNote({ title, children, actions }) {
  const id = useId();
  return createPortal(
    <div role="group" aria-labelledby={id} className="flex flex-col gap-2 rounded-lg bg-sheet py-3 pl-4 pr-3 text-ink shadow-lifted sm:w-72">
      <p id={id} className="font-bold leading-snug [overflow-wrap:anywhere]">
        {title}
      </p>
      <p className="text-sm text-graphite [@media(max-height:30rem)]:hidden">{children}</p>
      <div className="flex flex-wrap justify-end gap-1">{actions}</div>
    </div>,
    document.querySelector('.ss-notes'),
  );
}
