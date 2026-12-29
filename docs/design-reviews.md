# Design reviews

Reviews of the built interface, from screenshots captured with Playwright (desktop 1440×900, Pixel 7 phone) against seeded demo data. Each finding lists what changed.

## Review 1: first build (2026-10-12)

**Method:** a scripted session with two signed-in people editing the same document, one going offline, history opened, members page, and a viewer on a phone. Screens were reviewed against [design.md](design.md), then with the design plugin's `design:design-critique` framework (usability, hierarchy, consistency, accessibility). Automated checks: axe (WCAG 2.2 AA tags) on six screens in the end-to-end suite, and measured colour contrast.

### What works

- **Sync state has a shape and words that agree.** Offline, the header reads "Saved on this device only", the device plate in the registration mark slips out of register, the copies panel gives an exact unsent count, and the edited paragraphs carry a carbon wet-ink rule. All four come from the same engine state.
- **The sheet dominates.** The document title (Literata at display size) and body text draw the eye first; status and tools sit on the desk around it.
- **Presence is identity, not decoration.** Ply-coloured carets with names, and the copies panel lists who is here and whether they have edits on the way.
- **Viewer state is explicit** on desktop and phone ("You're a viewer…", status "Up to date", no toolbar).

### Findings and changes

| # | Finding | Severity | Change |
|---|---|---|---|
| 1 | Document list excerpts ran headings into prose ("…short. The first law Energy is conserved…") | Moderate | Excerpts skip headings and end each block as a sentence; headings stay searchable |
| 2 | After scrolling, the side panel's heading slid under the sticky document bar, because the toolbar row wasn't included in the offset | Moderate | Panel offset follows the bar's real height with or without the toolbar (measured: panel top 154.9 px, bar bottom 154 px) |
| 3 | Opening a version while scrolled left its banner (Restore / Back to current) off-screen | Moderate | The version scrolls into view and focus moves to its heading |
| 4 | "Remove" on the members page removed a person immediately | Moderate | Confirmation dialog naming the person and the consequence |
| 5 | "Leave this workspace…" was styled like a neutral action, and a sole owner was offered a button the server would refuse | Minor | Destructive styling; sole owners see why they can't leave |
| 6 | On phones the formatting row was cut off mid-icon with no hint of more tools | Minor | Fading right edge plus end padding on narrow screens (the row is 701 px of tools in a 412 px viewport, measured) |
| 7 | Long titles were truncated in the document tray with no way to read them | Minor | Full title on hover and focus |
| 8 | "Take ana's phone offline" in the sign-in explainer (lower-cased name) | Minor | Explicit labels |

### Accessibility checks

- axe (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`): **no serious or critical violations** on sign-in, onboarding, empty workspace, document, document with history, and members (e2e/accessibility.spec.js).
- Contrast: all measured text pairs pass AA; body text is 16.3 : 1 (light) and 14.3 : 1 (dark). See design.md §7.
- Keyboard: dialogs use native `<dialog>` (focus trap, Escape), menus support arrow keys, Home/End and Escape, and every icon-only control has an accessible name.
- Target sizes: toolbar buttons are 40 px, quiet buttons 36 px. That meets WCAG 2.2 AA (24 px); the AAA 44 px level is not met for toolbar buttons.
- Phone: no horizontal page scrolling on any tested screen (asserted in e2e/mobile.spec.js).

## Review 2: the landing page (2026-10-14)

**Method:** Playwright screenshots of every chapter at 1440×900 and on a Pixel 7, in light and dark schemes, on three renderers: WebGPU (Chromium with an NVIDIA adapter), the WebGL 2 fallback (headless Chromium) and the SVG poster (3D APIs removed). Close-ups were taken at 2× to judge the halftone and moiré. Reviewed against [landing-page-design.md](landing-page-design.md) with the `design:design-critique` framework, plus axe in the e2e suite.

### What works

- **The idea reads without the text.** In register, four tinted plies print as one page with crisp registration targets. Out of register, your copy's rows and targets visibly double, and moiré appears where its screen crosses the others.
- **The demo and the stage agree.** Typing offline in the live Yjs demo lifts the laptop's sheet and wets exactly the rows the server lacks; reconnecting brings every copy back into register (176 identical characters in all three replicas in the test run).
- **Dark mode turns the pad into a lamp:** the glass glows and its light spills onto the desk.

### Findings and changes

| # | Finding | Severity | Change |
|---|---|---|---|
| 1 | With a thick dark frame, the light table read as a tablet screen | Moderate | Thin aluminium bezel, visible slab thickness, and the pad's light spilling onto the desk |
| 2 | The pad's light ended in a hard rectangle at the canvas edge | Moderate | The canvas fades into the desk at every edge (CSS mask) |
| 3 | In register, four multiplied inks made the text rows heavy black bars, and the tint screens muddied the sheets | Moderate | Smaller dots (radius 0.38 of a cell), lighter tint screens, a softer ink for the server's film |
| 4 | History's version proofs floated above the pad and vanished against the dark desk | Moderate | Earlier versions slide out beside the current copy as smaller proofs on the glass |
| 5 | The first droplet spray was a dense smear | Minor | Smaller, translucent droplets that spread wider, arc between sheets and split into two plumes for the two receiving copies |
| 6 | "How a keystroke becomes stored" put each word of a step on its own line | Critical | Each step's text is one block beside its number |
| 7 | On phones the stage band was two-fifths of the screen with a three-line caption | Moderate | Tighter framing on the sheets, a shorter band, and the caption kept for screen readers (the chapter text below repeats it) |
| 8 | The SVG fallback's table was oversized, with a heavy frame, and its note overlapped the caption | Minor | Pad proportions and bezel match the 3D one; the note has its own row |
| 9 | With a Spline scene, the devices section still called it "screenshots" | Minor | The sentence appears only when screenshots are shown |

### Accessibility checks

- axe (WCAG 2.2 AA tags) on the landing page: **no serious or critical violations** (e2e/landing.spec.js).
- No horizontal overflow at 320, 360 and 412 px wide (e2e/landing-mobile.spec.js).
- Reduced motion: no headline animation, no opening sequence, state changes drawn in at most a few frames (asserted).
- Every stage interaction has an HTML equivalent; the canvas is hidden from assistive technology, and its figure caption describes what it shows.

## Review 3: the shared parts (2026-12-27)

**Method:** three separate reviews of the built interface at 1440, 820, 390 and 320 px, light and dark: a design critique (27/40), a technical audit in the browser (14/20 before the fixes below), and an audit for generic or machine-made habits. Then every menu, dialog, message and sheet was interrupted part-way with each frame recorded, long real-world names were entered through the app, and layout shift was measured on emulated slow 4G.

### Findings and changes

| # | Finding | Severity | Change |
|---|---|---|---|
| 1 | Offline, the banner said "1 edit is waiting" while the panel said "20 edits" | Critical | The note counts documents, a number it always has; edits are counted in one place |
| 2 | Offline with nothing unsent, the mark looked the same as "Stored on server" | Serious | Both squares are dashed |
| 3 | Search opened without the cursor in its box | Serious | Dialogs focus the field meant for typing |
| 4 | Closing a dialog opened from a menu lost keyboard focus | Serious | The menu gives focus back to its button first |
| 5 | On phones, the landing header ran off the screen, History had no name, and titles shrank to "T…" | Serious | Header refitted; every control named; the status sits under the title |
| 6 | Failure messages covered the page in red and left after five seconds | Serious | A plain sheet with a red icon that stays until dismissed |
| 7 | "Copy link" said nothing when the browser refused | Moderate | It says so, and what to do instead |
| 8 | A long name without spaces pushed whole pages sideways | Moderate | Text wraps; the workspace menu stays on screen |
| 9 | Going offline, and the formatting bar arriving, pushed the document down | Moderate | The note is inside the header; the bar's room is kept |
| 10 | "This device" and "Server" were two ordinary cards | Moderate | One pile of sheets that shows the state |
| 11 | Low contrast: search placeholder 3.2:1, initials 4.3:1 | Moderate | Both use darker ink |
| 12 | A dozen text sizes, nine corner sizes, soft shadows under everything | Minor | One scale, three corners, two depths |

### Motion review (the same day)

Verdict: blocked, then fixed.

| Finding | Change |
|---|---|
| The mark and the pile moved on every keystroke while online (about 340 frames for 41 characters) | A copy slips only when cut off, or when an edit has waited a second; an end-to-end test asserts that typing moves nothing |
| Dialogs opened from the keyboard still faded in, except search | Everything opened from the keyboard appears at once |
| Buttons gave way too little to notice when pressed | Scale 0.97 instead of 0.98 |

### Left for later stages

- The documents list and members page jump while loading (layout shift 0.22 and 0.09 on a phone), and text reflows when the fonts arrive.
- Search snippets start mid-word and don't mark the match.
- Not tested: Firefox, Safari, physical phones.

## Review 4: the landing page rebuilt (2026-12-27)

**Method:** three separate reviews of a frozen build (a design critique, 23/32; a technical audit; an audit for generic habits and for untrue copy), then the story raced through in both directions, the drag interrupted, and frame times on an emulated phone with the processor slowed four times.

| # | Finding | Severity | Change |
|---|---|---|---|
| 1 | The table printed grey bars nobody could read | Critical | Real text from the live copies; the see-through sheets became paper |
| 2 | Words typed by two people at once came out backwards (`story.js`) | Critical | The typing position is kept relative to the text; a test with real delays covers it |
| 3 | Untrue copy: the server stores before it shares; every version is kept; unsent words are marked | Serious | Checked against the code and rewritten |
| 4 | The opening showed ordinary typing, not the idea | Serious | It opens with your copy out of line, then merges it |
| 5 | Ana's half of the merge was hidden under your copy | Serious | Her line goes at the top of the page, which your copy never covers |
| 6 | The ink vanished behind the other sheets | Moderate | It gathers on the Server tab, which holds its colour until the words are stored |
| 7 | Half a second's freeze on a slowed phone when ink first travelled | Moderate | Its shaders are prepared in the first frame |
| 8 | Four two-beat slogans in a row; four equal columns; a shifting left edge | Moderate | One slogan, plain headings, a ruled list, one edge |
| 9 | On phones the laptop picture was unreadable | Moderate | The phone's comes first at full width; the laptop's is cropped to its page |
| 10 | In the dark theme the table was a white glare fading into smoke | Moderate | Dimmer glass and paper, and a short fade |

## Review 5: motion on the light table, and the devices (2026-12-28)

### Motion review of the light table

**Method:** the code, and film of every movement, frame by frame. Verdict: blocked, then fixed.

| Finding | Change |
|---|---|
| The travelling ink was drawn behind the paper it was meant to reach | It runs over the pages, and sinks in where it lands |
| The camera lagged behind a lifted copy, which was cut off for about 0.3 s | Both share one timing |
| The still drawing shrank by itself on load, then ghosted as the 3D table faded in | Both are seen through the same camera, and placed before the first paint |
| A dragged copy drifted from the pointer, jumped when taken, and ignored how fast it was let go; the right button could take it | It is held at the point that was taken and springs on at the hand's speed; main button only |
| Versions left as slowly as they came | 0.35 s |

### The devices

**Method:** two separate reviews of a frozen build (a design critique and technical audit, 18/28 and 14/20; an audit for generic habits and untrue copy), then slow connections, bad conditions, interruptions, and frame times on a phone slowed four times.

| # | Finding | Severity | Change |
|---|---|---|---|
| 1 | The page said nothing was waiting when the server had the line but had not confirmed it | Critical | Three honest states, each with a test |
| 2 | The button was below the fold when the section was opened from the menu | Serious | It stands over the phone; tests at three window sizes |
| 3 | What travelled was an anonymous dash, and the new line on the laptop was easy to miss | Serious | The words themselves travel; a flag marks the line |
| 4 | Nothing said that it had worked, and it played only once | Serious | The status reports each step; *Start again* |
| 5 | The button moved 100 px sideways when pressed | Serious | It comes before the words and keeps its width |
| 6 | Half a second's block when the 3D scene started on a slowed phone | Moderate | Pictures decoded off the page's thread; work split up |
| 7 | Ana had three colours | Moderate | Rose throughout, with new pictures of the app |
| 8 | Quick theme changes could leave the wrong pictures; one during loading was missed | Moderate | The last theme asked for wins; tested |
| 9 | Loose claims about invitations, search and installing | Moderate | Checked against the code and rewritten |
| 10 | Faint marks, a broken trackpad outline, a server without shape | Minor | Darker marks, a line at least a pixel wide, more shade |

### Motion review of the devices

**Method:** the code, and film of every movement. Verdict: blocked, then fixed.

| Finding | Change |
|---|---|
| After the phone was pulled into line, its words left from where it had been | They leave from the phone, wherever it is |
| The strip sank half into the laptop's screen as it arrived | It turns with the page and lies on it |
| The laptop's flag flashed dark as it came and went | It is drawn after the screens |
| Without 3D, the phone's screen dipped to dark between two pictures | The lower picture stays until it is covered |
| The view went on leaning under a hand that had just taken the phone | It holds still while the phone is held |

Kept: pressing the button with the keyboard still plays the scene, because the movement is the explanation.

Not changed: sliding the phone has no hint on touch screens, because the button does the same; the scene's own paints are not design tokens, because nothing else uses them.

Not tested: Firefox, Safari, physical phones, real screen readers.

## Review 6: signing in, the app, and the whole product (2026-12-28 and 29)

**Method:** each screen was filmed or photographed before and after, at 360, 390, 820, 1366 and 1440 px, light and dark, on a slowed phone and with the worst realistic data; then the whole product was gone through again as one. The critiques were done by the people who built the parts, not by separate reviewers, and no scores were kept.

### Signing in, registering, invitations

The owner did not like the earlier page, so its composition is new: the form is a sheet with two tabs on a lit table, over two copies of a page.

| # | Finding | Severity | Change |
|---|---|---|---|
| 1 | A late answer about an old session could undo a new sign-in; an offline sign-out was not finished when the connection came back | Critical | Both repaired and tested |
| 2 | An invitation said "doesn't work" when only the connection had failed; a lost answer to joining led to "already used" | Serious | Each case says what is known, and trying again is safe |
| 3 | `next` accepted an address on another site | Serious | Only addresses on this site |
| 4 | A server that never answered left the form waiting | Serious | After 10 s the page says so and offers *Try again*; a late yes still opens the app |
| 5 | Signing in again after a session ended turned the password red for a silent server, and blanked the page until a reload | Serious | Only a password fault is shown at the field; the page stays and loads again |

### Workspaces, documents, members, trash, search, signing out

| # | Finding | Severity | Change |
|---|---|---|---|
| 1 | With the server silent but the browser online, lists never asked again, and an app opened then kept unsent edits until a reload | Critical | Lists ask again by themselves; the first answer also confirms the session and sends the edits |
| 2 | Lists jumped while loading: layout shift up to 0.49 on a slowed phone | Serious | Their places are held: 0.0003 or less |
| 3 | Unsent edits were a small line on identical white cards | Serious | One stack of sheets; a document with unsent edits lies out of line |
| 4 | A phrase that could be read in a search result was not found when a line break stood in it | Serious | A space matches any white space |
| 5 | The previous document turned "Untitled" in the list when a new one was started | Moderate | The list in hand keeps its titles |
| 6 | One arrow key in the role list changed a role at once | Moderate | A menu: arrows move, Enter chooses |
| 7 | Three headers, three failure boxes, two ways for a button to be busy | Moderate | One of each |

### The open document, copies and history

| # | Finding | Severity | Change |
|---|---|---|---|
| 1 | Offline words inside a passage someone deleted were not kept when the document was closed, and not sent again after a failed upload | Critical | Kept on the device first, then in History, and said; three tests |
| 2 | The wet-ink mark went from a paragraph that was not stored yet | Critical | It stays until that paragraph is stored |
| 3 | With browser storage blocked, losing the connection took the document off the screen | Critical | It stays, and can be edited |
| 4 | Typing was slowed by renders that rebuilt the editor for each key | Serious | The editor is kept; key to paint is shorter in all four cases measured |
| 5 | News of a restore pushed the page down under someone writing | Serious | A note beside the page |
| 6 | The copies panel started with a label, and offline with nothing unsent looked like agreement | Serious | The answer comes first; a copy that can't be reached is dashed |
| 7 | A collaborator's name covered the line above for good | Moderate | Shown for 2 s, then a small tab |

### Motion reviews

**Method:** the owner ran both. The code, film of every movement, and the time from a key to its picture with the processor slowed four times. Verdict each time: blocked, then fixed.

| Finding | Change |
|---|---|
| Menus and dialogs moved when they were opened from the keyboard | They are there at once |
| The light under the sign-in form drew while someone typed | It moves when the page opens, the tab changes or the server answers, and draws nothing for a key |
| Without a graphics chip the light was drawn by the processor | It stands still there. Chrome gives its software drawing even when asked not to, so its name is read as well |
| Pressing Enter to sign in waited 240 ms for a movement | The app opens at once |
| A refused form moved for 0.7 s | 0.36 s |
| Wet ink dried in 0.4 s with a slow start | 0.2 s, starting at once |
| The new field of the other tab only faded in, and late | It rises 8 px with the rest |
| The bottom message slid away when dismissed from the keyboard | It is gone at once |

### The public pages again

With browser text at 200 % the landing page ran up to 187 px out of a phone's screen; everything now fits from 320 px. The sign-in heading took two lines until its font arrived; it stays on one. "No account on this device yet" was not something the page could know, and is gone.

**Left on purpose:** people stay lines on one sheet, because a sheet means a document; the notices shown when access is lost stand above the sheet; a title typed less than 1.5 s before the list is opened can show its old form for up to 2.5 s.

**Not tested:** Firefox, Safari, physical phones, real screen readers, real password managers.
