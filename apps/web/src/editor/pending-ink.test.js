// Which paragraphs are marked as not yet on the server, without a browser: the plugin's state only.
import { getSchema } from '@tiptap/core';
import { EditorState } from '@tiptap/pm/state';
import { ySyncPluginKey } from '@tiptap/y-tiptap';
import { describe, expect, it } from 'vitest';
import { schemaExtensions } from './extensions.js';
import { pendingInkKey, pendingInkPlugin } from './pending-ink.js';

const schema = getSchema(schemaExtensions());
const block = (type, text) => schema.node(type, null, text ? [schema.text(text)] : []);
const page = (...texts) => schema.node('doc', null, [block('title', 'Title'), ...texts.map((text) => block('paragraph', text))]);

function start(...texts) {
  return EditorState.create({ doc: page(...texts), plugins: [pendingInkPlugin()] });
}
/** Types at the start of the paragraph that says `text`. */
function type(state, text, typed) {
  let at = -1;
  state.doc.forEach((node, offset) => {
    if (node.textContent === text) at = offset + 1;
  });
  return state.apply(state.tr.insertText(typed, at));
}
/** A collaborator's change, the way the Yjs binding applies it: the whole document is replaced. */
function remote(state, doc) {
  return state.apply(state.tr.replaceWith(0, state.doc.content.size, doc.content).setMeta(ySyncPluginKey, { isChangeOrigin: true }));
}
function marked(state) {
  return pendingInkKey.getState(state).marks.find().map((mark) => `${state.doc.nodeAt(mark.from).textContent}${mark.spec.drying ? ' (drying)' : ''}`);
}
const send = (state, meta) => state.apply(state.tr.setMeta(pendingInkKey, meta));
const later = () => Date.now() + 1;

describe('wet ink', () => {
  it('marks the paragraphs written in, and never the title', () => {
    let state = start('one', 'two', 'three');
    state = type(state, 'two', '2 ');
    expect(marked(state)).toEqual(['2 two']);
    expect(marked(type(state, 'Title', 'My '))).toEqual(['2 two']);
    // Writing in the next paragraph leaves this one marked: it is no more stored than it was.
    expect(marked(type(state, 'three', '3 '))).toEqual(['2 two', '3 three']);
  });

  it('dries only what is stored and has been left alone', () => {
    let state = type(type(start('one', 'two'), 'one', '1 '), 'two', '2 ');
    expect(marked(send(state, { dry: { upTo: 1, before: later() }, fade: true }))).toEqual(['1 one (drying)', '2 two']);
    expect(marked(send(state, { dry: { upTo: 2, before: 0 }, fade: true }))).toEqual(['1 one', '2 two']);
    state = send(state, { dry: { upTo: 2, before: later() }, fade: true });
    expect(marked(send(state, { dried: true }))).toEqual([]);
  });

  it('brings the mark back when someone writes in a paragraph that is drying', () => {
    let state = type(start('one', 'two'), 'one', '1 ');
    state = send(state, { dry: { upTo: 1, before: later() }, fade: true });
    state = type(state, '1 one', 'again ');
    expect(marked(state)).toEqual(['again 1 one']);
    expect(marked(send(state, { dried: true }))).toEqual(['again 1 one']);
  });

  it('keeps the marks through a collaborator’s change, wherever it lands', () => {
    const state = type(start('one', 'two', 'three'), 'two', '2 ');
    expect(marked(remote(state, page('one', '2 two', 'three!')))).toEqual(['2 two']);
    expect(marked(remote(state, page('new', 'one', '2 two', 'three')))).toEqual(['2 two']);
    expect(marked(remote(state, page('one', 'new', '2 two', 'x', 'y', 'three')))).toEqual(['2 two']);
    expect(marked(remote(state, page('one', '2 two, and theirs', 'three')))).toEqual(['2 two, and theirs']);
    expect(marked(remote(state, page('2 two', 'three')))).toEqual(['2 two']);
    expect(marked(remote(state, page('one', 'three')))).toEqual([]);
  });
});
