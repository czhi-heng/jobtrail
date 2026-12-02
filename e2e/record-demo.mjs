/**
 * Records the demo video in the README from the real running app (real API and database).
 *   1. Reset the demo data:   cd backend && npm run db:seed
 *   2. Record:                cd e2e && npm run record-demo        → demo-video/*.webm
 *   3. Convert (ffmpeg via Docker, nothing to install):
 *      docker run --rm -v "$PWD/demo-video:/w" -w /w linuxserver/ffmpeg -i <file>.webm  *        -vf "fps=10,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse" demo.gif
 *   4. Reset the demo data again (the recording changes it).
 */
import { chromium } from '@playwright/test';

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:4200';
const OUT = process.argv[2] ?? 'demo-video';
/** A realistic posting for the fictional company used in the demo. */
const ACME_JD = `About Acme Robotics
Acme Robotics builds fleet-management software for warehouse robots used by logistics companies across Asia.

Full Stack Engineer

What you'll do
- Build features end to end: REST APIs in Node.js and Express.js, and a web app in Angular with TypeScript
- Store and query data in MariaDB, and write SQL that stays fast as fleets grow
- Ship through CI/CD and run services in Docker on AWS
- Write unit tests and review your teammates' code

What we're looking for
- 1-3 years building web applications with JavaScript or TypeScript
- Experience with a relational database
- A habit of writing clear, tested code

Nice to have: Kubernetes, Redis, experience with real-time dashboards.`;

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  colorScheme: 'light',
  recordVideo: { dir: OUT, size: { width: 1280, height: 720 } },
});

// Headless video has no mouse pointer, so draw one that follows the real mouse events.
await context.addInitScript(() => {
  addEventListener('DOMContentLoaded', () => {
    const dot = document.createElement('div');
    dot.style.cssText =
      'position:fixed;z-index:2147483647;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;' +
      'background:rgba(37,99,235,.35);border:2px solid #2563eb;pointer-events:none;transition:transform .1s;left:-50px;top:-50px';
    document.body.appendChild(dot);
    addEventListener('mousemove', (e) => { dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', () => (dot.style.transform = 'scale(.7)'), true);
    addEventListener('mouseup', () => (dot.style.transform = 'scale(1)'), true);
  });
});

const page = await context.newPage();
let mx = 640, my = 360;
const pause = (ms) => page.waitForTimeout(ms);
async function moveTo(locator) {
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y, { steps: 18 });
  mx = x; my = y;
}
async function click(locator, after = 700) {
  await moveTo(locator);
  await pause(150);
  await locator.click();
  await pause(after);
}

// 1. Log in with the demo account → dashboard
await page.goto(`${BASE}/login`);
await pause(900);
await click(page.getByRole('button', { name: 'Try the demo account' }), 400);
await page.waitForURL(/dashboard/);
await page.getByText('Applications sent per week').waitFor();
await page.mouse.move(1150, 650, { steps: 10 });
await pause(2600);

// 2. Board: drag a card from Wishlist to Applied
await click(page.getByRole('link', { name: 'Board', exact: true }), 900);
const card = page.getByRole('link', { name: /Tidewater Tech/ });
const target = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Applied', exact: true }) }).locator('.cdk-drop-list');
await moveTo(card);
const saved = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/move'));
await page.mouse.down();
for (let i = 1; i <= 5; i++) await page.mouse.move(mx + i * 4, my + i);
const to = await target.boundingBox();
await page.mouse.move(to.x + to.width / 2, to.y + 30, { steps: 35 });
await target.locator('.cdk-drag-placeholder').waitFor();
await pause(400);
await page.mouse.up();
await saved;
await pause(1600);

// 3. Add an application: paste a real-looking job posting, the skills it asks for appear straight away
await click(page.getByRole('link', { name: '+ Add' }), 600);
await click(page.getByLabel('Company *'), 100);
await page.getByLabel('Company *').pressSequentially('Acme Robotics', { delay: 45 });
await click(page.getByLabel('Role *'), 100);
await page.getByLabel('Role *').pressSequentially('Full Stack Engineer', { delay: 40 });
// Bring the description box to the middle so the detected-skill chips below it stay in view.
await page.getByLabel('Job description').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'smooth' }));
await pause(600);
await click(page.getByLabel('Job description'), 300);
await page.getByLabel('Job description').fill(ACME_JD); // a paste, as people do with real postings
await page.getByText(/Detected \d+ skills/).waitFor();
await page.getByLabel('Job description').evaluate((el) => el.scrollTo({ top: el.scrollHeight / 2, behavior: 'smooth' }));
await pause(2800);
await click(page.getByRole('button', { name: 'Save' }), 400);
await page.getByRole('heading', { name: 'Acme Robotics' }).waitFor();
await pause(1800);

// 4. Rate a skill on the detail page: the match updates, then turn gaps into a checklist
const mariadb = page.getByRole('radiogroup', { name: 'Confidence in MariaDB' });
await click(mariadb.getByRole('radio', { name: '4 of 5' }), 1800);
await click(page.getByRole('button', { name: /^Add my \d+ gaps? to the checklist$/ }), 400);
await page.getByRole('heading', { name: 'Prep checklist' }).scrollIntoViewIfNeeded();
await pause(2200);

// 5. Skill Radar: rate the top focus skill and watch the ranking change
await page.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' }));
await pause(500);
await click(page.getByRole('link', { name: 'Skill Radar', exact: true }), 1500);
const focus = (await page.locator('p', { hasText: 'Focus #1' }).locator('xpath=following-sibling::*[1]').innerText()).trim();
await click(page.getByRole('radiogroup', { name: `Confidence in ${focus}` }).first().getByRole('radio', { name: '4 of 5' }), 2200);

// 6. Dark mode
await click(page.getByRole('button', { name: 'Switch to dark mode' }), 1200);
await click(page.getByRole('link', { name: 'Dashboard', exact: true }), 2200);

const video = page.video();
await context.close();
console.log('video:', await video.path(), 'focus skill was', focus);
await browser.close();
