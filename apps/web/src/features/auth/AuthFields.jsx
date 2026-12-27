// The lines to write on, for the sign-in pages (auth.css). Labels sit above; what is typed is in the
// writing face and in wet ink until the server has it. Each field keeps room for one line of hint or
// error, so neither moves what is below. Errors are wired to the input for assistive technology.
import { useId, useState } from 'react';
import { CircleAlert } from 'lucide-react';

function Line({ id, label, aside, hint, error, children }) {
  return (
    <div className="ss-field">
      <div className="ss-field-head">
        <label htmlFor={id}>{label}</label>
        {aside}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className="ss-field-note ss-field-note--error">
          <CircleAlert aria-hidden="true" size={16} strokeWidth={2.25} />
          <span>{error}</span>
        </p>
      ) : (
        <p id={`${id}-hint`} className="ss-field-note">
          {hint}
        </p>
      )}
    </div>
  );
}

const described = (id, hint, error) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);

/** @param {{ label: string, name: string, hint?: React.ReactNode, error?: string }} props */
export function Field({ label, hint, error, ...input }) {
  const id = useId();
  return (
    <Line id={id} label={label} hint={hint} error={error}>
      <input id={id} className="ss-field-input" aria-invalid={error ? 'true' : undefined} aria-describedby={described(id, hint, error)} {...input} />
    </Line>
  );
}

/**
 * A password, with a show/hide switch and a Caps Lock note.
 * @param {{ minLength?: number }} props  minLength: the line below is printed in that many ticks.
 */
export function PasswordField({ hint, error, minLength, ...input }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const checkCaps = (event) => setCapsLock(Boolean(event.getModifierState?.('CapsLock')));
  const { length } = input.value;

  return (
    <Line
      id={id}
      label="Password"
      hint={hint}
      error={error}
      aside={
        <span role="status" className="ss-field-caps">
          {capsLock && 'Caps Lock is on'}
        </span>
      }
    >
      <div className="ss-field-password">
        <input
          id={id}
          name="password"
          type={visible ? 'text' : 'password'}
          className="ss-field-input"
          onKeyDown={checkCaps}
          onKeyUp={checkCaps}
          onBlur={() => setCapsLock(false)}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={described(id, hint, error)}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          {...input}
        />
        <button type="button" className="ss-field-reveal" aria-controls={id} onClick={() => setVisible((current) => !current)}>
          <span>
            {visible ? 'Hide' : 'Show'}
            <span className="sr-only"> password</span>
          </span>
        </button>
        {minLength && (
          <span className="ss-field-ticks" aria-hidden="true" data-met={length >= minLength || undefined}>
            {Array.from({ length: minLength }, (_, index) => (
              <span key={index} data-on={index < length || undefined} />
            ))}
          </span>
        )}
      </div>
    </Line>
  );
}
