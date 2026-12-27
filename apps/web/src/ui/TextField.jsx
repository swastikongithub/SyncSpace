import { useId, useState } from 'react';
import { ChevronDown, CircleAlert } from 'lucide-react';

/**
 * The error to show now. A server's verdict is about the value that was sent, so it goes away as
 * soon as that value is changed, and comes back only with a new verdict.
 */
function useCurrentError(error, value) {
  const [judged, setJudged] = useState({ error: null, value });
  if ((error ?? null) !== judged.error) setJudged({ error: error ?? null, value });
  return judged.error && judged.value === value ? judged.error : null;
}

/** A labelled input with hint and error text wired up for assistive technology. */
export function TextField({ label, hint, error, className = '', inputClassName = '', autoFocus, ref, ...props }) {
  const id = useId();
  const shown = useCurrentError(error, props.value);
  const hintId = hint && !shown ? `${id}-hint` : undefined;
  const errorId = shown ? `${id}-error` : undefined;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="font-semibold text-ink">
        {label}
      </label>
      <input
        ref={ref}
        id={id}
        autoFocus={autoFocus}
        data-autofocus={autoFocus || undefined}
        aria-invalid={shown ? 'true' : undefined}
        aria-describedby={hintId ?? errorId}
        className={`h-11 rounded-md border bg-sheet px-3 text-base text-ink placeholder:text-graphite ${
          shown ? 'border-correction' : 'border-rule-strong'
        } hover:border-ink focus-visible:border-carbon ${inputClassName}`}
        {...props}
      />
      {hintId && (
        <p id={hintId} className="text-sm text-graphite">
          {hint}
        </p>
      )}
      {errorId && (
        <p id={errorId} className="flex items-start gap-1.5 text-sm font-semibold text-correction">
          <CircleAlert aria-hidden="true" size={16} className="mt-0.5 flex-none" />
          {shown}
        </p>
      )}
    </div>
  );
}

/** The browser's own list of choices, with a control that matches the other fields. */
export function Select({ className = '', wrapperClassName = '', children, ...props }) {
  return (
    <span className={`relative inline-flex ${wrapperClassName}`}>
      <select
        className={`h-11 w-full appearance-none rounded-md border border-rule-strong bg-sheet pl-3 pr-9 text-base text-ink hover:border-ink disabled:border-rule disabled:text-graphite ${className}`}
        {...props}
      >
        {children}
      </select>
      <ChevronDown aria-hidden="true" size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-graphite" />
    </span>
  );
}

export function SelectField({ label, children, className = '', ...props }) {
  const id = useId();
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="font-semibold text-ink">
        {label}
      </label>
      <Select id={id} {...props}>
        {children}
      </Select>
    </div>
  );
}
