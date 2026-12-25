// Швидкий тест мосту до застосунку Apple: гра шле прогрес для Game Center, а кожне досягнення
// з apple/App/GameCenter.json спирається на механізм, який справді є в грі.
//
//   node tests/native-bridge.mjs
import { chromium } from 'playwright';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const threeLocal = path.join(root, 'node_modules', 'three', 'build', 'three.min.js');
const gc = JSON.parse(fs.readFileSync(path.join(root, 'apple', 'App', 'GameCenter.json'), 'utf8'));

const fails = [];
const check = (name, ok, info = '') => { console.log((ok ? 'ok    ' : 'FAIL  ') + name + (info ? '   ' + info : '')); if (!ok) fails.push(name); };

// Маніфест: обмеження Game Center і цілісність.
const ids = gc.achievements.map(a => a.id);
check('досягнення мають різні ідентифікатори', new Set(ids).size === ids.length);
check('сума балів не більша за 1000', gc.achievements.reduce((s, a) => s + a.points, 0) <= 1000);
for (const a of gc.achievements) {
  const ok = ['uk', 'en', 'zh'].every(l => a[l] && a[l].name.length <= 30 && a[l].before && a[l].after && a[l].after.length <= 200);
  if (!ok) check('тексти досягнення ' + a.id, false);
  if (!fs.existsSync(path.join(root, 'apple', 'GameCenter', 'images', a.id + '.png'))) check('значок ' + a.id, false);
}

const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chromium' }),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 360 }, locale: 'uk-UA' });
// Підробний міст застосунку: усе, що гра шле в webkit.messageHandlers.sutin, складається в window.__native.
await page.addInitScript(() => {
  window.__sutinNoDom = true;
  window.__native = [];
  window.webkit = { messageHandlers: { sutin: { postMessage: m => window.__native.push(JSON.parse(JSON.stringify(m))) } } };
});
const errors = [];
page.on('pageerror', e => errors.push(e.message));
if (fs.existsSync(threeLocal)) await page.route('**/three.min.js', r => r.fulfill({ path: threeLocal, contentType: 'application/javascript' }));
await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
await page.waitForTimeout(1200);
await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await page.reload(); await page.waitForTimeout(1500);

const g = (fn, arg) => page.evaluate(fn, arg);
const progress = () => g(() => window.__native.filter(m => m.type === 'progress'));

const mechs = await g(() => Object.keys(window.__g.mech));
for (const a of gc.achievements) if (a.mech && !mechs.includes(a.mech)) check('механізм «' + a.mech + '» для ' + a.id, false, 'такого механізму в грі немає');
const need = gc.achievements.flatMap(a => [a.mech, ...(a.mechs || [])]).filter(Boolean);
for (const m of need) if (!mechs.includes(m)) check('механізм «' + m + '»', false, 'такого механізму в грі немає');
check('усі механізми з маніфесту є в грі', need.every(m => mechs.includes(m)));
const COUNTS = ['sparks', 'barrels', 'zones', 'outfit', 'together'];
check('лічильники в маніфесті відомі застосунку', gc.achievements.every(a => !a.count || (COUNTS.includes(a.count) && (a.need > 0 || (a.all && a.count !== 'sparks' && a.count !== 'outfit')))));

let p = await progress();
check('на старті гра шле прогрес', p.length >= 1 && p[0].cards === 0 && Array.isArray(p[0].trig) && Array.isArray(p[0].found), JSON.stringify(p[0] || null));
check('прогрес знає всі бочки й зали', p[0].barrelsTotal > 0 && p[0].zonesTotal >= 30 && p[0].zones >= 0, p[0].barrels + '/' + p[0].barrelsTotal + ' бочок, ' + p[0].zones + '/' + p[0].zonesTotal + ' зал');

await g(() => { window.__g.trigger('fox'); });
p = await progress();
const last = p[p.length - 1];
check('новий механізм доходить до застосунку', last && last.trig.includes('fox'), JSON.stringify(last && last.trig));
const n = p.length;
await g(() => { window.__g.trigger('fox'); });   // уже зроблене: збереження й повідомлення не буде
check('без змін повторно не шле', (await progress()).length === n);

check('кнопка «Досягнення» схована, поки немає Game Center', await g(() => document.getElementById('mGC').hidden));
await g(() => window.sutinGameCenter(true));
check('після входу в Game Center кнопка є', await g(() => !document.getElementById('mGC').hidden));
await g(() => document.getElementById('mGC').click());
check('кнопка відкриває Game Center', await g(() => window.__native.some(m => m.type === 'gc')));
check('після входу є й «Друзі»', await g(() => !document.getElementById('mFriends').hidden));
await g(() => { document.getElementById('pause').hidden = false; document.getElementById('mFriends').click(); });
check('«Друзі» просять у застосунку список', await g(() => window.__native.some(m => m.type === 'friends')) && await g(() => !document.getElementById('friendsPanel').hidden));
await g(() => window.sutinFriends({ state: 'ok', list: [{ name: 'Я', cards: 0, mask: 0, me: true }, { name: 'Діма', cards: 3, mask: 2 ** 0 + 2 ** 1 + 2 ** 35, me: false }] }));
const fr = await g(() => ({ n: document.querySelectorAll('#friendsList .dy').length, text: document.getElementById('friendsList').textContent, lit: [...document.querySelectorAll('#friendsList .fdots i')].filter(i => i.style.background).length, dots: document.querySelectorAll('#friendsList .fdots i').length }));
check('друг видно з його картками, себе в списку немає', fr.n === 1 && /Діма/.test(fr.text) && fr.text.includes('3 / ' + fr.dots) && fr.lit === 3, JSON.stringify(fr));
check('у друга є картка-підказка', /Має картку, якої в тебе ще немає/.test(fr.text));
await g(() => window.sutinFriends({ state: 'ok', list: [] }));
check('без друзів панель тепло пояснює', /Поки тут нікого/.test(await page.textContent('#friendsNote')));
await page.setViewportSize({ width: 900, height: 520 }); await page.waitForTimeout(200);
await g(() => window.sutinFriends({ state: 'ok', list: [{ name: 'Діма', cards: 3, mask: 7, me: false }, { name: 'Оля', cards: 12, mask: 4095, me: false }] }));
if (process.argv.includes('--shots')) { fs.mkdirSync(path.join(root, 'test-artifacts'), { recursive: true }); await page.screenshot({ path: path.join(root, 'test-artifacts', '40-friends.png') }); }
await g(() => document.getElementById('fAdd').click());
check('«Покликати друга» йде в Game Center', await g(() => window.__native.some(m => m.type === 'addFriend')));

check('без помилок на сторінці', errors.length === 0, errors.join(' | '));
await browser.close();
if (fails.length) { console.error('\nНе пройшло: ' + fails.length); process.exit(1); }
console.log('\nМіст до застосунку працює.');
