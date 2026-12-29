import { plyClass } from './Ply.jsx';
import { useRegister } from './motion.js';

// How a copy looks, in the pile and beside its name.
const device = (slipped, reachable) => `bg-sheet ${slipped || reachable ? '' : 'border-dashed'}`;
const server = (reachable) => `bg-desk-raised text-graphite ${reachable ? 'border-graphite' : 'border-dashed border-rule-strong'}`;

/** One copy in the pile: a small sheet with a few lines of writing, or none while there is no text here. */
function Copy({ x = 0, y = 0, blank = false, className, ...props }) {
  const sheet = useRegister(x, y);
  return (
    <span ref={sheet} className={`absolute inset-0 rounded-sheet border ${className}`} {...props}>
      {!blank && (
        <>
          <span className="absolute inset-x-2 top-3 h-0.75 bg-current" />
          <span className="absolute left-2 right-4 top-5.5 h-0.5 bg-current opacity-60" />
          <span className="absolute inset-x-2 top-8 h-0.5 bg-current opacity-60" />
          <span className="absolute left-2 right-3 top-10.5 h-0.5 bg-current opacity-60" />
          <span className="absolute left-2 right-6 top-13 h-0.5 bg-current opacity-60" />
        </>
      )}
    </span>
  );
}

/**
 * Every copy of a document, as sheets on top of each other. Copies that agree lie exactly in line
 * and look like one page; a copy holding changes the others lack slips out. Decoration for the
 * words beside it, which say the same. `slipped`: this device's copy is out (see useSlipped); each
 * person carries their own (see usePeopleSlipped). While the server is out of reach the sheets are
 * dashed, as in the registration mark, so an unreachable server never looks like agreement.
 */
export function Pile({ people, reachable, slipped, blank = false }) {
  const out = people.filter((person) => person.slipped);
  return (
    <span aria-hidden="true" className="relative block h-17 w-14 flex-none">
      <Copy blank={blank} className={server(reachable)} />
      {people.map((person) => {
        const place = Math.min(out.indexOf(person), 2);
        return (
          <Copy
            key={person.id}
            x={person.slipped ? -6 - place * 3 : 0}
            y={person.slipped ? 5 + place * 3 : 0}
            className={`border-ply-ink bg-ply text-ply-ink ${plyClass(person.ply)}`}
          />
        );
      })}
      <Copy x={slipped ? 9 : 0} y={slipped ? -7 : 0} blank={blank} data-copy="device" className={`border-ink text-ink data-out:border-carbon data-out:text-carbon ${device(slipped, reachable)}`} />
    </span>
  );
}

/** The sheet of the pile that a line of text is about, the size of a person's (see Ply.jsx). */
export function CopyKey({ of, slipped = false, reachable }) {
  return (
    <span
      aria-hidden="true"
      className={`h-5 w-4 flex-none rounded-sheet border ${of === 'device' ? `${slipped ? 'border-carbon' : 'border-ink'} ${device(slipped, reachable)}` : server(reachable)}`}
    />
  );
}
