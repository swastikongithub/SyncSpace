/**
 * The words on a button that say different things at different moments ("Copy link", "Copied").
 * The button is always as wide as the longest of them, so nothing beside it moves when they change.
 * `labels` maps each moment to its words; `show` names the one to see and to read out.
 */
export function SteadyLabel({ show, labels }) {
  return (
    <span className="grid justify-items-center">
      {Object.entries(labels).map(([key, label]) => (
        <span key={key} className={`col-start-1 row-start-1 inline-flex items-center gap-2 ${key === show ? '' : 'invisible'}`}>
          {label}
        </span>
      ))}
    </span>
  );
}
