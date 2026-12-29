import { describe, expect, it } from 'vitest';
import { dayName, describeVersion, groupByDay, names, versionTime } from './versions.js';

const ana = { name: 'Ana Example' };
const ben = { name: 'Ben Example' };
const iso = '2026-03-04T10:20:30.000Z';

describe('describeVersion', () => {
  it('puts a name someone gave first, as their writing', () => {
    expect(describeVersion({ kind: 'manual', label: 'Sent to tutor', createdBy: ana })).toEqual({ title: 'Sent to tutor', named: true, detail: 'Saved by Ana Example' });
    expect(describeVersion({ kind: 'manual', label: '', createdBy: ana }).title).toBe('Saved by Ana Example');
  });

  it('never shows the machine’s date from a restore of an unnamed version', () => {
    const { title } = describeVersion({ kind: 'pre-restore', label: `Before restoring ${iso}`, createdBy: ana });
    expect(title).toBe(`Before restoring the version from ${versionTime(iso)}`);
    // Restoring that one brings back what the version had replaced, not the version.
    expect(describeVersion({ kind: 'restore', label: `Restored Before restoring ${iso}`, createdBy: ana }).title).toBe('Restored the text from before a restore');
    expect(describeVersion({ kind: 'restore', label: `Restored Restored ${iso}`, createdBy: ana }).title).toBe(`Restored the version from ${versionTime(iso)}`);
    expect(describeVersion({ kind: 'pre-restore', label: 'Before restoring Sent to tutor', createdBy: ana }).title).toBe('Before restoring “Sent to tutor”');
  });

  it('names who edited before an automatic version, and copes when nobody is known', () => {
    expect(describeVersion({ kind: 'auto', contributors: [ana, ben] }).detail).toBe('After edits by Ana Example and Ben Example');
    expect(describeVersion({ kind: 'auto', contributors: [], createdBy: ana }).detail).toBe('After edits by Ana Example');
    expect(describeVersion({ kind: 'auto', contributors: [], createdBy: null }).detail).toBe('After editing');
    expect(names([ana, ben, ana, ben, ana])).toBe('Ana Example, Ben Example and 3 others');
  });
});

describe('days', () => {
  it('says today and yesterday, and gives the year only when it is another one', () => {
    const now = new Date(2026, 0, 1, 9);
    expect(dayName(new Date(2026, 0, 1, 1), now)).toBe('Today');
    expect(dayName(new Date(2025, 11, 31, 23), now)).toBe('Yesterday');
    expect(dayName(new Date(2025, 11, 30), now)).toContain('2025');
    expect(dayName(new Date(2026, 4, 2), now)).not.toContain('2026');
  });

  it('groups versions by the day they were kept', () => {
    const at = (day, hour) => ({ createdAt: new Date(2026, 2, day, hour).toISOString() });
    expect(groupByDay([at(4, 18), at(4, 9), at(3, 23)]).map((group) => group.items.length)).toEqual([2, 1]);
  });
});
