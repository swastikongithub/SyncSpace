# SyncSpace design direction

This records how SyncSpace's interface was derived, what was rejected, and why. No external products, screenshots or templates were used as references.

## 1. What the interface has to do

SyncSpace is a place to write documents with other people, on devices that drop off the network. Its users are individuals, small teams and study groups, often on laptops and phones with unreliable connections.

The core promise is technical: *your words converge and persist*. The core anxiety follows from it: **"is what I just typed safe, and does everyone else have it?"** Most writing tools answer with a cloud icon that is either a spinner or a tick. SyncSpace can say more, because the sync engine knows three exact facts at every moment:

1. what is saved **on this device** (IndexedDB write confirmed);
2. what is **stored on the server** (the server's durability Ack, sent only after MongoDB has the change);
3. who else is **here now**, and whether *they* have unsent changes (from presence).

The design job is to make those three facts legible without getting in the way of writing.

## 2. Concepts considered

| Concept | Idea | Strength | Weakness | Verdict |
|---|---|---|---|---|
| **A. Carbon copies / registration** | Every replica is a sheet in a carbon-copy set. When the copies agree, the sheets are *in register*, aligned like a printed page. When this device holds changes the server lacks, its sheet visibly slips out of register. Unsent text is "wet ink" that dries when the server stores it. | Maps one-to-one onto the real model (replicas, divergence, convergence). Gives the status a shape, not just a colour. Quiet while writing. | Must never become skeuomorphic decoration; every visual needs a plain-language label. | **Chosen** |
| B. Transit / switchboard | Documents as stations, updates as trains, offline as "service suspended". | Strong wayfinding vocabulary. | Movement metaphors fit transport, not writing; busy; the gimmick would wear thin. | Rejected |
| C. Field notebook | Documents as notebooks, sync as filing to an archive. | Fits offline fieldwork. | Pulls toward textured paper, cream and serif: a stock "writing app" look. Says little about *agreement* between copies. | Rejected |

Concept A also supplies a natural, period-true palette. Multi-part forms come in tinted plies (white, canary, pink, blue, green), and those plies become collaborators' identity colours.

## 3. Token plan (frontend-design pass 1)

**Colour.** Six named roles. Every pair was contrast-checked (results below).

| Name | Light | Dark | Role |
|---|---|---|---|
| Desk | `#E6E4EC` | `#14121C` | The surface around documents: a lilac-grey blotter, not cream, not slate |
| Sheet | `#FFFFFF` | `#1D1A28` | The document itself; the only bright surface |
| Ink | `#211D33` | `#ECE9F6` | Text: blue-black writing ink |
| Graphite | `#5A5670` | `#A7A2BD` | Secondary text |
| Carbon | `#4B3FC4` | `#A79BFF` | Carbon-copy violet: actions, focus, links, and the "wet ink" of unsent changes |
| Correction | `#B42318` | `#FF8A80` | Proofreader's red pencil: errors and destructive actions only |

**Plies** (people): canary, rose, sky, mint, lilac, apricot, teal, pewter. Each has a pale tint for chips and a deep tone (≥ 5:1 on the sheet) for cursors and name labels. Colour is never the only identifier: names are always shown.

**Type.**

- **Literata** (variable, with optical sizes) for everything a person *writes*: document titles and body. It was drawn for long reading on screens, and its optical-size axis lets the same family serve 17 px body and 44 px titles.
- **Atkinson Hyperlegible Next** (variable) for everything the *interface* says. It was designed for low-vision legibility, which suits a product whose status messages must be read correctly at a glance.
- One scale for the interface: 13, 14, 16, 18, 22, 28 and 32 px (`--text-*` in `styles/app.css`). 16 px is the ordinary size; 14 px is for secondary lines.
- Two clearly distinct families: serif = your words, sans = the system talking. No monospace UI labels; code blocks use the system monospace stack.

**Layout concepts compared (ASCII).**

```
Option 1, centred sheet with a "copies" rail (chosen for desktop)
┌───────────────────────────────────────────────────────────────────┐
│ ▣ SyncSpace  Physics group ▾                         Search  ⌘K   │
├────────────┬──────────────────────────────────────┬───────────────┤
│ Documents  │      ┌─────────────────────────┐     │ Copies        │
│  Thermo    │      │ Thermodynamics notes    │     │ ▮ This device │
│  Entropy   │     ▌│ The first law…          │     │ ▮ Server      │
│  + New     │      │                         │     │ ▮ Ana         │
│            │      └─────────────────────────┘     │ History       │
└────────────┴──────────────────────────────────────┴───────────────┘

Option 2, full-bleed editor with status in a footer bar (rejected)
  The status becomes a strip of small text nobody reads, and nothing in it
  says whose copy is where.

Option 3, editor with a floating status pill (rejected)
  It hides exactly the information that matters when it matters, and
  obscures text on small screens.
```

Depth: two levels only. A sheet *lies* on the desk (a hairline and a contact shadow, 3 px corners); a menu, dialog or message is *lifted* off it (`shadow-lifted`, 6 px corners). Nothing else casts a shadow.

Alignment: document text is left-aligned with a fixed measure (≈ 68 characters). Interface text is left-aligned; nothing is centred except empty states.

**Principles.**

1. *Status has a shape.* Agreement is shown as alignment, divergence as offset, and it is always paired with words.
2. *The sheet is sacred.* Nothing overlaps the writing surface. Chrome lives on the desk.
3. *Say exactly what is true.* "Stored on server" means the server acknowledged it. "On this device" means IndexedDB confirmed the write. No optimistic ticks.
4. *One moment of motion.* Copies slide back into register when a sync completes. Nothing else animates on its own.

## 4. Review against generic defaults (frontend-design pass 2)

| Plan element | Risk of being a default? | Change made |
|---|---|---|
| Serif body on a light page | Close to the "cream + serif + terracotta" cluster | Kept the serif (it earns its place for long reading) but the page is white on a **lilac-grey** desk, and the accent is **carbon violet**, not clay. The serif is used only for user content. |
| Left document sidebar | Generic SaaS shell | Kept, because navigation between documents is a real task. Restyled as a **tray of sheet edges**, and it collapses away on narrow screens. Status lives in the copies rail, not the sidebar. |
| Status as an icon in the header | The universal cloud-tick default | Replaced with the **registration mark**: two offset squares that come into alignment, plus a text label. It opens the full copies panel. |
| Coloured avatar circles for people | Default presence pattern | People are **plies**: a tinted sheet-edge chip with the name. Cursors use the ply's deep tone. A caret is named when its owner arrives or starts again after a pause, and when pointed at; otherwise a small tab marks it. |
| Card grid for the workspace home | The SaaS-card kit | **One stack of overlapping sheets**: title, first line, who edited it last and when. A document with unsent edits slips out of line and uncovers the server's copy; one that isn't on this device while offline is an empty place in the stack. |
| Fade-up entrance animations | Generated-page tell | None. The only autonomous motion is the registration snap. |
| ALL-CAPS section labels, `A · B · C` metadata, `→` on buttons | Template chrome | Sentence-case labels; metadata written as sentences ("Edited by Ana 4 minutes ago"); buttons say what they do. |

## 5. Interaction model

- **The copies rail** (desktop: right column; mobile: a dialog opened from the document bar) shows the copies as a pile of small sheets: one page when they agree, with this device's sheet slipped out, in violet, while it holds unsent changes. A collaborator's sheet, in their colour, slips the other way while theirs do. Beside the pile stands the answer to "is my writing safe, and does everyone have it?" ("Everything here is stored", "22 edits are only on this device"). Below it every copy is listed the same way: its sheet, whose it is, how it is:

  | Replica | States |
  |---|---|
  | This device | Saved. Opens offline too · Saving… · Not kept here · Couldn't save · No copy here |
  | Server | Has all your edits · Storing your edits… · Not reachable, and why · Signed out · Access removed |
  | Collaborator | Editing · Reading · Has edits still on the way (from their presence) |

  The words hold still while someone writes and change once it is all stored and quiet for 0.8 s: good news may come a moment late, never early. They change in the same frame as the copy starts to move. The app can't know about edits on a device that is offline elsewhere, so it never claims that every copy is the same.

- **Wet ink.** Paragraphs edited since the server last confirmed get a carbon mark in the margin. The mark fades once the paragraph is stored and has been left alone for a moment; writing brings it back at once. Offline, the marks show exactly which paragraphs exist only here.
- **Offline is not an error.** The note is informational and sits inside the header, so losing the connection never moves the page. It counts *documents* with unsent edits; the exact number of *edits* is said in one place, the open document's own status. Editing is never blocked for documents that are on the device. Documents not on the device say so plainly.
- **An earlier version is not the page.** It is on grey paper under a violet label that stays in view. Escape or *Back to the document* returns to the place you were reading.
- **Lists hold their place.** A list whose length is known holds that many lines while it loads; one whose length isn't comes last. Search keeps the last results until newer ones arrive, and offline looks only at the titles on this device.
- **Restores and recoveries are announced**, with who did them and how to undo (restore the "Before restoring…" version). The news stands as a note at the bottom, never above the sheet, so the page doesn't move under someone who is writing.
- **A silent server is asked again.** When the browser has a network but the server doesn't answer, lists ask again by themselves, ever more slowly, up to once a minute.
- **One bar, one heading.** Every page in the app has the same bar. A page inside a workspace starts with the way back, its name and one sentence. The browser's tab names the page or the document.
- **Failures stay.** A message that something failed remains until it is dismissed, because it may say what to do next. News leaves after five seconds.
- **Unavailable actions say why**, and the keyboard can reach them ("Needs a connection").
- **Keyboard:** ⌘/Ctrl-K search. Alt+F10 goes to the toolbar, the arrow keys move along it, Escape goes back to the text. Escape closes panels. Every control is reachable by Tab, with a visible 2 px carbon focus ring.

## 6. Motion and reduced motion

Shared motion is GSAP (`src/ui/motion.js`), and every movement starts from wherever the last one left off, so all of it can be interrupted.

| What | Time | Movement |
|---|---|---|
| Copies slipping out of line or back (the marks, the pile, a document's sheet in the list) | 240 ms | The only movement nobody asked for. A copy slips at once when it is cut off, or once an edit has waited a second; never for each keystroke. It comes back when everything is stored, and is violet until it lies in line again |
| Wet ink drying | 200 ms | Fades, all marks together, 600 ms after the last edit in the paragraph |
| A menu | 140 ms in, 100 ms out; at once from the keyboard | Grows from the corner nearest its button, upwards when there is no room below, so the page never moves to show it |
| A dialog | 200 ms in, closes at once | Fades in with an 8 px rise; the shade fades with it |
| The message at the bottom | 200 ms in, 140 ms out | Rises, and leaves the way it came |
| This device's copy on the sign-in table | 600 ms part of the way in, 240 ms into line, 360 ms out and back | One step for each field finished; the server's answer |
| The tabs of the sign-in sheet | 240 ms | What both forms share slides to its place |
| The light under the sign-in table | 4.5 s, then still | Moves when the page opens, the tab changes or the server answers; never while you type, and only with a graphics chip |

Anything opened from the keyboard, menus and every dialog included, appears at once, and a menu closed from it goes at once. Buttons answer a press immediately, with no transition. With `prefers-reduced-motion: reduce`, copies jump to their place and the rest only fades. The devices on the landing page have a spring of their own, driven by GSAP (see [landing-page-design.md](landing-page-design.md)).

## 7. Contrast verification

Measured with the WCAG 2.x relative-luminance formula (script in the development log):

- Ink on sheet: 16.3 : 1 (light), 14.3 : 1 (dark). Graphite on desk: 5.6 : 1 / 7.5 : 1.
- Carbon text on sheet: 7.5 : 1 / 7.1 : 1. Button text on carbon: 7.5 : 1 / 7.8 : 1.
- Wet-ink mark (non-text UI) on sheet: 4.0 : 1 (≥ 3 : 1 required).
- All eight ply deep tones on the sheet: 5.3–7.8 : 1 (light), 8.1–11.2 : 1 (dark).
- Correction red: 6.6 : 1 / 7.5 : 1.

## 8. Advanced graphics: Three.js, React Three Fiber, WebGPU, Spline

See [ADR 0005](adr/0005-advanced-graphics.md) for the measured evaluation. Summary: the concept *is* spatial (layered sheets), but every spatial element SyncSpace needs is a handful of offset planes carrying real, selectable, screen-reader-visible text. CSS 3D transforms and SVG do that at zero bundle cost. A measured R3F prototype of the same scene cost +233 KB gzip (WebGL) or +422 KB gzip (WebGPU) for no user-visible gain, so none of the four technologies ships in the product's screens.

The public landing page is the exception ([ADR 0007](adr/0007-landing-page-graphics.md)): its "light table" uses Three.js, React Three Fiber and WebGPU to show copies diverging and merging, and a smaller scene shows the app on a laptop and a phone. Both are lazy-loaded and kept out of the app. Its direction and reasoning are in [landing-page-design.md](landing-page-design.md).

## 9. Sign-in pages

`/signin`, `/register` and `/invite/:token` share one layout route (`AuthLayout` in `features/auth/AuthPages.jsx`), so the table behind the form goes on as you move between them. Styles are hand-written in `features/auth/auth.css`.

**The job.** Get people in quickly, and make the product's one idea visible to someone who arrives here first, often from an invitation link.

**The direction: a sheet on the lit table.** The whole page is the light table, with ShaderGradient as the lamp under its glass. Two paper copies of the landing page's page ("Lab notes, week 6") lie on it, with the tabs *Server* and *This device*. The form is a sheet on top of them, and *Sign in* and *Create account* are its two tabs. What you type is in the writing face and in violet, because only this device has it, and turns to ink when the server accepts it. While you register, your name stands on the page as the flag other people will see. An invitation is the same sheet: who it is from, who it is for, what you can do, until when; the page behind carries the workspace's name.

The owner asked for this on 2026-12-28. Before, the form stood beside a halftone drawing of two sheets, whose grey bars nobody could read.

| Moment | The table | The words |
|---|---|---|
| Signed out | This device's copy lies out of line | "Not signed in on this device" |
| Filling the form | It comes at most half way in, one step for each field finished; the light stays still | |
| Signing in | Further in | "Signing in…" |
| Success | Into line, and the app opens | "In step with the server", button "Signed in" |
| Failure | Out, and back to where it rests | The problem, below the button, so nothing moves under a finger |

Rejected: the split-screen template (brand gradient, testimonial, logo strip), floating labels, an eye icon for the password, a gradient button, fade-up entrances.

**Form details.** Labels above fields. *Show/Hide* for the password is a button in words. A *Caps Lock is on* note appears while it is. A new password shows its length as a rule of ticks, with "*n* more characters." in words. `autocomplete="username"` / `current-password` / `new-password` for password managers. An address typed on one tab is kept on the other.

**When no answer comes.** After ten seconds the page says so and offers *Try again*; a late yes still opens the app. If a registration went unanswered, the page says that it doesn't know whether the account exists, and trying again with the same details signs in to it if it does.

**Technology.**

- The light (`Lamp.jsx`, `SignInLight.jsx`) is fetched once the page is idle, only on windows at least 64 rem wide, and never with reduced motion, data saver, or without a graphics chip that works (drawn by the processor, it slowed down typing); the CSS light is there from the first paint and stays otherwise. It moves for 4.5 seconds after a change, then draws nothing (an e2e test asserts it).
- ShaderGradient's shader goes beyond the colours it is given, so they are softened first; words on the glass keep at least 5.8 : 1 while it moves, in both themes.
- What the page knows (how far the form is, where the copy lies, what to say when an attempt fails) is pure functions in `registration.js`, unit-tested.
- The success moment holds the session change: `signIn`/`register` take a `beforeCommit` step, awaited after the server accepts and before the tab switches user, because that switch remounts the whole router. It lasts 240 ms, as long as the slide into line.

## 10. Design reviews

Screenshot-based reviews of the built interface, their findings and the changes made are logged in [design-reviews.md](design-reviews.md).
