const TONES = {
  info: 'border-rule bg-desk-raised',
  carbon: 'border-carbon/40 bg-carbon-wash',
  caution: 'border-caution/40 bg-caution-wash',
  error: 'border-correction/50 bg-correction-wash',
};

/** An inline message with an optional action. `role` defaults to status (polite). */
export function Notice({ tone = 'info', title, children, action, role = 'status' }) {
  return (
    <div role={role} className={`flex flex-col gap-3 rounded-md border px-4 py-3 text-ink sm:flex-row sm:items-center sm:gap-5 ${TONES[tone]}`}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className="max-w-[65ch] [overflow-wrap:anywhere]">{children}</div>}
      </div>
      {action && <div className="flex flex-none flex-wrap gap-2">{action}</div>}
    </div>
  );
}
