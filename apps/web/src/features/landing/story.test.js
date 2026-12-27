import * as Y from 'yjs';
import { describe, expect, it } from 'vitest';
import { createReplicaNetwork, unsentRanges } from '../../lib/replica-network.js';
import { createStoryPlayer, STORY, STORY_BASE, storyTextAfter } from './story.js';
import { caretAt, layoutPage, PAGE, rangeRects, splitRuns } from './text-layout.js';

// A monospaced stand-in for the canvas: every character is 20 units wide (51 fit on a line).
const measure = (text) => text.length * 20;

describe('page layout', () => {
  it('wraps at spaces, keeps paragraphs, and accounts for every character', () => {
    const text = `${'word '.repeat(30).trim()}\nSecond paragraph.`;
    const { lines } = layoutPage(text, measure);
    expect(lines.length).toBe(4); // 149 characters wrap to three lines, then the second paragraph
    for (const line of lines) expect(measure(text.slice(line.start, line.end).trimEnd())).toBeLessThanOrEqual(PAGE.width);
    expect(lines[0].start).toBe(0);
    expect(text.slice(lines[3].start, lines[3].end)).toBe('Second paragraph.');
    expect(lines[3].top).toBeGreaterThan(lines[2].top + PAGE.lineHeight); // the paragraph gap
    for (let i = 1; i < 3; i += 1) expect(lines[i].start).toBe(lines[i - 1].end); // no characters lost
  });

  it('breaks a word longer than a line', () => {
    const { lines } = layoutPage('x'.repeat(120), measure);
    expect(lines.map((line) => line.end - line.start)).toEqual([51, 51, 18]);
  });

  it('places carets and range rectangles on the right lines', () => {
    const text = 'Hello there.\nAnother line.';
    const layout = layoutPage(text, measure);
    expect(caretAt(layout, text, 5, measure).x).toBe(100);
    expect(caretAt(layout, text, text.length, measure).x).toBe(measure('Another line.'));
    expect(caretAt(layout, text, 13, measure).top).toBeGreaterThan(caretAt(layout, text, 0, measure).top);
    const rects = rangeRects(layout, text, 6, 20, measure);
    expect(rects).toHaveLength(2);
    expect(rects[0]).toMatchObject({ x0: 120, x1: 240 });
    expect(rects[1]).toMatchObject({ x0: 0, x1: 140 });
  });

  it('splits a line into marked and unmarked runs', () => {
    expect(splitRuns(0, 10, [[3, 5]])).toEqual([
      { start: 0, end: 3, marked: false },
      { start: 3, end: 5, marked: true },
      { start: 5, end: 10, marked: false },
    ]);
    expect(splitRuns(0, 10, [])).toEqual([{ start: 0, end: 10, marked: false }]);
  });
});

describe('unsent ranges', () => {
  it('finds exactly the characters another replica lacks, wherever they are', () => {
    const network = createReplicaNetwork({ seed: 'Alpha beta gamma.', latency: 0 });
    network.setOnline('laptop', false);
    network.insert('laptop', 5, ' ONE'); // inside the text
    network.insert('laptop', network.text('laptop').length, ' TWO'); // at the end
    network.insert('phone', 0, 'Ana: '); // the server has this; the laptop does not
    const laptop = network.docs.laptop.getText('page');
    const ranges = unsentRanges(laptop, Y.encodeStateVector(network.docs.server));
    const text = laptop.toString();
    expect(ranges.map(([from, to]) => text.slice(from, to))).toEqual([' ONE', ' TWO']);

    // And the other way: what the laptop has not received from the server.
    const server = network.docs.server.getText('page');
    const missing = unsentRanges(server, Y.encodeStateVector(network.docs.laptop));
    expect(missing.map(([from, to]) => server.toString().slice(from, to))).toEqual(['Ana: ']);

    network.setOnline('laptop', true);
    expect(unsentRanges(network.docs.laptop.getText('page'), Y.encodeStateVector(network.docs.server))).toEqual([]);
  });
});

describe('the story', () => {
  const player = () => {
    const network = createReplicaNetwork({ seed: STORY_BASE, latency: 0 });
    return { network, story: createStoryPlayer(network, { keystroke: 0 }) };
  };

  it('starts every chapter from the state the earlier chapters left', async () => {
    const { network, story } = player();
    await story.enter('offline', { animate: false });
    expect(network.online.laptop).toBe(false);
    expect(network.text('laptop')).toContain('Method: weigh the cup first');
    expect(network.text('server')).not.toContain('Method:');
    expect(network.text('server')).toContain('Read sheet 4 first.');
    expect(network.text('laptop')).not.toContain('Read sheet 4 first.');
    expect(network.unsent.laptop).toBeGreaterThan(0);
  });

  it('merges every copy when the laptop reconnects, keeping both people’s edits', async () => {
    const { network, story } = player();
    await story.enter('stored', { animate: true });
    const texts = ['laptop', 'server', 'phone'].map((replica) => network.text(replica));
    expect(new Set(texts).size).toBe(1);
    for (const phrase of ['Room 214', 'spare thermometer', 'Ben has the samples', 'Method: weigh', 'Read sheet 4 first.']) expect(texts[0]).toContain(phrase);
  });

  it('opens cut off, holding a line nobody else has, then merges it', async () => {
    const { network, story } = player();
    const playing = story.enter('hero');
    expect(network.online.laptop).toBe(false);
    expect(network.text('laptop')).toContain('Room 214');
    expect(network.text('server')).not.toContain('Room 214');
    await playing;
    expect(network.text('phone')).toBe(network.text('laptop'));
    expect(network.text('server')).toContain('Room 214');
  });

  it('types character by character, leaving a caret where each person stopped', async () => {
    const { network, story } = player();
    const seen = new Set();
    story.subscribe(() => seen.add(network.text('phone')));
    await story.enter('together', { animate: true });
    expect(seen.size).toBeGreaterThan(20); // one state per keystroke
    const caret = story.carets().find(({ who }) => who === 'ana');
    expect(caret).toMatchObject({ who: 'ana', device: 'phone', typing: false });
    const index = Y.createAbsolutePositionFromRelativePosition(caret.position, network.docs.server).index;
    expect(network.text('server').slice(0, index).endsWith('Ben has the samples.')).toBe(true);
  });

  it('keeps each person’s words in order while the other’s arrive in the middle of them', async () => {
    // Real delays, so each person's text moves under the other's caret.
    const network = createReplicaNetwork({ seed: STORY_BASE, latency: 6 });
    const story = createStoryPlayer(network, { keystroke: 4, random: () => 0.5 });
    await story.enter('together');
    await new Promise((resolve) => setTimeout(resolve, 60));
    for (const replica of ['laptop', 'server', 'phone']) {
      expect(network.text(replica)).toContain('I’ll bring the spare thermometer.');
      expect(network.text(replica)).toContain('Ben has the samples.');
    }
  });

  it('replays a chapter identically when it is entered again', async () => {
    const { network, story } = player();
    await story.enter('together', { animate: false });
    const first = network.text('server');
    await story.enter('history', { animate: false });
    await story.enter('together', { animate: false });
    expect(network.text('server')).toBe(first);
  });

  it('knows the text at each point in the story (for the history proofs)', () => {
    const after = (chapters) => storyTextAfter((options) => createReplicaNetwork(options), chapters);
    expect(after([])).toBe(STORY_BASE);
    expect(after(['hero'])).toContain('Room 214');
    expect(after(STORY.map((entry) => entry.chapter))).toContain('Method:');
  });
});
