import { chromium } from 'playwright';

const url = 'https://chizaodeijin.icu/';

async function tryLoad(label, useProxy) {
  const args = useProxy ? ['--start-maximized'] : ['--no-proxy-server', '--start-maximized'];
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args,
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('requestfailed', (r) => errors.push(`${r.url()} ${r.failure()?.errorText}`));
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  try {
    const response = await page.goto(url, { waitUntil: 'load', timeout: 25000 });
    const title = await page.title();
    const hasButton = await page.getByRole('button', { name: '进入战场' }).count();
    console.log(`${label}: status=${response?.status()} title="${title}" menuButton=${hasButton}`);
    if (!hasButton) {
      await page.screenshot({ path: `artifacts/access-${label}.png` });
      console.log(`${label} body:`, (await page.locator('body').innerText()).slice(0, 200));
    }
  } catch (error) {
    console.log(`${label}: FAILED -> ${error.message.split('\n')[0]}`);
    await page.screenshot({ path: `artifacts/access-${label}.png` }).catch(() => {});
  }
  if (errors.length) console.log(`${label} errors:`, errors.slice(0, 3).join(' | '));
  await browser.close();
}

await tryLoad('with-system-proxy', true);
await tryLoad('no-proxy', false);
