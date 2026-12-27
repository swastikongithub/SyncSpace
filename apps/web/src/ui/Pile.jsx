import { useSlipped } from '../sync/useSlipped.js';
import { plyClass } from './Ply.jsx';
import { useRegister } from './motion.js';

/** One copy in the pile: a small sheet with a few lines of writing. */
function Copy({ x = 0, y = 0, className }) {
  const sheet = useRegister(x, y);
  return (
    <span ref={sheet} className={`absolute inset-0 rounded-sheet border ${className}`}>
      <span className="absolute inset-x-1.5 top-2 h-0.5 bg-current" />
      <span className="absolute left-1.5 right-2.5 top-3.5 h-0.5 bg-current opacity-60" />
      <span className="absolute inset-x-1.5 top-5 h-0.5 bg-current opacity-60" />
      <span className="absolute left-1.5 right-4 top-6.5 h-0.5 bg-current opacity-60" />
    </span>
  );
}

/** A collaborator's copy. It is on this pile only while they are connected. */
function PersonCopy({ person, index }) {
  const slipped = useSlipped(Boolean(person.unsynced), true);
  return (
    <Copy
      x={slipped ? -4 - index * 2 : 0}
      y={slipped ? 3 + index * 2 : 0}
      className={`border-ply-ink bg-ply text-ply-ink ${plyClass(person.ply)}`}
    />
  );
}

/**
 * Every copy of a document, as sheets on top of each other. Copies that agree lie exactly in line
 * and look like one page; a copy holding changes the others lack slips out. Decoration for the
 * words beside it, which say the same. `slipped`: this device's copy is out (see useSlipped).
 */
export function Pile({ people, reachable, slipped }) {
  return (
    <span aria-hidden="true" className="relative block h-12 w-10 flex-none">
      <Copy className={`bg-desk-raised text-graphite ${reachable ? 'border-graphite' : 'border-dashed border-rule-strong'}`} />
      {people.slice(0, 3).map((person, index) => (
        <PersonCopy key={person.id} person={person} index={index} />
      ))}
      <Copy x={slipped ? 7 : 0} y={slipped ? -5 : 0} className={`bg-sheet ${slipped ? 'border-carbon text-carbon' : 'border-ink text-ink'}`} />
    </span>
  );
}
