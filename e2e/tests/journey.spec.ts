import { expect, type Locator, type Page, test } from '@playwright/test';

/**
 * The main journey, as a recruiter would try it:
 * demo login → add an application with a JD → skills detected → drag the card → rate a skill → radar updates.
 * Uses GraphQL because no seeded job description mentions it, so its numbers start from a known state.
 */

const company = `E2E Corp ${Date.now()}`;

const column = (page: Page, label: string): Locator =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: label, exact: true }) });

/** CDK drag-and-drop listens to pointer events, so drag in small steps like a person would. */
async function dragTo(page: Page, source: Locator, target: Locator) {
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  // A few small moves get past CDK's drag threshold and start the drag.
  for (let i = 1; i <= 5; i++) await page.mouse.move(x + i * 4, y + i);
  await page.mouse.move(to.x + to.width / 2, to.y + 20, { steps: 20 });
  // Let go only once CDK has moved its placeholder into the target list.
  await expect(target.locator('.cdk-drag-placeholder')).toHaveCount(1);
  await page.mouse.up();
}

test('from demo login to an updated Skill Radar', async ({ page }) => {
  await test.step('log in with the demo account', async () => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Try the demo account' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  });

  await test.step('add an application and see skills detected from the JD', async () => {
    await page.getByRole('link', { name: '+ Add application' }).click();
    await page.getByLabel('Company *').fill(company);
    await page.getByLabel('Role *').fill('Platform Engineer');
    await page
      .getByLabel('Job description')
      .fill('You will design GraphQL APIs, cache with Redis and deploy to Kubernetes.');
    // Live preview while typing (debounced call to /skills/extract).
    for (const skill of ['GraphQL', 'Redis', 'Kubernetes']) {
      await expect(page.locator('.chip', { hasText: skill })).toBeVisible();
    }
    await page.getByRole('button', { name: /save|add application/i }).click();

    await expect(page.getByRole('heading', { name: company })).toBeVisible();
    await expect(page.getByText('GraphQL', { exact: true })).toBeVisible();
  });

  await test.step('drag the card from Wishlist to Applied', async () => {
    await page.goto('/board');
    const card = column(page, 'Wishlist').getByRole('link', { name: new RegExp(company) });
    await expect(card).toBeVisible();
    // CDK fires the drop after its settle animation, so wait for the save itself.
    const saved = page.waitForResponse(
      (res) => res.request().method() === 'PATCH' && /\/applications\/\d+\/move$/.test(res.url()),
    );
    await dragTo(page, card, column(page, 'Applied').locator('.cdk-drop-list'));
    expect((await saved).ok()).toBe(true);

    await expect(column(page, 'Applied').getByRole('link', { name: new RegExp(company) })).toBeVisible();
    // It was saved, not just moved on screen.
    await page.reload();
    await expect(column(page, 'Applied').getByRole('link', { name: new RegExp(company) })).toBeVisible();
  });

  await test.step('rating GraphQL as expert removes it from the gaps', async () => {
    await page.getByRole('link', { name: 'Skill Radar', exact: true }).click();
    const row = page.locator('tr', { hasText: 'GraphQL' });
    const gap = row.locator('.chip');
    await expect(gap).not.toHaveText('0');

    await row.getByRole('radiogroup', { name: 'Confidence in GraphQL' }).getByRole('radio', { name: '5 of 5' }).click();
    await expect(gap).toHaveText('0');
  });

  await test.step('clean up so the demo account stays as seeded', async () => {
    // Clicking the current level again clears the rating.
    await page
      .locator('tr', { hasText: 'GraphQL' })
      .getByRole('radio', { name: '5 of 5' })
      .click();
    await page.getByRole('link', { name: 'Board', exact: true }).click();
    await column(page, 'Applied').getByRole('link', { name: new RegExp(company) }).click();
    const del = page.getByRole('button', { name: 'Delete' });
    await del.click();
    await page.getByRole('button', { name: 'Click again to delete' }).click();
    await expect(page).toHaveURL(/\/board$/);
  });
});
