import { describe, expect, it } from 'vitest';
import { createReplicaNetwork } from '../../lib/replica-network.js';
import { readPages, takeStock } from './pages.js';
import { OPENING_TEXT, pose, SHEET_IDS, TIMING } from './sheet-specs.js';
import { createStageStore } from './stage-store.js';
import { createStoryPlayer } from './story.js';

const network = () => createReplicaNetwork({ seed: OPENING_TEXT, latency: 0 });
const words = (page, ranges) => ranges.map(([from, to]) => page.text.slice(from, to));
const IN_LINE = { x: 0, z: 0, turn: 0, lift: 0 };
const place = (id, page, narrow = false) => pose(id, { slipped: page.slipped, lifted: false, narrow, aside: false });

describe('what the table shows', () => {
  it('opens on exactly what its copies hold when the story starts, before the story has loaded', () => {
    const copies = network();
    void createStoryPlayer(copies).enter('hero'); // up to its first wait
    expect(readPages(copies)).toEqual(createStageStore().get().pages);
    expect(createStageStore().get().pages.you.slipped).toBe(true);
  });

  it('lays copies that agree exactly on top of each other', () => {
    const copies = network();
    copies.insert('phone', 0, 'Ana writes. ');
    const pages = readPages(copies);
    expect(new Set(SHEET_IDS.map((id) => pages[id].text)).size).toBe(1);
    for (const id of SHEET_IDS) expect(place(id, pages[id])).toEqual(IN_LINE);
  });

  it('keeps an offline copy in line until it holds something the server lacks', () => {
    const copies = network();
    copies.setOnline('laptop', false);
    copies.insert('phone', 0, 'Ana writes. ');
    expect(readPages(copies).you.slipped).toBe(false);
    copies.insert('laptop', copies.text('laptop').length, ' Mine.');
    const pages = readPages(copies);
    expect(pages.you.slipped).toBe(true);
    expect(words(pages.you, pages.you.unsent)).toEqual([' Mine.']);
    expect(place('you', pages.you).x).toBeGreaterThan(0.3);
    expect(place('key', pages.key)).toEqual(IN_LINE);
    expect(place('ana', pages.ana)).toEqual(IN_LINE);
  });

  it('slides the two devices’ copies to opposite sides, and down the page where there is no side', () => {
    const slipped = { slipped: true };
    expect(Math.sign(place('ana', slipped).x)).toBe(-Math.sign(place('you', slipped).x));
    expect(place('you', slipped, true).z).toBeGreaterThan(place('you', slipped, true).x);
  });

  it('marks exactly the words a reconnection carries, each way', () => {
    const copies = network();
    copies.setOnline('laptop', false);
    copies.insert('laptop', copies.text('laptop').length, ' Mine.');
    copies.insert('phone', 0, 'Hers. ');
    const reconnection = { device: 'laptop', before: takeStock(copies) };
    copies.setOnline('laptop', true);
    const { key, you, ana } = readPages(copies, { reconnection });
    expect(key.text).toBe(you.text);
    expect(words(you, you.unsent)).toEqual([' Mine.']); // still to dry
    expect(words(you, you.arriving)).toEqual(['Hers. ']);
    expect(words(key, key.arriving)).toEqual([' Mine.']);
    expect(words(ana, ana.arriving)).toEqual([' Mine.']);
    // Once it has landed, nothing is marked and every copy is back in line.
    for (const page of Object.values(readPages(copies))) expect(page).toMatchObject({ slipped: false, unsent: [], arriving: [] });
  });

  it('passes words on through the server, calls them stored only later, and lines the copies up last', () => {
    expect(TIMING.toServer).toBeLessThan(TIMING.toCopies);
    expect(TIMING.toServer).toBeLessThan(TIMING.stored);
    expect(Math.max(TIMING.stored, TIMING.toCopies, TIMING.fromServer)).toBeLessThan(TIMING.backInLine);
    expect(TIMING.backInLine + 0.8).toBeLessThanOrEqual(TIMING.end);
  });

  it('shows a caret on every connected copy, and only on its own when cut off', async () => {
    const copies = network();
    const player = createStoryPlayer(copies, { keystroke: 0 });
    await player.enter('together');
    const seen = (id) => readPages(copies, { carets: player.carets() })[id].carets.map((caret) => caret.who).sort();
    expect(seen('key')).toEqual(['ana', 'you']);
    copies.setOnline('laptop', false);
    expect(seen('key')).toEqual(['ana']);
    expect(seen('you')).toEqual(['you']);
  });
});

describe('stage store', () => {
  it('notifies only on real changes', () => {
    const store = createStageStore();
    const seen = [];
    store.subscribe((state) => seen.push(state.chapter));
    store.set({ chapter: 'hero' });
    store.set({ chapter: 'offline' });
    store.set({ chapter: 'offline' });
    expect(seen).toEqual(['offline']);
  });
});
