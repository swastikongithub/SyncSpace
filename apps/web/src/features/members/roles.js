// The roles in plain words, wherever one is chosen or shown. What each may do is decided in
// @syncspace/shared/roles and enforced by the server; these sentences describe it.
export const ROLE = {
  owner: { name: 'Owner', one: 'an owner', can: 'Writes and edits, and decides who is here and what they can do.' },
  editor: { name: 'Editor', one: 'an editor', can: 'Writes, edits and restores documents.' },
  viewer: { name: 'Viewer', one: 'a viewer', can: 'Reads every document, but can’t change anything.' },
};
