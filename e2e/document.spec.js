// The open document: the bar, the toolbar, wet ink, collaborators' carets, and what happens to the
// words when the document, the access or the connection goes away.
import { expect, test } from '@playwright/test';
import { createWorkspace, editor, expectStatus, inviteLink, newDocument, person, register, typeAtEnd } from './helpers.js';

const toolbar = (page) => page.getByRole('toolbar', { name: 'Formatting' });
const tool = (page, name) => toolbar(page).getByRole('button', { name, exact: true });
const wet = (page) => page.locator('.ss-prose > .ss-wet');

async function startDocument(page, name, title = 'Notes') {
  await register(page, person(name));
  await createWorkspace(page, `${name} group`);
  await newDocument(page);
  await page.keyboard.type(title);
  await page.keyboard.press('Enter');
  await expectStatus(page, 'Stored on server');
}

/** A second person with the same document open, by a real invitation. */
async function withColleague(browser, page, name, role = 'editor') {
  const url = page.url();
  const workspace = url.replace(/\/d\/.*$/, '');
  const colleague = person(name);
  const other = await (await browser.newContext()).newPage();
  await register(other, colleague);
  const link = await inviteLink(page, workspace, colleague.email, role);
  await other.goto(link);
  await other.getByRole('button', { name: `Join as ${role}` }).click();
  await other.waitForURL(workspace);
  await page.goto(url);
  await other.goto(url);
  await expect(editor(other)).toBeVisible();
  return { other, colleague, workspace };
}

test('words are never taken off the screen when nothing can be kept on this device', async ({ page, context }) => {
  // A browser that refuses storage, as some private windows do.
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('denied', 'SecurityError');
    };
  });
  await startDocument(page, 'Unkept');
  await page.keyboard.type('Written while connected.');
  await expectStatus(page, 'Stored on server');
  await context.setOffline(true);
  await expect(page.getByRole('status').filter({ hasText: 'You’re offline.' })).toBeVisible();
  await expect(editor(page)).toContainText('Written while connected.');
  await typeAtEnd(page, ' And while cut off.');
  await expect(editor(page)).toContainText('And while cut off.');
  await expectStatus(page, 'Not saved anywhere yet');
  await context.setOffline(false);
  await expectStatus(page, 'Stored on server');
  await expect(editor(page)).toContainText('Written while connected. And while cut off.');
});

test('wet ink stays on every unsent paragraph, dries when stored, and comes back when written in', async ({ page, context }) => {
  await startDocument(page, 'Ink');
  await context.setOffline(true);
  for (const line of ['First', 'Second', 'Third']) {
    await page.keyboard.type(line);
    await page.keyboard.press('Enter');
  }
  await page.keyboard.type('Fourth');
  await expect(wet(page)).toHaveCount(4);

  // Every strength the marks are drawn at from here on, and whether writing brings one back whole.
  await page.evaluate(() => {
    window.strengths = [];
    const watch = () => {
      const drying = document.querySelector('.ss-drying');
      if (drying) window.strengths.push(Number(getComputedStyle(drying, '::after').opacity));
      requestAnimationFrame(watch);
    };
    watch();
  });
  await context.setOffline(false);
  await expect(wet(page)).toHaveCount(0);
  const strengths = await page.evaluate(() => window.strengths);
  expect(strengths.length).toBeGreaterThan(4);
  expect(strengths).toEqual([...strengths].sort((a, b) => b - a));

  // Written in while it dries: at once as strong as ever.
  await page.evaluate(() => {
    window.again = null;
    const watch = () => {
      if (document.querySelector('.ss-drying')) {
        document.execCommand('insertText', false, '!');
        // The editor reads the change before the next frame is drawn.
        requestAnimationFrame(() => {
          const block = document.querySelector('.ss-prose > .ss-wet');
          window.again = { drying: block.classList.contains('ss-drying'), opacity: getComputedStyle(block, '::after').opacity };
        });
      } else requestAnimationFrame(watch);
    };
    watch();
  });
  await page.keyboard.type('.');
  await page.waitForFunction(() => window.again);
  expect(await page.evaluate(() => window.again)).toEqual({ drying: false, opacity: '1' });
  await expect(wet(page)).toHaveCount(0);
});

test('a new document says where to start, until there is something in it', async ({ page }) => {
  await register(page, person('Blank'));
  await createWorkspace(page, 'Blank');
  await newDocument(page);
  const hint = () => editor(page).locator('> p').first().evaluate((element) => getComputedStyle(element, '::before').content);
  await expect.poll(hint).toContain('Start writing');
  await page.keyboard.type('Named');
  await page.keyboard.press('Enter');
  expect(await hint()).toContain('Start writing');
  await page.keyboard.type('x');
  expect(await hint()).toBe('none');
});

test('with reduced motion the ink dries without fading', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await startDocument(page, 'Plain');
  await page.evaluate(() => {
    window.drying = 0;
    new MutationObserver(() => (window.drying += document.querySelectorAll('.ss-drying').length)).observe(document.body, { subtree: true, attributes: true });
  });
  await page.keyboard.type('Dry');
  await expect(wet(page)).toHaveCount(1);
  await expect(wet(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.drying)).toBe(0);
});

test('a tool that can’t be used here says why, and the toolbar follows the cursor', async ({ page }) => {
  await startDocument(page, 'Tools', 'Plain title');
  await page.locator('.ss-title').click();
  await expect(tool(page, 'Bold')).toBeDisabled();
  await expect(toolbar(page).getByLabel('Text style')).toHaveValue('title');
  await tool(page, 'Bold').click({ force: true });
  await expect(page.getByText('The title is plain text.').last()).toBeVisible();
  await expect(page.locator('.ss-title strong')).toHaveCount(0);

  await typeAtEnd(page, 'Outer');
  await tool(page, 'Bulleted list').click();
  await expect(tool(page, 'Bulleted list')).toHaveAttribute('aria-pressed', 'true');
  await expect(toolbar(page).getByLabel('Text style')).toBeDisabled();
  await tool(page, 'Bulleted list').click();
  await tool(page, 'Code block').click();
  await expect(tool(page, 'Italic')).toBeDisabled();
  await tool(page, 'Code block').click();
  await expect(tool(page, 'Italic')).toBeEnabled();
  await tool(page, 'Undo').click();
  await expect(tool(page, 'Redo')).toBeEnabled();
});

test('the toolbar works from the keyboard as one stop', async ({ page }) => {
  await startDocument(page, 'Keys');
  await page.keyboard.type('Word');
  await page.keyboard.press('Alt+F10');
  await expect(tool(page, 'Undo')).toBeFocused();
  for (let i = 0; i < 3; i += 1) await page.keyboard.press('ArrowRight');
  await expect(tool(page, 'Bold')).toBeFocused();
  await page.keyboard.press('End');
  await expect(tool(page, 'Divider')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(tool(page, 'Undo')).toBeFocused();
  expect(await toolbar(page).locator('[tabindex="0"]').count()).toBe(1);
  await page.keyboard.press('Escape');
  await expect(editor(page)).toBeFocused();

  // A link made from the keyboard leaves the cursor in the text, ready to go on.
  await page.keyboard.press('Control+A');
  await typeAtEnd(page, ' ');
  await page.keyboard.press('Alt+F10');
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  const address = page.getByLabel('Web address or email');
  await expect(address).toBeFocused();
  await page.keyboard.type('the map');
  await page.keyboard.press('Enter');
  await expect(page.getByText(/That isn’t a web address/)).toBeVisible();
  await address.fill('map.example/river');
  await page.keyboard.press('Enter');
  await expect(editor(page).getByRole('link', { name: 'map.example/river' })).toHaveAttribute('href', 'https://map.example/river');
  await expect(editor(page)).toBeFocused();
});

test('a collaborator’s caret is named for a moment, then keeps out of the way', async ({ page, browser }) => {
  await startDocument(page, 'Host');
  await page.keyboard.type('A line above.');
  await page.keyboard.press('Enter');
  await page.keyboard.type('A line below.');
  await expectStatus(page, 'Stored on server');
  const { other, colleague } = await withColleague(browser, page, 'Guest');
  await typeAtEnd(other, ' Theirs.');
  const label = page.locator('.ss-caret__label');
  await expect(label).toHaveText(colleague.name);
  await expect(label).toBeVisible();
  await expect(label).toBeHidden();
  await expect(page.locator('.ss-caret')).toHaveCount(1);
  // Pointing at the tab says whose it is.
  const caret = await page.locator('.ss-caret').boundingBox();
  await page.mouse.move(caret.x, caret.y - 1);
  await expect(label).toBeVisible();
  await page.mouse.move(5, 5);
  await expect(label).toBeHidden();

  // Where the name would cover the line being written, it goes below its own; it never leaves the sheet.
  await page.setViewportSize({ width: 390, height: 780 });
  await typeAtEnd(other, ' More words, so that this paragraph takes several lines on a narrow window and ends somewhere.');
  await expect(editor(page)).toContainText('ends somewhere.');
  await expect(label).toBeHidden();
  const theirs = await page.locator('.ss-caret').boundingBox();
  await page.mouse.click(theirs.x + 1, theirs.y - 12);
  await other.waitForTimeout(5200); // long enough away to be named again
  await other.keyboard.type('!');
  await expect(label).toBeVisible();
  const box = await label.boundingBox();
  const sheet = await editor(page).boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(sheet.x - 3);
  expect(box.x + box.width).toBeLessThanOrEqual(sheet.x + sheet.width + 1);
  const mine = await page.evaluate(() => {
    const { top, bottom } = getSelection().getRangeAt(0).getBoundingClientRect();
    return { top, bottom };
  });
  expect(box.y >= mine.bottom || box.y + box.height <= mine.top, 'the name is clear of the line being written').toBe(true);
  await other.context().close();
});

test('a viewer’s sheet doesn’t move while it opens; a role taken away while writing leaves the words', async ({ page, browser }) => {
  await startDocument(page, 'Head');
  await page.keyboard.type('Shared words.');
  await expectStatus(page, 'Stored on server');
  const { other, colleague, workspace } = await withColleague(browser, page, 'Member');
  await typeAtEnd(other, ' Mine too.');
  await expectStatus(other, 'Stored on server');
  const top = () => editor(other).evaluate((element) => element.getBoundingClientRect().top);
  const before = await top();
  const url = page.url();
  await page.goto(`${workspace}/members`);
  await page.getByRole('button', { name: `Role of ${colleague.name}: Editor` }).click();
  await page.getByRole('menuitemradio', { name: /^Viewer/ }).click();
  await expect(other.getByText('You’re a viewer in this workspace')).toBeVisible();
  await expect(editor(other)).toHaveAttribute('contenteditable', 'false');
  expect(await top()).toBe(before);

  await other.addInitScript(() => {
    window.shift = 0;
    new PerformanceObserver((list) => list.getEntries().forEach((entry) => (window.shift += entry.value))).observe({ type: 'layout-shift', buffered: true });
  });
  await other.goto(url);
  await expect(editor(other)).toContainText('Mine too.');
  await expect(other.getByText('You’re a viewer in this workspace')).toBeVisible();
  expect(await top()).toBe(before);
  await other.context().close();
});

test('moved to the trash while someone has unsent words: they are told, and nothing is lost', async ({ page, browser }) => {
  await startDocument(page, 'Keeper');
  await page.keyboard.type('Common ground.');
  await expectStatus(page, 'Stored on server');
  const { other } = await withColleague(browser, page, 'Late');
  await expectStatus(other, 'Stored on server');
  await other.context().setOffline(true);
  await typeAtEnd(other, ' Unsent.');
  await expectStatus(other, 'Saved on this device only');

  await page.getByRole('button', { name: 'Document actions' }).click();
  await page.getByRole('menuitem', { name: 'Move to trash…' }).click();
  await page.getByRole('button', { name: 'Move to trash', exact: true }).click();
  await expect(page.getByText('Moved to the trash.').last()).toBeVisible();

  await other.context().setOffline(false);
  await expect(other.getByRole('heading', { name: 'This document is in the trash' })).toBeVisible();
  await expect(other.getByText('This device still has 8 edits the server never received.')).toBeVisible();
  await other.getByRole('button', { name: 'Restore from trash' }).click();
  await expect(editor(other)).toContainText('Common ground. Unsent.');
  await expectStatus(other, 'Stored on server');
  await other.context().close();
});

test('the bar holds any title, and names the document as it is now', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await startDocument(page, 'Titles', 'خطة العمل');
  const bar = page.locator('[data-doc-bar-title]');
  await expect(bar).toHaveText('خطة العمل');
  const right = (selector) =>
    page.locator(selector).evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const text = range.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      return box.right - text.right < 2 && text.left - box.left > 20;
    });
  expect(await right('.ss-title'), 'a right-to-left title starts on the right').toBe(true);
  await page.reload();
  await expect(bar).toHaveText('خطة العمل');

  for (const title of ['Unbreakablenamewithoutanyspaceswhatsoever'.repeat(5), 'A', '']) {
    await page.locator('.ss-title').click();
    await page.keyboard.press('Home');
    await page.keyboard.press('Shift+End');
    await page.keyboard.press('Control+Shift+ArrowUp');
    await page.locator('.ss-title').selectText();
    if (title) await page.keyboard.insertText(title);
    else await page.keyboard.press('Backspace');
    await expect(bar).toHaveText(title || 'Untitled');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
  // Status, history and more are all still there to press.
  for (const name of [/^Sync status/, 'History', 'Document actions']) {
    const box = await page.getByRole('button', { name }).boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
  }
});

test('going from one document to another leaves nothing of the first behind', async ({ page }) => {
  await startDocument(page, 'Switch', 'First document');
  // The list's own record of a title follows the document by a moment.
  const id = page.url().split('/').pop();
  await expect.poll(async () => (await (await page.request.get(`/api/documents/${id}`)).json()).document.title).toBe('First document');
  await page.getByRole('button', { name: 'New document' }).click();
  await expect(page.locator('[data-doc-bar-title]')).toHaveText('Untitled');
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type('Second document');
  await expectStatus(page, 'Stored on server');
  // The second's history is open when the first is chosen.
  await page.getByRole('button', { name: 'History' }).click();
  const tray = page.getByRole('navigation', { name: 'Documents in this workspace' });
  await tray.getByRole('link', { name: 'First document' }).click();
  await expect(page.locator('[data-doc-bar-title]')).toHaveText('First document');
  await expect(page.locator('.ss-title')).toHaveText('First document');
  await expect(page.getByRole('button', { name: 'History' })).toHaveAttribute('aria-pressed', 'false');
  await expect(tray.getByRole('link', { name: 'Second document' })).toBeVisible();
});

test('what went wrong in a dialog is said above its shade; the history is as tall as its list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await startDocument(page, 'Shade');
  await page.getByRole('button', { name: 'History' }).click();
  const dialog = page.getByRole('dialog', { name: 'History' });
  await expect(dialog.getByRole('button', { name: 'Save version' })).toBeVisible();
  expect((await dialog.boundingBox()).height).toBeLessThan(420);
  await page.route('**/versions', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()));
  await dialog.getByRole('button', { name: 'Save version' }).click();
  const message = page.locator('[popover] p');
  await expect(message).toContainText('The version wasn’t saved');
  // Shown after the dialog, a popover is in the layer above it.
  await expect(page.locator('[popover]:popover-open')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Dismiss message' }).click();
  await expect(page.locator('[popover]')).toBeHidden();
});

test('the cursor is never written under the bars at the top', async ({ page }) => {
  await startDocument(page, 'Scroll');
  for (let i = 0; i < 45; i += 1) {
    await page.keyboard.insertText(`Line ${i}`);
    await page.keyboard.press('Enter');
  }
  for (let i = 0; i < 30; i += 1) await page.keyboard.press('ArrowUp');
  const gap = await page.evaluate(() => {
    const caret = getSelection().getRangeAt(0).getBoundingClientRect();
    return caret.top - document.querySelector('[data-doc-bar]').getBoundingClientRect().bottom;
  });
  expect(gap).toBeGreaterThan(0);
});

/** Removes the paragraph that holds `text`, whoever is still writing in it. */
async function deleteParagraph(page, text) {
  await editor(page).locator('p', { hasText: text }).click({ clickCount: 3 });
  await page.keyboard.press('Backspace'); // its words
  await page.keyboard.press('Backspace'); // and the paragraph itself
  await expect(editor(page)).not.toContainText(text);
  await expectStatus(page, 'Stored on server');
}
const sheetTop = (page) => page.locator('main article').evaluate((element) => element.getBoundingClientRect().top + window.scrollY);

test('news of a restore stands beside the page: nothing moves under someone who is writing', async ({ page, browser }) => {
  await startDocument(page, 'Restorer');
  await page.keyboard.type('First draft.');
  await expectStatus(page, 'Stored on server');
  await page.getByRole('button', { name: 'History' }).click();
  await page.getByLabel(/^Name this version/).fill('Sent to tutor');
  await page.getByRole('button', { name: 'Save version' }).click();
  await typeAtEnd(page, ' Second thoughts.');
  const { other } = await withColleague(browser, page, 'Writer');
  await expectStatus(other, 'Stored on server');
  await typeAtEnd(other, ' Mine.');
  await expectStatus(other, 'Stored on server');
  const before = await sheetTop(other);

  await page.getByRole('button', { name: 'History' }).click();
  await page.getByRole('button', { name: /Sent to tutor/ }).click();
  await page.getByRole('button', { name: 'Restore this version' }).click();
  await page.getByRole('button', { name: 'Restore version', exact: true }).click();
  const note = other.getByRole('group', { name: 'Restorer restored an earlier version' });
  await expect(note).toBeVisible();
  expect(await sheetTop(other)).toBe(before);
  // Here it lies over the copies panel, not over the sheet.
  const sheet = await other.locator('main article').boundingBox();
  expect((await note.boundingBox()).x).toBeGreaterThan(sheet.x + sheet.width);
  await other.keyboard.type('Still writing');
  await expect(editor(other)).toContainText('Still writing');

  // Whoever restored it was told by the button's own message, and gets no second one.
  await expect(page.getByRole('region', { name: /^Earlier version from/ })).toHaveCount(0);
  await expect(page.getByRole('group', { name: /restored an earlier version/ })).toHaveCount(0);

  await note.getByRole('button', { name: 'Open history' }).click();
  await expect(note).toHaveCount(0);
  await expect(other.getByRole('button', { name: 'History', exact: true })).toBeFocused();
  await expect(other.getByRole('region', { name: 'History' })).toContainText('Before restoring “Sent to tutor”');
  await other.context().close();
});

test('offline words inside a passage someone deleted are kept, and sent later if they can’t be sent now', async ({ page, browser }) => {
  await startDocument(page, 'Cutter');
  await page.keyboard.type('Common ground.');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Doomed passage.');
  await expectStatus(page, 'Stored on server');
  const { other } = await withColleague(browser, page, 'Late');
  await expectStatus(other, 'Stored on server');
  await other.context().setOffline(true);
  await typeAtEnd(other, ' Offline words.');
  await expectStatus(other, 'Saved on this device only');
  const before = await sheetTop(other);
  await deleteParagraph(page, 'Doomed');

  let refuse = true;
  await other.route('**/versions/recovered', (route) => (refuse ? route.abort() : route.continue()));
  await other.context().setOffline(false);
  const note = other.getByRole('group', { name: 'Some of the text you wrote offline is gone' });
  await expect(note).toContainText('kept on this device');
  expect(await sheetTop(other)).toBe(before);
  await note.getByRole('button', { name: 'Open history' }).click();
  const history = other.getByRole('region', { name: 'History' });
  await expect(history).not.toContainText('Offline copy');

  refuse = false;
  await other.context().setOffline(true);
  await expectStatus(other, 'Offline');
  await other.context().setOffline(false);
  await expect(history.getByRole('button', { name: /^Offline copy from Late/ })).toHaveCount(1);
  await other.context().close();
});

test('offline words lost while the document is closed are kept in its history, and that is said', async ({ page, browser }) => {
  await startDocument(page, 'Cutter');
  await page.keyboard.type('Common ground.');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Doomed passage.');
  await expectStatus(page, 'Stored on server');
  const { other } = await withColleague(browser, page, 'Late');
  await expectStatus(other, 'Stored on server');
  await other.context().setOffline(true);
  await typeAtEnd(other, ' Offline words.');
  await expectStatus(other, 'Saved on this device only');
  await other.getByRole('link', { name: 'Members' }).click();
  await deleteParagraph(page, 'Doomed');
  await other.context().setOffline(false);
  await expect(other.getByText(/^Some of the text you wrote offline in “.+” is gone: the passage it was in had been deleted\. Your copy from before is in its History\.$/).last()).toBeVisible();
  await page.getByRole('button', { name: 'History' }).click();
  await expect(page.getByRole('button', { name: /^Offline copy from Late/ })).toHaveCount(1);
  await other.context().close();
});

test('the list of documents beside the page stays where it is while the workspace loads', async ({ page }) => {
  await startDocument(page, 'Tray');
  const list = page.getByRole('navigation', { name: 'Documents in this workspace' }).getByRole('list');
  const top = (await list.boundingBox()).y;
  let answer;
  const held = new Promise((resolve) => (answer = resolve));
  await page.route(/\/api\/workspaces(\/[a-f0-9]{24})?$/, async (route) => (await held, route.continue()));
  await page.reload();
  await expect(list).toBeAttached();
  await expect(page.getByRole('button', { name: 'New document' })).toHaveCount(0);
  expect((await list.boundingBox()).y).toBe(top);
  answer();
  await expect(page.getByRole('button', { name: 'New document' })).toBeVisible();
  expect((await list.boundingBox()).y).toBe(top);
});

test('buttons keep their place and size while the server takes its time', async ({ page }) => {
  await startDocument(page, 'Patient');
  await page.route(/\/api\/documents\/[a-f0-9]+\/(versions(\/[a-f0-9]+\/restore)?|trash|untrash)$/, async (route) => {
    if (route.request().method() === 'POST') await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  const places = (...buttons) => Promise.all(buttons.map((button) => button.boundingBox()));
  // Letters measure differently from one system to the next. Wide ones here, so that a width that
  // only suits one of them is found on all.
  const WIDE_LETTERS = 'button { letter-spacing: 0.05em }';
  await page.addStyleTag({ content: WIDE_LETTERS });
  await page.getByRole('button', { name: 'History' }).click();
  const save = page.locator('form button[type=submit]');
  const field = page.getByLabel(/^Name this version/);
  const before = await places(save, field);
  await save.click();
  await expect(save).toHaveAttribute('aria-disabled', 'true');
  expect(await places(save, field)).toEqual(before);
  const saved = page.getByRole('button', { name: /^Saved by Patient/ });
  await expect(saved).toBeVisible();

  // By their text: a button keeps its first words in the page while it shows others.
  const dialog = page.getByRole('dialog');
  const inDialog = (text) => dialog.getByRole('button').filter({ hasText: text });
  const settled = () => expect.poll(() => dialog.evaluate((node) => node.getAnimations().length + (node.style.transform ? 1 : 0))).toBe(0);
  const staysPut = async (button, neighbour) => {
    const still = await places(neighbour, button);
    await button.click();
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(await places(neighbour, button)).toEqual(still);
  };
  await saved.click();
  await page.getByRole('button', { name: 'Restore this version' }).click();
  await settled();
  await staysPut(inDialog('Restore version'), inDialog('Cancel'));
  await expect(dialog).toHaveCount(0);

  await page.getByRole('button', { name: 'Document actions' }).click();
  await page.getByRole('menuitem', { name: 'Move to trash…' }).click();
  await expect(inDialog('Keep it')).toBeFocused();
  await settled();
  await staysPut(inDialog('Move to trash'), inDialog('Keep it'));
  await page.waitForURL(/\/w\/[a-f0-9]+$/);

  await page.goto(`${page.url()}/trash`);
  await page.addStyleTag({ content: WIDE_LETTERS });
  await staysPut(page.locator('main').getByRole('button').filter({ hasText: 'Restore' }), page.getByRole('button', { name: 'Delete permanently' }));
});

test('a message never covers a standing note, and the browser’s tab names the document', async ({ page, browser }) => {
  await startDocument(page, 'Owner', 'Field notes');
  await expect(page).toHaveTitle('Field notes - SyncSpace');
  await page.getByRole('button', { name: 'History' }).click();
  await page.getByRole('button', { name: 'Save version' }).click();
  await expect(page.getByRole('button', { name: /^Saved by Owner/ })).toBeVisible();
  const { other } = await withColleague(browser, page, 'Guest');
  await other.setViewportSize({ width: 390, height: 760 });
  await page.getByRole('button', { name: 'History' }).click();
  await page.getByRole('button', { name: /^Saved by Owner/ }).click();
  await page.getByRole('button', { name: 'Restore this version' }).click();
  await page.getByRole('button', { name: 'Restore version', exact: true }).click();
  const note = other.getByRole('group', { name: 'Owner restored an earlier version' });
  await expect(note).toBeVisible();
  await other.getByRole('button', { name: 'Document actions' }).click();
  await other.getByRole('menuitem', { name: 'Pin to top of list' }).click();
  const message = other.locator('[popover] p', { hasText: 'Pinned to the top of the list.' });
  await expect(message).toBeVisible();
  const bottom = (await message.boundingBox()).y + (await message.boundingBox()).height;
  expect(bottom).toBeLessThan((await note.boundingBox()).y);
  await other.context().close();
});
