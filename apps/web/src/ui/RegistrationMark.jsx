// The registration mark: two plates, the server's and this device's. They sit in register when
// the copies agree; this device's plate slips out of register while it holds changes the server
// has not confirmed; the server plate turns dashed while it cannot be reached. With the plates in
// line then, this device's square is dashed too, or it would hide the server's and look connected.
// Always rendered next to a text label: the shape reinforces the words, never replaces them.
import { useRegister } from './motion.js';

const STATES = {
  register: { offset: 0, dashed: false },
  sending: { offset: 2, dashed: false },
  held: { offset: 4, dashed: true },
  idle: { offset: 0, dashed: true },
  fault: { offset: 0, dashed: false },
};

/** `tone="current"` draws it in the surrounding text's colour, for use on a filled button. */
export function RegistrationMark({ state = 'register', size = 22, tone, className = '' }) {
  const { offset, dashed } = STATES[state] ?? STATES.register;
  const plate = useRegister(offset, -offset);
  const deviceColor = tone === 'current' ? 'currentColor' : state === 'fault' ? 'var(--correction)' : offset > 0 ? 'var(--wet)' : 'var(--ink)';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={`flex-none overflow-visible ${className}`}>
      <rect x="5" y="5" width="13" height="13" rx="1.5" fill="none" stroke={tone === 'current' ? 'currentColor' : 'var(--graphite)'} strokeWidth="1.6" strokeDasharray={dashed ? '2.6 2.2' : undefined} />
      <g ref={plate} className="ss-plate">
        <rect x="5" y="5" width="13" height="13" rx="1.5" fill="none" stroke={deviceColor} strokeWidth="2" strokeDasharray={state === 'idle' ? '2.6 2.2' : undefined} />
        <path d="M11.5 2.5v4M11.5 16.5v4M2.5 11.5h4M16.5 11.5h4" stroke={deviceColor} strokeWidth="1.6" strokeLinecap="round" />
      </g>
      {state === 'fault' && <path d="M6 18 18 6" stroke="var(--correction)" strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
}
