import { useEffect, useRef, useState } from 'react';
import { useEditorState } from '@tiptap/react';
import { yUndoPluginKey } from '@tiptap/y-tiptap';
import {
  Bold,
  Code,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  SquareCode,
  Strikethrough,
  Undo2,
} from 'lucide-react';
import { useAnnounce } from '../ui/Announcer.jsx';
import { LinkDialog } from './LinkDialog.jsx';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? '⌘' : 'Ctrl+';

const IN_TITLE = 'The title is plain text. Put the cursor in the text below it first.';
const IN_CODE = 'Text in a code block stays plain.';
const IN_LIST = 'A list can’t hold headings. Press the list button again to take this line out of it.';
const LISTS = ['bulletList', 'orderedList', 'taskList'];

/** Where the cursor is, from the inside out: in a list inside a list, the inner one counts. */
function readState({ editor }) {
  if (!editor) return null;
  const { $from } = editor.state.selection;
  let list = null;
  let quote = false;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const { name } = $from.node(depth).type;
    if (name === 'blockquote') quote = true;
    else if (!list && LISTS.includes(name)) list = name;
  }
  const { name, attrs } = { name: $from.parent.type.name, attrs: $from.parent.attrs };
  const { undoManager } = yUndoPluginKey.getState(editor.state);
  return {
    style: name === 'title' ? 'title' : name === 'heading' ? `h${attrs.level}` : 'p',
    inTitle: name === 'title',
    codeBlock: name === 'codeBlock',
    list,
    quote,
    bold: editor.isActive('bold'),
    italic: editor.isActive('italic'),
    strike: editor.isActive('strike'),
    code: editor.isActive('code'),
    link: editor.isActive('link'),
    canUndo: undoManager.undoStack.length > 0,
    canRedo: undoManager.redoStack.length > 0,
  };
}

function Divider() {
  return <span aria-hidden="true" className="mx-1 h-6 w-px flex-none bg-rule" />;
}

/**
 * The formatting tools, in the bar above the document. One Tab stop: the arrow keys move along it,
 * Escape goes back to the text, and Alt+F10 comes here from the text. A tool that can't be used
 * where the cursor is stays readable and reachable, and says why when it is pointed at or pressed.
 */
export function Toolbar({ editor }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [stop, setStop] = useState('Undo'); // the control Tab lands on
  const root = useRef(null);
  const announce = useAnnounce();
  const state = useEditorState({ editor, selector: readState });

  useEffect(() => {
    if (!editor) return undefined;
    const { dom } = editor.view;
    const onKeyDown = (event) => {
      if (event.key !== 'F10' || !event.altKey) return;
      event.preventDefault();
      root.current?.querySelector('[tabindex="0"]')?.focus();
    };
    dom.addEventListener('keydown', onKeyDown);
    return () => dom.removeEventListener('keydown', onKeyDown);
  }, [editor]);

  if (!editor || !state) return null;
  const chain = () => editor.chain().focus();
  const inText = state.inTitle ? IN_TITLE : state.codeBlock ? IN_CODE : null;
  const inBlock = state.inTitle ? IN_TITLE : null;
  const styleBlocked = state.inTitle ? IN_TITLE : state.list ? IN_LIST : null;
  const current = stop === 'Text style' && styleBlocked ? 'Undo' : stop;

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      editor.commands.focus();
      return;
    }
    const controls = [...root.current.querySelectorAll('button, select:not(:disabled)')];
    const index = controls.indexOf(document.activeElement);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: controls.length - 1 }[event.key];
    if (index < 0 || next === undefined) return;
    event.preventDefault();
    controls[(next + controls.length) % controls.length].focus();
  }

  function tool(label, Icon, { shortcut, active, why, onPress, name = label }) {
    return (
      <button
        type="button"
        tabIndex={current === name ? 0 : -1}
        onFocus={() => setStop(name)}
        // Pressing with the pointer leaves the cursor, and a phone's keyboard, where they are.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => (why ? announce(why) : onPress())}
        aria-disabled={why ? 'true' : undefined}
        aria-pressed={active}
        aria-label={label}
        title={why ? `${label}. ${why}` : shortcut ? `${label} (${shortcut})` : label}
        className={`grid h-10 w-10 flex-none place-items-center rounded-md focus-visible:-outline-offset-2 pointer-coarse:h-11 pointer-coarse:w-11 ${
          why ? 'cursor-not-allowed text-graphite' : active ? 'bg-carbon-wash text-carbon active:bg-ink/10' : 'text-ink hover:bg-ink/6 active:bg-ink/10'
        }`}
      >
        <Icon aria-hidden="true" size={18} strokeWidth={why ? 1.5 : 2.1} />
      </button>
    );
  }

  return (
    <>
      <div
        ref={root}
        role="toolbar"
        aria-label="Formatting"
        aria-orientation="horizontal"
        onKeyDown={onKeyDown}
        // On narrow screens the row scrolls sideways; the fading edge shows there is more.
        className="flex items-center gap-0.5 overflow-x-auto overscroll-x-contain px-1 py-1 pr-10 [mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] [scrollbar-width:none] sm:px-3 pointer-coarse:py-0.5 lg:pr-1 lg:[mask-image:none]"
      >
        {tool('Undo', Undo2, { shortcut: `${mod}Z`, why: state.canUndo ? null : 'You haven’t changed anything to undo.', onPress: () => chain().undo().run() })}
        {tool('Redo', Redo2, { shortcut: isMac ? '⌘Shift+Z' : 'Ctrl+Y', why: state.canRedo ? null : 'There is nothing to redo.', onPress: () => chain().redo().run() })}
        <Divider />
        <label className="sr-only" htmlFor="ss-block-style">
          Text style
        </label>
        <select
          id="ss-block-style"
          value={state.style}
          disabled={Boolean(styleBlocked)}
          title={styleBlocked ?? undefined}
          tabIndex={current === 'Text style' ? 0 : -1}
          onFocus={() => setStop('Text style')}
          onChange={(event) => {
            const value = event.target.value;
            if (value === 'p') chain().setParagraph().run();
            else chain().setHeading({ level: value === 'h2' ? 2 : 3 }).run();
          }}
          className="h-10 w-28 flex-none rounded-md border border-transparent bg-transparent px-2 text-sm font-semibold text-ink hover:bg-ink/6 focus-visible:-outline-offset-2 disabled:cursor-not-allowed disabled:font-normal disabled:text-graphite disabled:opacity-100 disabled:hover:bg-transparent pointer-coarse:h-11"
        >
          {state.inTitle && <option value="title">Title</option>}
          <option value="p">Body text</option>
          <option value="h2">Heading</option>
          <option value="h3">Subheading</option>
        </select>
        <Divider />
        {tool('Bold', Bold, { shortcut: `${mod}B`, active: state.bold, why: inText, onPress: () => chain().toggleBold().run() })}
        {tool('Italic', Italic, { shortcut: `${mod}I`, active: state.italic, why: inText, onPress: () => chain().toggleItalic().run() })}
        {tool(state.link ? 'Edit link' : 'Add link', Link2, { name: 'Link', active: state.link, why: inText, onPress: () => setLinkOpen(true) })}
        {tool('Strikethrough', Strikethrough, { shortcut: `${mod}Shift+S`, active: state.strike, why: inText, onPress: () => chain().toggleStrike().run() })}
        {tool('Inline code', Code, { shortcut: `${mod}E`, active: state.code, why: inText, onPress: () => chain().toggleCode().run() })}
        <Divider />
        {tool('Bulleted list', List, { shortcut: `${mod}Shift+8`, active: state.list === 'bulletList', why: inBlock, onPress: () => chain().toggleBulletList().run() })}
        {tool('Numbered list', ListOrdered, { shortcut: `${mod}Shift+7`, active: state.list === 'orderedList', why: inBlock, onPress: () => chain().toggleOrderedList().run() })}
        {tool('Checklist', ListChecks, { shortcut: `${mod}Shift+9`, active: state.list === 'taskList', why: inBlock, onPress: () => chain().toggleTaskList().run() })}
        {tool('Quote', Quote, { shortcut: `${mod}Shift+B`, active: state.quote, why: inBlock, onPress: () => chain().toggleBlockquote().run() })}
        {tool('Code block', SquareCode, { shortcut: `${mod}Alt+C`, active: state.codeBlock, why: inBlock, onPress: () => chain().toggleCodeBlock().run() })}
        {tool('Divider', Minus, { why: inBlock, onPress: () => chain().setHorizontalRule().run() })}
      </div>
      <LinkDialog editor={editor} open={linkOpen} onClose={() => setLinkOpen(false)} />
    </>
  );
}
