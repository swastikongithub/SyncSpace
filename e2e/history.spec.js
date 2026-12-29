import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { createWorkspace, editor, expectStatus, inviteLink, newDocument, person, register, typeAtEnd } from './helpers.js';

const history = (page) => page.getByRole('region', { name: 'History' });
const saveVersion = async (page, name) => {
  await page.getByLabel(/^Name this version/).fill(name);
  await page.getByRole('button', { name: 'Save version' }).click();
  await expect(history(page).getByRole('button', { name: new RegExp(name) })).toBeVisible();
};

async function start(page, name) {
  await register(page, person(name));
  await createWorkspace(page, name);
  await newDocument(page);
  await page.keyboard.type('Minutes');
  await page.keyboard.press('Enter');
  await page.keyboard.type('First draft.');
  await expectStatus(page, 'Stored on server');
}

test('a named version is looked at, left with the keyboard, restored, and the restore undone', async ({ page }) => {
  await start(page, 'Keeper');
  await page.getByRole('button', { name: 'History' }).click();
  await saveVersion(page, 'Sent to tutor');
  await typeAtEnd(page, ' Second thoughts.');
  await expectStatus(page, 'Stored on server');

  // It opens on its own label; Escape goes back to the document and to the row it came from.
  const row = history(page).getByRole('button', { name: /Sent to tutor/ });
  await row.focus();
  await page.keyboard.press('Enter');
  const version = page.getByRole('region', { name: /^Earlier version from/ });
  await expect(version.getByRole('heading', { name: /^Earlier version from/ })).toBeFocused();
  await expect(version).toContainText('First draft.');
  await expect(version).not.toContainText('Second thoughts.');
  await expect(row).toHaveAttribute('aria-current', 'true');
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).include('[aria-labelledby="version-heading"]').analyze();
  expect(results.violations.map((violation) => violation.id)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(version).toHaveCount(0);
  await expect(row).toBeFocused();
  await expect(editor(page)).toContainText('Second thoughts.');

  const restore = async (name) => {
    await history(page).getByRole('button', { name }).click();
    await page.getByRole('button', { name: 'Restore this version' }).click();
    await page.getByRole('dialog', { name: 'Restore this version?' }).getByRole('button', { name: 'Restore version' }).click();
    await expect(version).toHaveCount(0);
  };
  await restore(/^Sent to tutor/);
  await expect(editor(page)).not.toContainText('Second thoughts.');
  // The way back is in the list, named after what was restored.
  await restore(/^Before restoring “Sent to tutor”/);
  await expect(editor(page)).toContainText('Second thoughts.');
  await expect(history(page).getByRole('button', { name: /^Restored the text from before a restore/ })).toBeVisible();
  await expect(history(page)).not.toContainText(/\d{4}-\d{2}-\d{2}T/);
});

test('on a phone the version takes the page, says it is an old one, and gives the way back', async ({ page }) => {
  await start(page, 'Pocket');
  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole('button', { name: 'History' }).click();
  const dialog = page.getByRole('dialog', { name: 'History' });
  // Said once: the dialog's own title and Close button, not a second pair inside it.
  await expect(dialog.getByRole('heading', { name: 'History' })).toHaveCount(1);
  await expect(dialog.getByRole('button', { name: /^Close/ })).toHaveCount(1);
  await saveVersion(page, 'Before the bus');
  await dialog.getByRole('button', { name: /Before the bus/ }).click();
  const heading = page.getByRole('heading', { name: /^Earlier version from/ });
  await expect(heading).toBeFocused();
  for (const name of ['Back to the document', /^Restore/]) {
    const button = page.getByRole('button', { name });
    expect(await button.evaluate((element) => element.scrollWidth <= element.clientWidth + 1), `${name} fits`).toBe(true);
    expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
  // The label stays in view while the old text scrolls.
  await page.mouse.wheel(0, 300);
  await expect(heading).toBeInViewport();
  await page.getByRole('button', { name: 'Back to the document' }).click();
  await expect(page.getByRole('button', { name: 'History' })).toBeFocused();
  await expect(editor(page)).toContainText('First draft.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test('the history says why it cannot be shown, and tries again', async ({ page, context }) => {
  await start(page, 'Patient');
  let broken = true;
  await page.route(/\/versions$/, (route) => (broken && route.request().method() === 'GET' ? route.fulfill({ status: 500, json: { error: { code: 'test', message: 'Test failure.' } } }) : route.continue()));
  await page.getByRole('button', { name: 'History' }).click();
  await expect(history(page)).toContainText('The history couldn’t be loaded.');
  broken = false;
  await history(page).getByRole('button', { name: 'Try again' }).click();
  await expect(history(page)).toContainText('No versions yet.');
  await saveVersion(page, 'Kept');

  await context.setOffline(true);
  await expect(history(page)).toContainText('saving one needs a connection');
  await expect(history(page).getByRole('button', { name: 'Save version' })).toBeDisabled();
  await history(page).getByRole('button', { name: /^Kept/ }).click();
  await expect(page.getByRole('region', { name: /^Earlier version/ })).toContainText('This one opens here when you’re back online.');
  // It keeps its word.
  await context.setOffline(false);
  await expect(page.getByRole('region', { name: /^Earlier version/ })).toContainText('First draft.');
});

test('a viewer can look at every version and is told who can restore one', async ({ browser }) => {
  const owner = await (await browser.newContext()).newPage();
  const viewer = await (await browser.newContext()).newPage();
  const reader = person('Reader');
  await register(viewer, reader);
  await start(owner, 'Author');
  const url = owner.url();
  await owner.getByRole('button', { name: 'History' }).click();
  await saveVersion(owner, 'For the readers');
  const link = await inviteLink(owner, url.replace(/\/d\/.*$/, ''), reader.email, 'viewer');
  await viewer.goto(link);
  await viewer.getByRole('button', { name: 'Join as viewer' }).click();
  await viewer.goto(url);
  await viewer.getByRole('button', { name: 'History' }).click();
  await expect(viewer.getByRole('button', { name: 'Save version' })).toHaveCount(0);
  await history(viewer).getByRole('button', { name: /For the readers/ }).click();
  await expect(viewer.getByText('An editor can restore it.')).toBeVisible();
  await expect(viewer.getByRole('button', { name: /^Restore/ })).toHaveCount(0);
});
