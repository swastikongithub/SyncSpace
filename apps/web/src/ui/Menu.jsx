import { Check } from 'lucide-react';
import { cloneElement, useEffect, useId, useRef, useState } from 'react';
import { byKeyboard, gsap, reducedMotion, TIME, useGSAP } from './motion.js';

/** The corner nearest the button, which the menu grows from. */
const ORIGIN = {
  bottom: { start: 'origin-top-left', end: 'origin-top-right' },
  top: { start: 'origin-bottom-left', end: 'origin-bottom-right' },
};

/** The app header's height, which nothing may open behind. */
const HEADER = 56;

/**
 * Slides the menu along its button's edge when the window is too narrow for it, 8 px clear of the
 * side, and opens it upwards when there is room only there, so the page never moves to show it.
 */
function keepOnScreen(root, list, align) {
  const { left, right, top, bottom } = root.getBoundingClientRect();
  const needed = list.offsetHeight + 14;
  const up = bottom + needed > window.innerHeight && top - HEADER >= needed;
  list.toggleAttribute('data-up', up);
  const width = list.offsetWidth;
  const viewport = document.documentElement.clientWidth;
  if (align === 'end') list.style.right = `${Math.min(0, right - width - 8)}px`;
  else list.style.left = `${Math.min(0, viewport - 8 - width - left)}px`;
}

/**
 * A disclosure menu with keyboard support (arrow keys, Home/End, Escape returns focus).
 * `trigger` is a button element; `items` are { label, onSelect, icon?, danger?, disabled?, checked? }
 * or { separator: true } or { heading }, each with an optional className. Items with `checked` are radio items (one choice of several).
 * An item that is `disabled` can still be reached, so its `hint` can say why.
 * It grows from its button when clicked. From the keyboard it opens and closes at once.
 */
export function Menu({ trigger, items, align = 'end', side = 'bottom', label }) {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false); // closed, and fading out
  const menuId = useId();
  const root = useRef(null);
  const list = useRef(null);
  const button = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    const items = list.current;
    (items?.querySelector('[aria-checked="true"][data-lead], [aria-current="true"]') ?? [...(items?.querySelectorAll('[role^="menuitem"]') ?? [])].find((item) => item.offsetParent))?.focus();
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  useGSAP(
    () => {
      if (!list.current) return;
      if (open) {
        keepOnScreen(root.current, list.current, align);
        // Only in a window with room neither below nor above does the page move, just enough.
        list.current.scrollIntoView({ block: 'nearest' });
        if (reducedMotion()) gsap.set(list.current, { scale: 1 });
        gsap.to(list.current, { opacity: 1, scale: 1, duration: byKeyboard() ? 0 : TIME.menu });
      } else {
        gsap.to(list.current, { opacity: 0, duration: byKeyboard() ? 0 : TIME.leave, onComplete: () => setLeaving(false) });
      }
    },
    { dependencies: [open] },
  );

  function show() {
    setLeaving(true);
    setOpen(true);
  }

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) button.current?.focus();
  }

  function onKeyDown(event) {
    const entries = [...(list.current?.querySelectorAll('[role^="menuitem"]') ?? [])].filter((entry) => entry.offsetParent);
    const index = entries.indexOf(document.activeElement);
    const move = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: entries.length - 1 }[event.key];
    if (move !== undefined) {
      event.preventDefault();
      entries[(move + entries.length) % entries.length]?.focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Tab') {
      close(false);
    }
  }

  return (
    <div ref={root} className="relative" onKeyDown={open ? onKeyDown : undefined}>
      {cloneElement(trigger, {
        ref: button,
        'aria-haspopup': 'menu',
        'aria-expanded': open,
        'aria-controls': open ? menuId : undefined,
        onClick: () => (open ? setOpen(false) : show()),
      })}
      {(open || leaving) && (
        <div
          ref={list}
          inert={!open}
          // Where the first opening starts from; GSAP moves it on from here.
          style={{ opacity: 0, transform: 'scale(0.97)' }}
          id={menuId}
          role="menu"
          aria-label={label}
          className={`absolute z-40 scroll-my-4 max-h-[min(28rem,calc(100dvh-5rem))] w-max min-w-[min(14rem,calc(100vw-1rem))] max-w-[min(20rem,calc(100vw-1rem))] overflow-y-auto overscroll-contain rounded-lg bg-sheet p-1.5 shadow-lifted ${
            side === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          } ${align === 'end' ? 'right-0' : 'left-0'} ${ORIGIN[side][align]} data-up:bottom-full data-up:top-auto data-up:mb-1.5 data-up:mt-0 ${align === 'end' ? 'data-up:origin-bottom-right' : 'data-up:origin-bottom-left'}`}
        >
          {items.map((item, index) => {
            if (item.separator) return <div key={`sep-${index}`} role="separator" className={`my-1.5 border-t border-rule ${item.className ?? ''}`} />;
            if (item.heading) {
              return (
                <p key={`heading-${index}`} className={`px-3 pb-1 pt-2 text-sm text-graphite [overflow-wrap:anywhere] ${item.className ?? ''}`}>
                  {item.heading}
                </p>
              );
            }
            const Icon = item.icon;
            return (
              <button
                key={item.key ?? item.label}
                type="button"
                role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
                aria-checked={item.checked === undefined ? undefined : item.checked}
                aria-disabled={item.disabled ? 'true' : undefined}
                aria-current={item.current ? 'true' : undefined}
                // A menu that is one set of choices opens on the current one.
                data-lead={items.every((other) => other.checked !== undefined) || undefined}
                tabIndex={-1}
                onClick={() => {
                  if (item.disabled) return;
                  // Focus goes back to the button first, so a dialog this opens returns it there.
                  close();
                  item.onSelect?.();
                }}
                className={`flex min-h-10 w-full items-center gap-2.5 rounded-md px-3 text-left text-base focus-visible:-outline-offset-2 ${
                  item.disabled ? 'cursor-not-allowed text-graphite' : item.danger ? 'text-correction hover:bg-correction-wash active:bg-correction-wash' : 'text-ink hover:bg-ink/6 active:bg-ink/10'
                } ${item.current ? 'font-bold' : ''} ${item.className ?? ''}`}
              >
                {Icon && <Icon aria-hidden="true" size={17} className="flex-none" />}
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.hint && <span className="text-sm text-graphite">{item.hint}</span>}
                {(item.checked || item.current) && <Check aria-hidden="true" size={16} className="flex-none text-carbon" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
