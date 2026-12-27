import { PLY_KEYS } from '@syncspace/shared/plies';

export function plyClass(ply) {
  return `ply-${PLY_KEYS.includes(ply) ? ply : 'pewter'}`;
}

/** A person, shown as the tinted edge of their sheet followed by their name. */
export function PlyChip({ person, detail, size = 'md', className = '' }) {
  if (!person) return null;
  return (
    <span className={`inline-flex min-w-0 max-w-full items-center gap-2 ${plyClass(person.ply)} ${className}`}>
      <span
        aria-hidden="true"
        className={`flex-none rounded-sheet border border-ply-ink/45 bg-ply ${size === 'sm' ? 'h-4 w-3' : 'h-5 w-4'}`}
      />
      <span className="min-w-0 truncate font-semibold" title={person.name}>
        {person.name}
      </span>
      {detail && <span className="truncate text-graphite">{detail}</span>}
    </span>
  );
}

/** A person where their name doesn't fit beside it: the same tinted sheet, with their initial. */
export function PlySheet({ person, className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`grid h-7 w-6 flex-none place-items-center rounded-sheet border border-ply-ink/45 bg-ply text-sm font-bold text-ink ${plyClass(person.ply)} ${className}`}
    >
      {[...person.name][0]?.toUpperCase()}
    </span>
  );
}

/** Initials-free identity mark: a small tinted sheet edge (used in dense lists). */
export function PlyEdge({ ply, className = '' }) {
  return <span aria-hidden="true" className={`inline-block h-4 w-1.5 rounded-full bg-ply-ink ${plyClass(ply)} ${className}`} />;
}
