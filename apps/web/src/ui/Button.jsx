import { Link } from 'react-router';
import { RegistrationMark } from './RegistrationMark.jsx';
import { SteadyLabel } from './SteadyLabel.jsx';

// Pressing answers at once, with no transition to wait for. Unavailable buttons go grey rather
// than faint, so their label can still be read.
const BASE =
  'inline-flex items-center justify-center gap-2 rounded-md font-ui leading-none select-none whitespace-nowrap ' +
  'active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100 aria-disabled:cursor-progress aria-disabled:active:scale-100';

const VARIANTS = {
  primary: 'font-semibold bg-carbon text-sheet hover:bg-carbon-strong active:bg-carbon-strong disabled:bg-ink/10 disabled:text-graphite',
  outline:
    'font-semibold border border-rule-strong bg-sheet text-ink hover:border-carbon hover:text-carbon active:bg-carbon-wash disabled:border-rule disabled:bg-transparent disabled:text-graphite',
  // Looks unavailable, but can be pressed to hear why.
  unavailable: 'font-semibold border border-rule-strong text-graphite active:bg-ink/6',
  quiet: 'font-semibold text-ink hover:bg-ink/6 active:bg-ink/10 disabled:bg-transparent disabled:text-graphite',
  danger: 'font-semibold bg-correction text-sheet hover:bg-correction-strong active:bg-correction-strong disabled:bg-ink/10 disabled:text-graphite',
  'danger-outline': 'font-semibold border border-correction text-correction hover:bg-correction-wash active:bg-correction-wash disabled:border-rule disabled:text-graphite',
  // For the bars at the top: quieter than what they sit beside.
  tool: 'font-normal text-graphite hover:bg-ink/6 hover:text-ink active:bg-ink/10 aria-pressed:bg-ink/10 aria-pressed:text-ink disabled:bg-transparent',
};

const SIZES = {
  sm: 'h-11 px-3 text-base min-w-11 sm:h-10 sm:min-w-10',
  md: 'h-11 px-4 text-base min-w-11',
  tool: 'h-11 px-2.5 text-sm min-w-10 sm:h-10',
};

export function buttonClass(variant = 'outline', size = 'md', extra = '') {
  return `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${extra}`;
}

/**
 * `busy`: the request this button sent is still out. It ignores presses but keeps keyboard focus,
 * which `disabled` would drop, and shows the copies moving into line. With `busyLabel`, its words for
 * that time ("Creating…"), its width stays the same.
 */
export function Button({ variant = 'outline', size = 'md', className = '', type = 'button', busy = false, busyLabel, onClick, children, ...props }) {
  const mark = <RegistrationMark state="sending" size={18} tone="current" />;
  return (
    <button
      type={type}
      className={buttonClass(variant, size, className)}
      aria-disabled={busy || undefined}
      onClick={busy ? (event) => event.preventDefault() : onClick}
      {...props}
    >
      {busyLabel ? (
        <SteadyLabel
          show={busy ? 'busy' : 'ready'}
          labels={{
            ready: children,
            busy: (
              <>
                {mark} {busyLabel}
              </>
            ),
          }}
        />
      ) : (
        <>
          {busy && mark}
          {children}
        </>
      )}
    </button>
  );
}

export function ButtonLink({ variant = 'outline', size = 'md', className = '', ...props }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}
