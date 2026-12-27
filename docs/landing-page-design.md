# The landing page: design and technology

The public page at `/` (people signed in on the device go straight to their workspace). It was designed for this product without external references or templates. First built 2026-10-14; rebuilt 2026-12-27, when the light table began to show real words.

## 1. What the page has to do

Visitors arrive knowing nothing. In a few seconds the page must say what SyncSpace is (a shared document editor), why it is different (every device keeps a full copy, so writing never waits for the network), and show that working. Then it must lead somewhere: create an account, or try it in the page without one.

Everything on the page describes the product as it is. The status lines quoted are the app's own (`describeSync` in `apps/web/src/sync/status.js`), the features listed exist, and the pictures are screenshots of the app with its demo data. There are no customers, logos, testimonials or performance claims.

## 2. The idea: a light table with real pages on it

Every copy of a document is a sheet of paper on a backlit table, with a tab naming who holds it. **Copies that agree lie exactly on top of each other**: one page, three tabs. A copy holding changes the others lack slides aside, and the words only it has are in its holder's colour.

| Product fact | On the table |
|---|---|
| Every device has a full copy | One sheet each for the server, Ana's phone and your laptop |
| Copies that agree are identical | They coincide; only the tabs show there are three |
| An offline device holds edits the server lacks | Its sheet slides aside; those words are violet, with the app's own mark in the margin beside them |
| The server passes an edit on at once, and stores it next (`apps/server/src/collab/room.js`) | The ink goes to the Server tab, which takes its colour, and on to Ana's page |
| "Stored on server" only after MongoDB has the change | A moment later the tab clears, and your words turn black |
| Merging keeps both people's edits | What each copy lacked travels to it; then the sheets slide back into line |
| Versions and restore | Two earlier versions come out from under the pile, each with a tab saying when it was kept |

**Nothing on the table is a drawing of the product.** The pages are three real Yjs replicas joined by a simulated network (`lib/replica-network.js`). A script types into them a character at a time (`story.js`); `pages.js` reads back what each one holds, including exactly which words the server lacks, from Yjs's own state vectors. The demo further down puts the visitor's own replicas on the same table.

The first version printed grey bars in place of text, through halftone screens that made moiré where copies disagreed. It was true to the model, and nobody could read it. Real words made the see-through sheets a tangle, so the sheets became paper and the moiré went.

Directions considered and rejected in October: glowing nodes and particles (the default picture of anything networked, and it says nothing about *agreement*), ink in water, a flight through stacks of documents, and a modelled laptop, phone and server as the main idea.

## 3. The page

| Section | Its one job | The table shows |
|---|---|---|
| Opening | What it is, and the two ways in | Your copy lies out of line, with one violet line; it reconnects and merges |
| See each other's words as you type | Live editing | You and Ana type at once |
| Lose the connection. Keep the sentence. | Offline | Your copy slides aside with a violet line; Ana's new line is only on the others |
| Your changes merge when you reconnect | Merging, and honest status | Each copy gets what it lacked, and they line up |
| Go back to an earlier version | History | Two earlier pages beside the current one |
| Now you try | Proof | The visitor's own copies |
| The same page on a laptop and a phone | The real app, and five facts | (not in view) |
| Start with one page | Create an account | (not in view) |

One short paragraph each, and plain headings (one slogan is enough). Every sentence was checked against the code: an earlier draft said the server stores words before passing them on, that every version is kept (50 automatic ones are), and that the app marks words (it marks paragraphs). The five-step account of how a keystroke is stored became one sentence; the technology credits became a link to the source.

**Layout.** From 1024 px the words are a 31 rem column beside a table that stays in view. Below that, the table is a band under the header, framed on the top of the page so its words can be read, and the story passes beneath it. The band ends before the demo: with a keyboard open there is no room for both, and the demo's own sheets slip too. While the opening's button is in view, the header's is only outlined; on phones it is not there until then.

**Colour and type** are the app's ([design.md](design.md)). The table adds only its glass, bezel and spill of light. Print is ink-black; violet and rose mean *not stored yet*, and nothing else on the table uses them except the tabs and carets.

## 4. Technology: what runs where

| Part | Where | Notes |
|---|---|---|
| **three.js** (r186, `three/webgpu`) and **React Three Fiber** | `three/` | Custom materials in TSL. Each sheet's page is drawn to a canvas whose three channels are masks (print, print the server lacks, print still arriving), so ink dries and words land without redrawing it |
| **WebGPU** | `three/LightTable.jsx`, `three/droplets.js` | Falls back to WebGL 2 by itself. The travelling ink is a compute shader of 12,288 droplets (6,144 on phones, 4,096 and 2,048 on WebGL 2) |
| **GSAP** | `three/engine.js`, `table-story.js`, `ui/motion.js` | Moves every sheet, the camera, the ink's timing and the headline. ScrollTrigger says which chapter is being read. Scrolling is never taken over |
| **Yjs** | `story.js`, `pages.js`, `lib/replica-network.js` | Loaded after the first paint |
| **three.js**, without React Three Fiber | `three/devices.js` | The laptop, server and phone (§6): 4 KiB on top of the three.js the table has already loaded |

A still drawing in HTML (`StagePoster.jsx`) shows the same pages from the first paint, seen through the same camera (`camera.js`), so the 3D table replaces it without anything moving. It stays when WebGPU and WebGL 2 are both missing, the renderer fails, or data saver is on. It tells the whole story too, with real text.

**Cost control.** The 3D code (`assets/3d/`) and the story are separate downloads, requested after the page has painted. Frames are drawn only while something moves and the table is on screen. A keystroke redraws one page, not three, while your copy hides the others. The droplets are run once, unseen, in the first frame, because preparing their shaders took half a second on a slowed phone when it was left until they were needed.

**Measured** on 2026-12-27 with [`scripts/measure-landing.js`](../scripts/measure-landing.js): cold loads of the production build over loopback, Chromium 156 with WebGPU, medians of three runs ([raw JSON](measurements/2026-12-27-landing.json)).

| | First contentful paint | First 3D frame | Transferred |
|---|---|---|---|
| Desktop, unthrottled | 180 ms | 990 ms | 629 KiB |
| Desktop, slow 4G + 4× CPU slowdown | 1.96 s | 6.35 s | 629 KiB |
| Pixel 7 emulation, slow 4G + 4× CPU slowdown | 1.95 s | 6.35 s | 629 KiB |

The 3D code is 274 KiB of the total. Until its first frame, the still drawing shows the same page. The previous version of this page, timed the same way within the same few minutes, took 1.99 s and 6.64 s on the slowed desktop and 2.11 s and 6.81 s on the slowed phone. Single runs differ by more than a second, so this is no real difference in speed.

## 5. Accessibility

- One `h1`, an `h2` per section, landmarks, and the app's skip link.
- The table is a `figure` with a caption that says what it shows; the canvas is hidden from assistive technology, and every fact on it is in the text beside it. In the narrow band the caption is for screen readers only, because the words below say the same.
- Dragging your copy, or the phone, has a button that does the same (*Lift my copy*, *Take the phone offline*). Touch always scrolls the page.
- The devices are one picture with a text alternative; what changes is also said beside the button, in a live region.
- Reduced motion, followed live: each chapter appears in its finished state, there are no droplets, and the headline stands still.
- Nothing moves by itself for more than about five seconds, and only when a chapter comes into view.

## 6. The devices

The section "The same page on a laptop and a phone" shows real pictures of the app on a laptop and a phone, with the server between them. They stand on a printed line, each behind its registration mark. The phone starts out of line: Ana added a line on it while it was offline, and the laptop does not have it.

**What it shows.** *Reconnect the phone* sends the line itself, on a strip of paper in Ana's ink: over the server, whose tab takes the colour, then to the place on the laptop's page where it belongs. Only when the server has stored it does the phone say so and slide back onto its mark. A paper flag marks the line on each screen that has it. The words beside the button say how far the line has come, and stay true if the phone is cut off on the way: before the server has it, the line is only on the phone; after that but before the server confirms it, the page says exactly that. *Start again* goes back to the beginning.

The pictures are of the running app, with demo data, in the five states the scene needs. Rose is Ana's colour here as on the light table: tabs, strip, flags and the unsent mark.

**Two ways to do it.** The button, and sliding the phone itself: it follows the hand one to one along its own way, gives more and more slowly past either end, and springs on at the speed it was let go. Half way, or a quick flick, is enough. Touch still scrolls the page up and down.

**Where the button is.** On a computer it stands in the empty space over the phone, and the scene's height leaves room for the heading, so everything is on screen when *The app* in the menu is pressed. Elsewhere it comes before the scene. It keeps its place and width when its words change.

**How it is drawn.** `device-scene.js` holds every size, place and state as plain numbers. Two drawings read them: `DeviceDrawing.jsx`, flat HTML faces put in place by `matrix3d`, there from the first paint; and `three/devices.js`, which fades in over it at exactly the same place once the section is near. A test checks that both see through the same camera. The 3D pictures are decoded off the page's own thread and the scene is prepared in small steps: on a phone slowed four times, its longest block fell from about 400–580 ms to 60–150 ms. Without WebGPU or WebGL 2, with data saver on, or if the 3D code fails to load, the HTML drawing stays and does everything the 3D one does. `device-motion.js` moves the numbers with GSAP; `device-view.js` draws at most once a frame, only after a change and only in view.

**Why not Spline.** An earlier version of this page was ready to show a Spline scene. The owner chose three.js on 2026-12-27: serving a Spline scene from this site needs its Pro plan ($30 a month, or $25 paid yearly, when checked that day), the alternative loads it from Spline's own servers, and its runtime brings a second 3D engine of at least 278 KiB (gzip). The integration, its build setting and its exception in the security policy were removed.

## 7. Known limitations

- **Client-rendered.** The words appear once the main script has run, not with the HTML.
- **Tested in Chromium only** (WebGPU, WebGL 2, and with 3D turned off); not in Firefox or Safari, and not on a physical phone.
- **Console warning.** React Three Fiber 9.8.1 creates a `THREE.Clock`, which three r186 reports as deprecated.
