import { memo, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { EditorContent, useEditor } from '@tiptap/react';
import { createCaretNames } from './caret-names.js';
import { buildExtensions } from './extensions.js';
import { bindPendingInk } from './pending-ink.js';
import { Toolbar } from './Toolbar.jsx';

/** How near the window's edges the cursor may get. The bars above the sheet cover its top, and a standing note its foot. */
const clearOfBars = {
  get top() {
    return (document.querySelector('[data-doc-bar]')?.getBoundingClientRect().bottom ?? 0) + 16;
  },
  get bottom() {
    return (document.querySelector('.ss-notes')?.offsetHeight ?? 0) + 48;
  },
  left: 0,
  right: 0,
};

/**
 * The collaborative editor for one sync session. It must only be mounted once the session has
 * content (a local copy or the server's state): mounting on an empty replica and typing would
 * create a second title block that later merges with the server's.
 *
 * Memoised, because the page around it renders several times for every keystroke as the edit is
 * saved and sent; the editor has nothing to do with that and must not be slowed by it.
 */
export const DocumentEditor = memo(function DocumentEditor({ session, user, canEdit, toolbarTarget, onReady, focusTitle = false }) {
  const [carets] = useState(createCaretNames);
  const editor = useEditor(
    {
      extensions: buildExtensions({ session, user, renderCaret: carets.render }),
      editable: canEdit,
      // Created after render: the caret plugin publishes presence on init, which notifies the
      // page, and React forbids updating another component mid-render.
      immediatelyRender: false,
      shouldRerenderOnTransaction: false,
      editorProps: {
        attributes: {
          class: 'ss-prose',
          'aria-label': 'Document',
          spellcheck: 'true',
        },
        scrollThreshold: clearOfBars,
        scrollMargin: clearOfBars,
      },
    },
    [session],
  );

  useEffect(() => (editor ? bindPendingInk(editor, session) : undefined), [editor, session]);
  useEffect(() => (editor ? carets.bind(editor, session) : undefined), [editor, session, carets]);
  useEffect(() => {
    if (!editor) return undefined;
    onReady?.(editor);
    if (focusTitle && canEdit) editor.commands.focus(1);
    return () => onReady?.(null);
    // focusTitle only matters when the editor is first created.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);
  useEffect(() => {
    if (editor && editor.isEditable !== canEdit) editor.setEditable(canEdit);
  }, [editor, canEdit]);

  return (
    <>
      {canEdit && toolbarTarget && createPortal(<Toolbar editor={editor} />, toolbarTarget)}
      <EditorContent editor={editor} />
    </>
  );
});
