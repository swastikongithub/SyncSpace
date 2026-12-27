import { describe, expect, it } from 'vitest';
import { snippetAround } from '../src/documents/snippet.js';

const filler = 'Some sentences that come before and after the part that matters here. ';

describe('search snippets', () => {
  it('starts and ends at whole words, with an ellipsis where the text was cut', () => {
    const text = `${filler.repeat(3)}Entropy never decreases. ${filler.repeat(5)}`;
    const snippet = snippetAround(text, 'entropy');
    expect(snippet).toMatch(/^….*Entropy never decreases\..*…$/);
    const words = new Set(text.split(' '));
    for (const word of snippet.slice(1, -1).split(' ')) expect(words).toContain(word);
  });

  it('gives a short text whole, on one line', () => {
    expect(snippetAround('The first law\n\nEnergy is\tconserved', 'LAW energy')).toBe('The first law Energy is conserved');
  });

  it('is null when the text does not match', () => {
    expect(snippetAround('Heat', 'cold')).toBeNull();
    expect(snippetAround('', 'cold')).toBeNull();
  });

  it('starts with the match when what comes before has no word to start at', () => {
    expect(snippetAround(`${'x'.repeat(300)}needle in a word`, 'needle')).toBe('…needle in a word');
  });

  it('cuts writing without spaces between words, and never in the middle of a character', () => {
    const snippet = snippetAround(`${'熱力学の第一法則はエネルギー保存。'.repeat(9)}終わり${'🌻'.repeat(200)}`, '終わり');
    expect(snippet.startsWith('…')).toBe(true);
    expect(snippet.isWellFormed()).toBe(true);
    expect(snippetAround(`${'🌻'.repeat(61)} heat`, 'heat').isWellFormed()).toBe(true);
  });

  it('keeps its place when letters change length with their case', () => {
    expect(snippetAround(`${'İ'.repeat(20)} heat pump`, 'HEAT')).toContain('heat pump');
  });
});
