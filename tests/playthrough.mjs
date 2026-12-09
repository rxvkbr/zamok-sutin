// Автотест-проходження: відкриває index.html у безголовому Chromium і проходить гру
// через справжні натискання клавіш. Телепорт і читання стану йдуть через window.__g.
//
//   npm test                 пройти все
//   npm run test:shots       те саме + скриншоти в test-artifacts/
//   CHROME_PATH=/шлях/chrome npm test   взяти системний Chrome замість завантаженого Playwright
//
// Гра в тесті рендериться програмно й іде повільніше за годинник, тому всі очікування
// міряються ігровим часом (gw), а не секундами.
import { chromium } from 'playwright';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.argv.includes('--shots');
const outDir = path.join(root, 'test-artifacts');
const threeLocal = path.join(root, 'node_modules', 'three', 'build', 'three.min.js');
const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;   // куди дивиться герой: північ це -z

const fails = [];
const check = (name, ok, info = '') => { console.log((ok ? 'ok    ' : 'FAIL  ') + name + (info ? '   ' + info : '')); if (!ok) fails.push(name); };

fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chromium' }),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|fonts\.g/.test(m.text())) errors.push('console: ' + m.text()); });
if (fs.existsSync(threeLocal)) await page.route('**/three.min.js', r => r.fulfill({ path: threeLocal, contentType: 'application/javascript' }));
await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());

// ---------- помічники ----------
const g = (fn, arg) => page.evaluate(fn, arg);
const snap = async name => { if (shots) await page.screenshot({ path: path.join(outDir, name + '.png') }); };
/** Чекати sec секунд ігрового часу. */
const gw = async sec => { const t0 = await g(() => window.__g.time); for (let i = 0; i < 900; i++) { await page.waitForTimeout(80); if ((await g(() => window.__g.time)) >= t0 + sec) return; } throw new Error('ігровий час не рухається'); };
/** Тримати клавішу sec секунд ігрового часу (біг це 5 м/с). */
const hold = async (key, sec) => { await page.keyboard.down(key); await gw(sec); await page.keyboard.up(key); };
/** Поставити героя в центр клітинки (cx, cz) обличчям у напрямку yaw. */
const tp = async (cx, cz, yaw) => { await g(([cx, cz, yaw]) => { const G = window.__g, p = G.P(cx, cz); G.hero.x = p.x; G.hero.z = p.z; G.hero.y = G.heightAt(p.x, p.z); G.hero.yaw = yaw; G.cam.yaw = yaw; G.cam.off = 0; G.hero.aim = null; G.hero.cool = 0; G.hero.castT = 0; }, [cx, cz, yaw]); await gw(0.25); };
/** Пустити Іскру; перевіряє, що автоприціл бачить очікувану ціль. */
const cast = async expected => { const t = await g(() => window.__g.target && window.__g.target.name); check('ціль «' + expected + '»', t === expected, t === expected ? '' : 'бачу: ' + t); await page.keyboard.press('Space'); await gw(1.0); };
const cards = () => g(() => [...window.__g.S.cards].sort((a, b) => a - b).join(','));
const has = id => g(id => window.__g.S.trig.has(id), id);
const hasCard = async n => (await cards()).split(',').includes(String(n));

// ---------- старт ----------
await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
await page.waitForTimeout(1200);
if (await page.isVisible('#fatal')) { console.error('WebGL недоступний у цьому браузері: ' + await page.textContent('#fatal')); await browser.close(); process.exit(2); }
await g(() => { try { localStorage.clear(); } catch (e) {} });
await page.reload(); await page.waitForTimeout(1200);
await snap('00-title');
await page.click('#btnStart');
await gw(0.5);
check('гра стартує', (await g(() => window.__g.state)) === 'play');

// ---------- замок ----------
async function castle() {
  const z0 = await g(() => window.__g.hero.z);
  await hold('KeyW', 0.5);
  check('герой іде вперед', (await g(() => window.__g.hero.z)) < z0 - 1.5);
  await snap('01-hall');

  await tp(20, 14, N); await cast('Ліхтар статуї'); await gw(2.2); await hold('KeyW', 0.5);
  check('картка 7: статуя засновниці', await hasCard(7));

  await tp(12, 16, N); await cast('Мерехтлива стіна'); await gw(1.3); await hold('KeyW', 1.5);
  check('картка 2: тайник за мерехтливою стіною', await hasCard(2));

  await tp(5, 5, W); await cast('Руна'); await gw(2.6);
  check('книжкова шафа відчинилась', await has('book'));
  await tp(9, 11, E); await hold('KeyW', 2.6);
  check('герой піднявся сходами на галерею', Math.abs((await g(() => window.__g.hero.y)) - 3) < 0.1);
  await snap('02-gallery'); await hold('KeyW', 4.2);
  check('картка 1: галерея', await hasCard(1));
  await tp(2, 11, S); await cast('Скриня'); await gw(1.5);

  await tp(6, 19, S); await snap('03-yard');
  await tp(9, 21, E); await cast('Дзвін'); await gw(2.6);
  await tp(7, 21, S); await hold('KeyW', 0.7);
  check('картка 3: дзвін і криниця', await hasCard(3));

  await tp(28, 16, N); await cast('Гобелен'); await gw(1.2);
  await hold('KeyW', 1.7); await tp(27, 12, N); await hold('KeyW', 0.5);
  check('картка 5: кабінет за гобеленом', await hasCard(5));
  await tp(29, 12, N); await cast('Скриня'); await gw(1.5);

  for (const [cx, cz, yaw] of [[33, 7, W], [36, 7, E], [33, 12, W], [36, 12, E]]) { await tp(cx, cz, yaw); await cast('Жаровня'); }
  await gw(2.8); await snap('04-braziers');
  check('ґрати зали жаровень піднялись', await has('gateH'));
  await tp(34, 6, N); await hold('KeyW', 1.3);
  check('картка 4: зала жаровень', await hasCard(4));

  await tp(30, 21, E); for (let i = 0; i < 4; i++) await cast('Кам’яна брила');
  await tp(35, 20, S); for (let i = 0; i < 2; i++) await cast('Кам’яна брила');
  await gw(2.6);
  check('брила на плиті, ґрати комори піднялись', await has('gateG'));
  await tp(33, 25, S); await hold('KeyW', 0.7); await cast('Скриня'); await gw(1.8); await hold('KeyW', 0.6);
  check('картка 6: сховище комори', await hasCard(6));

  await g(() => { const G = window.__g; for (const e of G.sparkList) if (!e.gone && G.S.sparks < 31) G.takeSpark(e); });
  await gw(0.5); await tp(20, 18, N); await gw(1.5); await hold('KeyW', 0.5);
  check('картка 8: чаша іскор', await hasCard(8));
}

// ---------- пауза і збереження ----------
async function pauseAndSave() {
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  check('Esc ставить на паузу', (await g(() => window.__g.state)) === 'pause');
  await page.click('#mCards'); await page.waitForTimeout(300); await snap('05-pause');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check('Esc повертає в гру', (await g(() => window.__g.state)) === 'play');
  const before = await cards();
  await gw(5.5);                                   // автозбереження раз на 5 с
  await page.reload(); await page.waitForTimeout(1200);
  check('поступ пережив перезавантаження', (await cards()) === before, before);
  await page.click('#btnStart'); await gw(0.5);
}

try {
  await castle();
  await pauseAndSave();
} catch (e) {
  check('проходження дійшло до кінця', false, e.message);
  await page.screenshot({ path: path.join(outDir, 'crash.png') }).catch(() => {});
}
check('без помилок у консолі', errors.length === 0, errors.slice(0, 5).join(' | '));
if (fails.length) await page.screenshot({ path: path.join(outDir, 'last-frame.png') }).catch(() => {});
await browser.close();
console.log(fails.length ? '\nПРОВАЛЕНО: ' + fails.length + '\n- ' + fails.join('\n- ') : '\nУсе пройдено.');
process.exit(fails.length ? 1 : 0);
