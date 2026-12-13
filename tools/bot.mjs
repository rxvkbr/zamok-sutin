// Бот-друг для перевірки «Гри разом»: відкриває гру з #bot=КОД у безголовому Chromium і тримає її відкритою.
// Бот сам заходить за кодом, ходить за господарем, відповідає на Іскру Іскрою, а на жест жестом.
// Запуск: BOT_CODE=ABC234 BOT_HOURS=2 node tools/bot.mjs  (або workflow «Бот-друг» у GitHub Actions)
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const code = String(process.env.BOT_CODE || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const hours = Math.min(3, Math.max(0.1, Number(process.env.BOT_HOURS) || 2));
if (code.length !== 6) { console.error('Потрібен код друга з шести знаків у BOT_CODE.'); process.exit(1); }

const threeLocal = path.join(root, 'node_modules', 'three', 'build', 'three.min.js');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 640, height: 360 }, locale: 'uk-UA' });
if (fs.existsSync(threeLocal)) await page.route('**/three.min.js', r => r.fulfill({ path: threeLocal, contentType: 'application/javascript' }));
page.on('pageerror', e => console.log('помилка сторінки: ' + e.message));
await page.goto(pathToFileURL(path.join(root, 'index.html')).href + '#bot=' + code, { timeout: 180000 });
await page.waitForTimeout(1500);
await page.click('#btnStart', { timeout: 120000 });
console.log('Бот-друг увійшов до замку й шукає гру за кодом.');

const st = () => page.evaluate(() => ({ st: window.__g.net.st, n: window.__g.net.peers.size }));
const t0 = Date.now(), end = t0 + hours * 3600e3;
let was = false, last = '';
while (Date.now() < end) {
  await page.waitForTimeout(5000);
  const s = await st().catch(() => ({ st: 'off', n: 0 }));
  const now = s.st + '/' + s.n;
  if (now !== last) { console.log(new Date().toISOString().slice(11, 19) + '  стан: ' + (s.st === 'on' ? 'у грі, поруч ' + s.n : s.st)); last = now; }
  if (s.st === 'on') was = true;
  else if (was && s.st === 'off') { console.log('Гра разом закінчилась, бот іде.'); break; }
  else if (!was && Date.now() > t0 + 120e3 && s.st === 'off') { console.log('За дві хвилини не вдалося зайти. Перевір код: він живе, поки відкрита твоя гра разом.'); break; }
}
await browser.close();
