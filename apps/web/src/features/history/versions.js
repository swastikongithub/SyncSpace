// What the interface says about a stored version: what it is, who it came from and why it was kept.
import { LIMITS } from '@syncspace/shared/limits';
import { sameDay } from '../../lib/time.js';

/**
 * What the server keeps (apps/server/src/history): the newest automatic versions of a document,
 * and every version of the other kinds. It lists the newest ones only.
 */
export const AUTOMATIC_KEPT = 50;
export const LISTED = 150;

const format = (value, options) => new Intl.DateTimeFormat(undefined, options).format(value);

/** "28 Dec, 14:03", with the year once it is not this one. */
export function versionTime(value, now = new Date()) {
  const date = new Date(value);
  return format(date, { day: 'numeric', month: 'short', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** The heading over a day's versions. */
export function dayName(value, now = new Date()) {
  const date = new Date(value);
  if (sameDay(date, now)) return 'Today';
  if (sameDay(date, new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return 'Yesterday';
  return format(date, { weekday: 'long', day: 'numeric', month: 'long', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

/** "Ana", "Ana and Ben", "Ana, Ben and 3 others". */
export function names(people) {
  const list = people.map((person) => person.name);
  if (list.length < 3) return list.join(' and ');
  if (list.length === 3) return `${list[0]}, ${list[1]} and ${list[2]}`;
  return `${list[0]}, ${list[1]} and ${list.length - 2} others`;
}

const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/**
 * What a restore was of. The server names these versions after the one restored: its name, or its
 * time as an ISO date when it had none, cut at 80 characters. That one may come from a restore too:
 * "Restored X" holds the text of X, but "Before restoring X" holds what X replaced.
 */
function restoredThing(label) {
  const name = (label ?? '').replace(/^(Before restoring|Restored) /, '').replace(/^Restored /, '');
  if (name.startsWith('Before restoring ')) return 'the text from before a restore';
  if (STAMP.test(name)) return `the version from ${versionTime(name)}`;
  return name && !/^\d{4}-\d{2}-/.test(name) ? `“${name}${label.length === LIMITS.versionLabelMax ? '…' : ''}”` : 'an earlier version';
}

/**
 * { title, named, detail }. `named`: the title is something a person wrote, so it is set in the
 * writing face. `detail` says who and why.
 */
export function describeVersion(version) {
  const who = version.createdBy?.name ?? 'someone';
  switch (version.kind) {
    case 'manual':
      return version.label
        ? { title: version.label, named: true, detail: `Saved by ${who}` }
        : { title: `Saved by ${who}`, named: false, detail: 'Without a name' };
    case 'pre-restore':
      return { title: `Before restoring ${restoredThing(version.label)}`, named: false, detail: `Kept when ${who} restored it` };
    case 'restore':
      return { title: `Restored ${restoredThing(version.label)}`, named: false, detail: `By ${who}` };
    case 'recovered':
      return { title: `Offline copy from ${who}`, named: false, detail: 'Kept because someone else had deleted part of it' };
    default: {
      const editors = version.contributors?.length ? version.contributors : version.createdBy ? [version.createdBy] : [];
      return { title: 'Kept automatically', named: false, detail: editors.length ? `After edits by ${names(editors)}` : 'After editing' };
    }
  }
}

export function wordCount(version) {
  return `${version.wordCount.toLocaleString()} ${version.wordCount === 1 ? 'word' : 'words'}`;
}

/** Newest first, in groups of one day. */
export function groupByDay(versions) {
  const groups = [];
  for (const version of versions) {
    const last = groups.at(-1);
    if (last && sameDay(last.day, version.createdAt)) last.items.push(version);
    else groups.push({ day: version.createdAt, items: [version] });
  }
  return groups;
}
