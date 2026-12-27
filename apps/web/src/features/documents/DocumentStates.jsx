import { Link } from 'react-router';
import { useAfter } from '../../lib/use-after.js';
import { Button } from '../../ui/Button.jsx';

// The document's own sheet (see DocumentPage): what stands in for it has the same place and edges.
const SHEET = 'mx-auto mt-3 max-w-[46rem] rounded-sheet bg-sheet px-6 shadow-sheet sm:px-14';

/** The way out of a page state, as large to the touch as the button beside it. */
export function StateLink({ to, children }) {
  return (
    <Link to={to} className="inline-flex min-h-11 items-center rounded-md font-semibold text-carbon underline underline-offset-2 hover:text-carbon-strong">
      {children}
    </Link>
  );
}

/** A message placed where the document sheet would be. */
export function SheetMessage({ title, children, actions }) {
  return (
    <div className={`${SHEET} py-10 sm:py-14`}>
      <h1 className="text-xl font-bold">{title}</h1>
      {children && <div className="mt-2 max-w-prose text-graphite">{children}</div>}
      {actions && <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">{actions}</div>}
    </div>
  );
}

/**
 * A page's writing while it is on its way: a title and paragraphs set as the editor sets them
 * (.ss-prose), so the words arrive where the lines were. The first moments show only the paper,
 * and a long wait says so.
 */
export function SheetLines({ label }) {
  const show = useAfter(400);
  const long = useAfter(6000);
  return (
    <div aria-busy="true" className="min-h-[60vh]">
      <p className="sr-only">{label}</p>
      {show && (
        <div aria-hidden="true">
          <div className="flex h-[calc(1.15*clamp(1.9rem,1.4rem+2vw,2.75rem))] items-center">
            <div className="h-3/5 w-3/5 rounded-sheet bg-ink/8" />
          </div>
          <div className="mt-7 flex flex-col">
            {['w-full', 'w-11/12', 'w-4/6'].map((width) => (
              <div key={width} className="flex h-[1.8rem] items-center">
                <div className={`h-2.5 rounded-sheet bg-ink/6 ${width}`} />
              </div>
            ))}
          </div>
        </div>
      )}
      <p role="status" className="pt-8 text-graphite">
        {long && 'This is taking longer than usual. It opens by itself as soon as the server answers.'}
      </p>
    </div>
  );
}

export function LoadingSheet() {
  return (
    <div className={`${SHEET} py-10 sm:py-14`}>
      <SheetLines label="Loading the document…" />
    </div>
  );
}

export function LockedState({ moved, onTakeOver, workspaceId }) {
  return (
    <SheetMessage
      title={moved ? 'You’re now editing this document in another tab' : 'This document is open in another tab'}
      actions={
        <>
          <Button variant="primary" onClick={onTakeOver}>
            Edit here instead
          </Button>
          <StateLink to={`/w/${workspaceId}`}>Back to documents</StateLink>
        </>
      }
    >
      On one device, only one tab at a time can edit it. If you edit here, the other tab steps aside. Everything written there comes
      with you.
    </SheetMessage>
  );
}

export function NotOnDeviceState({ workspaceId }) {
  return (
    <SheetMessage title="This document isn’t on this device yet" actions={<StateLink to={`/w/${workspaceId}`}>See documents saved on this device</StateLink>}>
      You’re offline, and it hasn’t been opened in this browser before. Open it once while you’re online, and a copy stays here for next
      time.
    </SheetMessage>
  );
}
