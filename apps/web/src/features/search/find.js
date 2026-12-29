import { matchRanges } from '@syncspace/shared/search';
import { api, NetworkError } from '../../lib/api.js';

/** Titles of the documents kept on this device, matched the way the server matches. */
export async function searchTitles(store, text) {
  const docs = (await store.listDocs()).filter((meta) => meta.workspaceId);
  const items = docs
    .filter((meta) => matchRanges(meta.title ?? '', text).length > 0)
    .map((meta) => ({ id: meta.docId, workspaceId: meta.workspaceId, title: meta.title, snippet: null }))
    .sort((a, b) => a.title.localeCompare(b.title));
  return { items, looked: docs.length };
}

/**
 * Answers a search: { items } from the server, or { items, looked } from the titles of the
 * `looked` documents on this device when the server can't be reached, or { items: [], failure }.
 */
export async function find(text, { store, signal }) {
  try {
    const { results } = await api.get(`/search?q=${encodeURIComponent(text)}`, { signal });
    return { items: results };
  } catch (error) {
    if (!(error instanceof NetworkError)) return { items: [], failure: error.message };
    const local = store && (await searchTitles(store, text).catch(() => null));
    return local ?? { items: [], failure: 'Search needs a connection: this browser keeps no documents to look through.' };
  }
}
