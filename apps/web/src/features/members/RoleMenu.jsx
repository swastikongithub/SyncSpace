import { ChevronDown, UserMinus } from 'lucide-react';
import { ROLES } from '@syncspace/shared/roles';
import { Menu } from '../../ui/Menu.jsx';
import { ROLE } from './roles.js';

/**
 * A person's role, as a button that opens the choices with what each one means. A menu rather
 * than the browser's list: there, on Windows, an arrow key alone changes the role at once.
 * `locked` says why nothing can be chosen now.
 */
export function RoleMenu({ person, self, role, busy, locked, onChange, onRemove }) {
  const items = [
    ...(locked ? [{ key: 'locked', heading: locked }] : []),
    ...ROLES.map((value) => ({
      key: value,
      checked: value === role,
      disabled: Boolean(locked) || busy,
      className: 'py-2',
      onSelect: () => value !== role && onChange(value),
      label: (
        <>
          <span className="block font-semibold">{ROLE[value].name}</span>{' '}
          <span className="block whitespace-normal text-sm text-graphite">{ROLE[value].can}</span>
        </>
      ),
    })),
    ...(self
      ? []
      : [
          { separator: true },
          { key: 'remove', label: 'Remove from workspace…', icon: UserMinus, danger: true, disabled: Boolean(locked) || busy, onSelect: onRemove },
        ]),
  ];
  return (
    <Menu
      label={`Role of ${person.name}`}
      items={items}
      trigger={
        <button
          type="button"
          aria-label={`Role of ${person.name}: ${ROLE[role].name}`}
          aria-busy={busy || undefined}
          className="-mr-2 flex h-11 w-24 items-center justify-between gap-1.5 rounded-md pl-3 pr-2 text-ink hover:bg-ink/6 active:bg-ink/10"
        >
          {ROLE[role].name}
          <ChevronDown aria-hidden="true" size={16} className="flex-none text-graphite" />
        </button>
      }
    />
  );
}
