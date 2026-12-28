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
const page = await browser.newPage({ viewport: { width: 640, height: 360 }, locale: 'uk-UA' });   // гра обирає мову за мовою браузера
await page.addInitScript(() => { window.__sutinDtMax = 0.1; window.__sutinNoDom = true; });   // домовичок сам не з'являється: інакше він часом краде ціль у перевірках; його крок нижче кличе його навмисно   // безголовий браузер малює повільно: більший крок пришвидшує проходження вдвічі
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|fonts\.g/.test(m.text())) errors.push('console: ' + m.text()); });
if (fs.existsSync(threeLocal)) await page.route('**/three.min.js', r => r.fulfill({ path: threeLocal, contentType: 'application/javascript' }));
await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());

// ---------- помічники ----------
const g = (fn, arg) => page.evaluate(fn, arg);
const snap = async name => { if (shots) await page.screenshot({ path: path.join(outDir, name + '.png') }); };
/** Чекати sec секунд ігрового часу. */
// gw: довгі очікування на повільному CI отримують більше часу (не менше 60 спроб на ігрову секунду).
const gw = async sec => { const t0 = await g(() => window.__g.time); for (let i = 0, n = Math.max(900, sec * 60); i < n; i++) { await page.waitForTimeout(80); if ((await g(() => window.__g.time)) >= t0 + sec) return; } throw new Error('ігровий час не рухається'); };
/** Тримати клавішу sec секунд ігрового часу (біг це 5 м/с). */
const hold = async (key, sec) => { await page.keyboard.down(key); await gw(sec); await page.keyboard.up(key); };
/** Поставити героя в центр клітинки (cx, cz) обличчям у напрямку yaw. */
const tp = async (cx, cz, yaw) => { await g(([cx, cz, yaw]) => { const G = window.__g, p = G.P(cx, cz); G.hero.x = p.x; G.hero.z = p.z; G.hero.y = G.heightAt(p.x, p.z); G.hero.yaw = yaw; G.cam.yaw = yaw; G.cam.off = 0; G.hero.aim = null; G.hero.cool = 0; G.hero.castT = 0; }, [cx, cz, yaw]); await gw(0.25); };
/** Пустити Іскру; перевіряє, що автоприціл бачить очікувану ціль. */
const cast = async expected => { const t = await g(() => window.__g.target && window.__g.target.name); check('ціль «' + expected + '»', t === expected, t === expected ? '' : 'бачу: ' + t); await page.keyboard.press('Space'); await gw(1.0); };
const waitCard = async n => { for (let i = 0; i < 100; i++) { if (await g(n => !!window.__g.cardEnts[n] || window.__g.S.cards.has(n), n)) break; await page.waitForTimeout(100); } await gw(0.8); };   // картка з'являється за setTimeout, тобто в реальному, а не ігровому часі
const grabCard = async (n, cx, cz) => { await waitCard(n); await tp(cx, cz, N); for (let i = 0; i < 20 && !(await g(n => window.__g.S.cards.has(n), n)); i++) await gw(0.3); };   // чекаємо, поки картка підніметься й дасться в руки
const cards = () => g(() => [...window.__g.S.cards].sort((a, b) => a - b).join(','));
const has = id => g(id => window.__g.S.trig.has(id), id);
const hasCard = async n => (await cards()).split(',').includes(String(n));

// ---------- Домовичок Пічурко: сім гостинців і картка ----------
async function domovyk() {
  const n = await g(() => window.__sutinNight.domCard);
  for (let k = 1; k <= 7; k++) {
    await tp(20, 17, N); await g(() => window.__sutinNight.domVisit(20, 15)); await gw(0.4);
    // Жарівка ходить слідом і може стати між героєм і домовичком: відводимо її за спину
    await g(() => { const G = window.__g, h = G.hero; if (G.fox) { G.fox.x = h.x - Math.sin(h.yaw) * 1.5; G.fox.z = h.z - Math.cos(h.yaw) * 1.5; } }); await gw(0.2);
    if (k === 1) await snap('61-domovyk');
    await cast('Домовичок Пічурко'); await gw(1.6);
  }
  check('домовичок дав сім гостинців', await g(() => window.__sutinNight.domGiven() === 7));
  await grabCard(n, 20, 15);
  check('картка ' + n + ': домовичок Пічурко', await hasCard(n));
}

// ---------- Паперові журавлики: п'ять кімнат і гірлянда в холі ----------
async function cranes() {
  const n = await g(() => window.__sutinNight.craneCard);
  const stand = [[6, 7, N], [84, 8, S], [44, 23, W], [96, 7, E], [48, 33, E]];   // бібліотека, портретна зала, музична кімната, мильня, зіллярня
  for (let i = 0; i < stand.length; i++) {
    await tp(...stand[i]); await cast('Паперовий журавлик');
    check('журавлик ' + (i + 1) + ' полетів до холу', await has('crane' + i));
  }
  for (let i = 0; i < 60 && !(await has('craneAll')); i++) await page.waitForTimeout(100);
  check('гірлянда журавликів у холі зібрана', await has('craneAll'));
  await tp(20, 19, N); await snap('62-cranes');
  await grabCard(n, 21, 17);
  check('картка ' + n + ': паперові журавлики', await hasCard(n));
}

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

// ---------- мишка: курсор цілить, клік пускає Іскру, тягнення повертає ----------
async function mouseAim() {
  const NAME = 'Ліхтар статуї';
  await tp(20, 14, N);
  await g(NAME => { const G = window.__g, it = G.interactables.find(i => i.name === NAME), a = Math.atan2(it.pos.x - G.hero.x, it.pos.z - G.hero.z) + 0.95; G.hero.yaw = a; G.cam.yaw = a; }, NAME);
  await gw(0.4);
  check('мишка: без курсора ліхтар збоку не в цілі', (await g(() => window.__g.target && window.__g.target.name)) !== NAME);
  const at = await g(NAME => { const G = window.__g; return G.screenOf(G.interactables.find(i => i.name === NAME).pos); }, NAME);
  check('мишка: ліхтар видно на екрані', at.front && at.x > 0 && at.x < 640 && at.y > 0 && at.y < 360, Math.round(at.x) + ',' + Math.round(at.y));
  await page.mouse.move(at.x - 30, at.y - 30); await page.mouse.move(at.x, at.y, { steps: 3 }); await gw(0.4);
  const t = await g(() => window.__g.target && window.__g.target.name);
  check('мишка: курсор наводить ціль на ліхтар', t === NAME, 'бачу: ' + t);
  check('мишка: підказка каже «Клік»', /Клік/.test(await page.innerHTML('#prompt')));
  check('мишка: курсор-рука над ціллю', (await g(() => document.getElementById('view').style.cursor)) === 'pointer');
  await g(NAME => { const it = window.__g.interactables.find(i => i.name === NAME); window.__mHit = 0; it.__orig = it.onHit; it.onHit = () => { window.__mHit++; }; }, NAME);
  await page.mouse.click(at.x, at.y); await gw(1.2);
  check('мишка: клік пускає Іскру в ціль під курсором', (await g(() => window.__mHit)) === 1);
  const turned = await g(NAME => { const G = window.__g, it = G.interactables.find(i => i.name === NAME), a = Math.atan2(it.pos.x - G.hero.x, it.pos.z - G.hero.z), d = Math.atan2(Math.sin(a - G.hero.yaw), Math.cos(a - G.hero.yaw)); return Math.abs(d); }, NAME);
  check('мишка: герой обертається до цілі', turned < 0.35, turned.toFixed(2));
  await g(NAME => { const it = window.__g.interactables.find(i => i.name === NAME); it.onHit = it.__orig; delete it.__orig; }, NAME);
  const y0 = await g(() => window.__g.hero.yaw);
  await page.mouse.move(320, 250); await page.mouse.down(); await page.mouse.move(400, 250, { steps: 6 }); await page.mouse.up(); await gw(0.2);
  const dy = Math.abs((await g(() => window.__g.hero.yaw)) - y0);
  check('мишка: тягнення повертає героя', dy > 0.2, dy.toFixed(2));
  check('мишка: тягнення не пускає Іскру', (await g(() => window.__g.hero.castT)) <= 0);
  await g(() => { const m = window.__g.mouse; m.in = false; m.t = -1e9; });   // далі клавіатура: ціль знову за поглядом
  await gw(0.3);
  await snap('01m-mouse');
}

// ---------- замок ----------
async function castle() {
  const z0 = await g(() => window.__g.hero.z);
  await hold('KeyW', 0.5);
  check('герой іде вперед', (await g(() => window.__g.hero.z)) < z0 - 1.5);
  await snap('01-hall');

  check('до статуї рядка мети немає', !(await page.isVisible('#goal')));
  await tp(20, 14, N); await cast('Ліхтар статуї');
  check('засновниця дає завдання «Шляху учня»', await waitState('talk', 8)); await snap('51-founder'); await talkThrough(); await waitState('play', 3);
  check('рядок мети веде до точки Б', (await page.isVisible('#goal')) && (await page.textContent('#goal')).includes('Б. Клас заклять'), await page.textContent('#goal'));
  await gw(0.5); await hold('KeyW', 0.5);
  check('картка 7: статуя засновниці', await hasCard(7));
  await tp(20, 14, N); await cast('Статуя засновниці'); await waitState('talk', 5);
  const remind = await page.waitForFunction(() => /Клас заклять/.test(document.getElementById('talkText').textContent), null, { timeout: 5000 }).then(() => true, () => false);
  check('статуя повторює мету', remind, await page.textContent('#talkText')); await talkThrough(); await waitState('play', 3);

  await tp(12, 16, N); await cast('Мерехтлива стіна'); await gw(1.3); await hold('KeyW', 1.5);
  check('картка 2: схованка за мерехтливою стіною', await hasCard(2));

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

// ---------- урок: Клас заклять і крило випробувань ----------
const state = () => g(() => window.__g.state);
const waitState = async (want, sec = 12) => { for (let i = 0; i < sec * 10; i++) { if ((await state()) === want) return true; await page.waitForTimeout(100); } return false; };
const zoneNow = () => g(() => { const G = window.__g; return G.zone[G.idx(Math.floor(G.hero.x / 2), Math.floor(G.hero.z / 2))]; });
const talkThrough = async () => { for (let i = 0; i < 80 && (await state()) === 'talk'; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(120); } };
/** Запалити Сяйво (X). */
const orbOn = async () => { await page.keyboard.press('KeyX'); await gw(0.4); };
/** Погасити Сяйво, щоб наступна перевірка йшла в темряві. */
const orbOff = async () => { await g(() => { window.__g.orb.t = 0.01; }); await gw(0.2); };
const hx = () => g(() => window.__g.hero.x), hz = () => g(() => window.__g.hero.z);
const RUNE_KEY = { R: 'ArrowRight', L: 'ArrowLeft', U: 'ArrowUp', D: 'ArrowDown' };

async function lesson() {
  // двері в західному коридорі ведуть до класу; ритуал початку стартує сам
  await tp(6, 16, W); await cast('Клас заклять');
  check('вчителька заговорила', await waitState('talk', 15));
  check('герой у Класі заклять', (await zoneNow()) === 10);
  await snap('06-class-talk');
  await talkThrough();
  check('почалося вивчення руни', await waitState('rune', 5));
  await gw(5.2);                                     // Імла креслить руну сама
  await snap('07-rune');
  const first = await g(() => window.__g.runeNext);
  await page.keyboard.press(first === 'U' ? 'ArrowDown' : 'ArrowUp'); await page.waitForTimeout(150);
  check('помилка в руні нічого не коштує', (await g(() => window.__g.runeNext)) === first);
  for (let i = 0; i < 40; i++) { const k = await g(() => window.__g.runeNext); if (!k) { if ((await state()) !== 'rune') break; await page.waitForTimeout(120); continue; } await page.keyboard.press(RUNE_KEY[k]); await page.waitForTimeout(90); }
  check('руну пройдено, Імла говорить далі', await waitState('talk', 12));
  await talkThrough(); await waitState('play', 3);
  check('Сяйво вивчено', await has('learn'));
  check('після уроку мета веде в Дуельний клуб', (await page.textContent('#goal')).includes('В. Дуельний клуб'), await page.textContent('#goal'));

  // клас: напис на дошці й місячні двері
  await tp(54, 7, W); await orbOn();
  check('Сяйво горить', (await g(() => window.__g.orb.t)) > 10);
  check('світло проявило напис на дошці', await has('lite:board'));
  await tp(56, 9, S); await gw(0.3);
  check('світло проявило двері до крила', await has('lite:d0'));
  await gw(2.2); await snap('08-class-door'); await orbOff(); await hold('KeyW', 1.6);
  check('герой у Темному порозі', (await zoneNow()) === 11);

  // 1. Темний поріг: без мосту не пройти, з мостом пройти
  await hold('KeyW', 1.0);
  check('у провалля не можна ступити', (await hz()) < 30, 'z=' + (await hz()).toFixed(1));
  await orbOn(); await snap('09-bridge'); await hold('KeyW', 2.6);
  check('міст через провалля тримає', (await hz()) > 37, 'z=' + (await hz()).toFixed(1));

  // 2. Зала письмен: хибна руна не карає, напис називає правильну
  await tp(56, 24, S); await cast('Руна: зоря'); await gw(0.5);
  check('хибна руна не відчиняє й не карає', !(await has('r2gate')));
  await tp(53, 24, W); await orbOn();
  check('світло проявило підказку', await has('lite:w2'));
  await snap('10-writing');
  await tp(58, 25, S); await cast('Руна: місяць'); await gw(2.6);
  check('місячна руна підняла ґрати', await has('r2gate'));
  // Сяйво з Зали письмен ще світить 16 с: гасимо його до входу в сад, інакше на повільному Windows-CI герой
  // заходить глибше й розганяє нетель раніше за перевірку.
  await orbOff(); await tp(60, 24, E); await hold('KeyW', 1.4);
  check('герой у Саду нетель', (await zoneNow()) === 13);

  // 3. Сад нетель: нетлі не пускають, світло їх розганяє; місячні двері ведуть до схованки
  await orbOff(); await tp(67, 23, N); await hold('KeyW', 0.5);
  check('нетлі тіні не пускають', (await hz()) > 46.3, 'z=' + (await hz()).toFixed(1) + (await has('lite:mA') ? ', нетлі вже розігнані' : ''));
  await orbOn(); await gw(1.6); await snap('11-moths'); await hold('KeyW', 1.2);
  check('після світла прохід вільний', (await hz()) < 44);
  await tp(69, 25, E); await orbOn(); await gw(2.4); await hold('KeyW', 1.3);
  check('картка 9: схованка в саду', await hasCard(9));

  // 4. Місячна галерея: головний шлях і бічна гілка
  await tp(67, 17, N); await orbOn(); await hold('KeyW', 1.4); await snap('12-gallery');
  check('перший міст веде на острівець', (await hz()) < 30.5, 'z=' + (await hz()).toFixed(1));
  await tp(68, 14, N); await orbOn(); await hold('KeyW', 1.3);
  check('другий міст веде далі', (await hz()) < 24.2);
  await tp(69, 11, N); await orbOn(); await hold('KeyW', 0.9);
  check('герой на дальньому виступі', (await hz()) < 20);
  await tp(66, 14, W); await orbOn(); await hold('KeyW', 1.3);
  await tp(63, 14, N); await hold('KeyW', 0.5);
  check('картка 10: острів у галереї', await hasCard(10));

  // 5. Зоряна зала: чотири приховані жаровні, слово вчительки, двері до замку
  await tp(65, 3, W); await orbOn(); await tp(69, 3, E); await gw(0.4);
  check('світло проявило чотири жаровні', (await has('lite:z0')) && (await has('lite:z1')) && (await has('lite:z2')) && (await has('lite:z3')));
  for (const [cx, cz, yaw] of [[65, 2, W], [69, 2, E], [65, 5, W], [69, 5, E]]) { await tp(cx, cz, yaw); await cast('Зоряна жаровня'); }
  check('Імла каже останнє слово', await waitState('talk', 10));
  check('зоряні жаровні горять', await has('r5done'));
  await snap('13-stars');
  await talkThrough(); await waitState('play', 3);
  await tp(67, 5, N); await gw(1.5); await hold('KeyW', 0.8);   // the dais stops the hero right next to the card
  check('картка 11: Зоряна зала', await hasCard(11));
  check('у меню паузи з’явилась заліковка', await g(() => !document.getElementById('bookNote').hidden));
  await tp(65, 4, W); await cast('До замку');
  await waitState('play', 5); await gw(0.5);
  check('двері повертають до замку', (await zoneNow()) === 1);
}

// ---------- «Сяйво» в старому замку ----------
async function radianceCastle() {
  await tp(3, 9, W); await orbOn();
  check('Сяйво проявило напис у бібліотеці', await has('lite:libw'));
  await snap('15-lib-writing');
  const s0 = await g(() => window.__g.S.sparks);
  await tp(21, 10, N); await orbOn();
  check('Сяйво проявило міст за галереєю', await has('lite:b21_9'));
  await hold('KeyW', 1.6); await gw(0.5); await snap('16-niche');
  check('міст веде в нішу на висоті галереї', (await hz()) < 18 && Math.abs((await g(() => window.__g.hero.y)) - 3) < 0.1, 'z=' + (await hz()).toFixed(1));
  check('у ніші три іскри', (await g(() => window.__g.S.sparks)) - s0 >= 3);
  await orbOff(); await tp(3, 25, W); await hold('KeyW', 0.6);
  check('без світла стіна дворика не пускає', (await hx()) > 5.4);
  await orbOn(); await gw(2.4); await hold('KeyW', 1.3);
  check('картка 12: кімната за стіною дворика', await hasCard(12));
}


// ---------- Дуельний клуб: Щит, вправа майстра й три манекени ----------
/** Стан дуелі для тесту: найближча чужа куля, стан манекена, чи можна пустити Іскру. */
const duelInfo = i => g(i => { const G = window.__g, f = G.foes[i], h = G.hero; let near = 99;
  for (const b of G.foeBolts) { if (b.back) continue; const d = Math.hypot(b.x - h.x, b.y - h.y - 1.2, b.z - h.z); near = Math.min(near, d); }
  return { near, st: f.state, active: f.active, touches: f.touches, cool: h.cool, shieldCool: G.shield.cool, state: G.state }; }, i);
/** Грати дуель справжніми клавішами: C, коли куля близько, Пробіл, коли манекен відкритий. */
async function duel(i, until, sec = 90) {
  const t0 = await g(() => window.__g.time);
  while ((await g(() => window.__g.time)) < t0 + sec) {
    if (await has(until)) return true;
    const d = await duelInfo(i);
    if (d.state === 'talk') { await talkThrough(); continue; }
    if (d.near < 3.2 && d.shieldCool <= 0) await page.keyboard.press('KeyC');
    else if (d.st === 'open' && d.cool <= 0 && i > 0) await page.keyboard.press('Space');
    await page.waitForTimeout(20);
  }
  return has(until);
}
async function club() {
  await tp(36, 16, E); await cast('Дуельний клуб');
  check('майстер клубу заговорив', await waitState('talk', 15));
  check('герой у Дуельному клубі', (await zoneNow()) === 17);
  await snap('17-club-talk');
  await page.keyboard.press('KeyC'); await page.waitForTimeout(100);
  await talkThrough(); await waitState('play', 5); await gw(1.0);
  // вправа: майстер кидає пір'їнки; промах лише лоскоче
  const s0 = await g(() => window.__g.S.sparks);
  for (let k = 0; k < 400; k++) { const d = await duelInfo(0); if (d.near < 1.0) break; await page.waitForTimeout(20); }
  await gw(0.6);
  check('промах нічого не забирає', (await g(() => window.__g.S.sparks)) === s0 && !(await has('shieldLearn')));
  check('вправа почалася з першого промаху', await duel(0, 'shieldLearn', 60));
  await snap('18-club-drill');
  await gw(1.2); await talkThrough(); await waitState('play', 3);
  await tp(57, 40, E); await hold('KeyW', 0.8);
  check('картка 13: Панас Відсіч', await hasCard(13));
  // замкнений манекен не карає, лише пояснює
  await tp(57, 40, E); await cast('Мідний учень');
  check('Мідний учень спершу дрімає', !(await g(() => window.__g.foes[2].active)));
  // 1. Солом'яний манекен
  await tp(57, 37, E); await cast('Солом’яний манекен');
  check('виклик приймається', await g(() => window.__g.foes[1].active));
  await gw(2.0); await snap('19-duel');
  check('перемога над Солом’яним манекеном', await duel(1, 'duel1'));
  // 2. Мідний учень
  await gw(1.5); await tp(57, 40, E); await cast('Мідний учень');
  check('перемога над Мідним учнем', await duel(2, 'duel2'));
  await gw(1.5); await tp(60, 42, N); await hold('KeyW', 0.4);
  check('картка 14: Мідний учень', await hasCard(14));
  // відхід посеред дуелі: пауза, рахунок на місці
  await tp(57, 43, E); await cast('Срібний вартовий'); await gw(0.5);
  await g(() => { window.__g.foes[3].touches = 2; });
  await tp(53, 40, W); await gw(0.5);
  await tp(36, 16, W); await gw(0.6);
  check('відхід ставить дуель на паузу', !(await g(() => window.__g.foes[3].active)) && (await g(() => window.__g.foes[3].touches)) === 2);
  await tp(57, 43, E); await cast('Срібний вартовий');
  check('після паузи рахунок той самий', (await g(() => window.__g.foes[3].touches)) === 2);
  check('перемога над Срібним вартовим', await duel(3, 'duel3'));
  check('майстер каже фінальне слово', await waitState('talk', 8));
  await snap('20-club-cup');
  await talkThrough(); await waitState('play', 3);
  await tp(66, 40, E); await gw(1.5); await hold('KeyW', 0.5);
  check('картка 15: кубок клубу', await hasCard(15));
  await tp(53, 40, W); await cast('До коридору'); await waitState('play', 5); await gw(0.5);
  check('двері клубу повертають до коридору', (await zoneNow()) === 9);
}


// ---------- «Щит» у старому замку: три кам'яні маски ----------
async function masks() {
  // поки маска не відповіла, Іскра її не бере; Щит повертає її закляття
  for (const [k, cx, cz, yaw] of [[4, 8, 9, E], [5, 10, 25, E], [6, 31, 21, N]]) {
    await tp(cx, cz, yaw); await gw(0.4);
    check('маска ' + (k - 3) + ' прокинулась', await g(k => window.__g.foes[k].active, k));
    check('маску ' + (k - 3) + ' розбито Щитом', await duel(k, 'mask' + (k - 4), 40));
    await gw(1.6);
  }
  await snap('21-mask');
  await tp(31, 21, N); await hold('KeyW', 0.3);
  check('картка 16: маска комори', await hasCard(16));
  await gw(1.5); await tp(20, 17, S); await hold('KeyW', 0.75);
  check('картка 17: усі маски замовкли', await hasCard(17));
}


// ---------- Оранжерея: співочі квіти й латаття ----------
const FL = { 'Біла квітка': [8, 41], 'Жовта квітка': [9, 43], 'Рожева квітка': [11, 44], 'Синя квітка': [13, 43], 'Фіалкова квітка': [14, 41] };
const FLN = Object.keys(FL);
/** Стати в (11, 39) обличчям до квітки й торкнути її Іскрою. */
const hitFlower = async k => { const [cx, cz] = FL[FLN[k]], yaw = Math.atan2(cx - 11, cz - 39); await tp(11, 39, yaw); await cast(FLN[k]); };
async function garden() {
  await tp(6, 26, S); await cast('Оранжерея'); await waitState('play', 5); await gw(0.5);
  check('герой в Оранжереї', (await zoneNow()) === 18);
  await snap('22-greenhouse');
  await hitFlower(0);
  check('квітка без пісні лише підказує', !(await has('song1')));
  const songs = [[0, 2, 4], [4, 2, 3, 1], [0, 1, 2, 4, 3]];
  await tp(11, 39, N); await cast('Співоча квітка'); await gw(0.7 + 3 * 0.62 + 0.4);
  await hitFlower(1);                                      // хибна нота: квітка хихикає й співає знову
  check('хибна нота нічого не забирає', !(await has('song1')));
  await gw(1.3 + 3 * 0.62 + 0.5);
  for (let r = 0; r < 3; r++) {
    for (const k of songs[r]) await hitFlower(k);
    check('куплет ' + (r + 1) + ' заспівано', await has('song' + (r + 1)));
    if (r < 2) await gw(2.4 + songs[r + 1].length * 0.62 + 0.5);
  }
  await gw(1.5); await tp(11, 39, S); await hold('KeyW', 0.3);
  check('картка 18: співоча квітка', await hasCard(18));
  // ставок: без Сяйва не пройти, з ним латаття тримає
  await orbOff(); await tp(14, 41, E); await hold('KeyW', 0.6);
  check('у ставок не можна ступити', (await hx()) < 30, 'x=' + (await hx()).toFixed(1));
  await orbOn(); await snap('23-lilies'); await hold('KeyW', 2.2);
  check('картка 19: острів на ставку', await hasCard(19));
  await tp(6, 38, N); await cast('До дворика'); await waitState('play', 5); await gw(0.5);
  check('двері оранжереї ведуть у дворик', (await zoneNow()) === 5);
}


// ---------- Дзеркало вбрань ----------
async function wardrobe() {
  const sp = await g(() => window.__g.S.sparks);
  check('іскор вистачає на друге вбрання', sp >= 30, 'іскор: ' + sp);
  await tp(16, 15, W); await cast('Дзеркало вбрань');
  check('дзеркало вдягає новий плащ', (await g(() => window.__g.S.outfit)) === 1 && (await g(() => window.__g.heroParts.cloakM.color.getHex())) === 0x7a2a3a);
  await snap('25-wardrobe');
}


// ---------- Обсерваторія: карти в Сяйві, сузір'я з зоряних каменів, телескоп ----------
/** Стати на дві клітинки ближче до телескопа від зорі k, обличчям до неї, і торкнути Іскрою. */
const hitStar = async k => { const st = await g(k => { const s = window.__g.stars[k]; return [s.cx, s.cz, s.name]; }, k);
  const dx = st[0] - 38, dz = st[1] - 42, L = Math.hypot(dx, dz), sx = Math.round(st[0] - dx / L * 2), sz = Math.round(st[1] - dz / L * 2);
  await tp(sx, sz, Math.atan2(st[0] - sx, st[1] - sz)); await cast(st[2]); };
/** До Сяйва: обсерваторія прямо каже, що карти читає лише Сяйво, і камені не мовчать. */
async function observatoryEarly() {
  await tp(24, 11, E); await cast('Обсерваторія'); await waitState('play', 5); await page.waitForTimeout(1400);
  check('без Сяйва обсерваторія попереджає на вході', /лише в Сяйві/.test(await page.textContent('#toast')));
  await hitStar(3);
  check('без Сяйва камінь пояснює, чому нічого не виходить', /лише в Сяйві/.test(await page.textContent('#toast')) && !(await has('star1')));
  await tp(32, 42, W); await cast('До галереї'); await waitState('play', 5); await gw(0.5);
}
async function observatory() {
  await tp(24, 11, E); await cast('Обсерваторія'); await waitState('play', 5); await gw(0.5);
  check('герой в Обсерваторії', (await zoneNow()) === 19);
  await tp(38, 39, N); await orbOn(); await tp(44, 42, E); await gw(0.3); await tp(38, 46, S); await gw(0.3);
  check('Сяйво проявило три карти', (await has('lite:ch1')) && (await has('lite:ch2')) && (await has('lite:ch3')));
  await tp(38, 39, N); await gw(1.2); await snap('26-chart');
  check('сім каменів мають сім різних кольорів', (await g(() => new Set(window.__g.stars.map(s => s.col.getHex())).size)) === 7);
  await hitStar(3);
  check('хибна зоря нічого не забирає', !(await has('star1')));
  check('хибна зоря підказує про зорю в колі', /обведена колом/.test(await page.textContent('#toast')));
  const seqs = [[0, 3, 5, 1], [6, 2, 4, 1, 5], [2, 0, 4, 6, 3, 5]];
  for (let c = 0; c < 3; c++) { for (const [i, k] of seqs[c].entries()) { await hitStar(k);
      if (c === 0 && i === 1) check('камінь показує поступ «2 з 4»', /Ключ.*2 з 4/.test(await page.textContent('#toast'))); }
    check('сузір’я ' + (c + 1) + ' засвітилось', await has('star' + (c + 1)));
    if (c === 0) check('після першого сузір’я гра каже, де ще дві карти', /Ще два/.test(await page.textContent('#toast')));
    await gw(1.0); }
  await gw(1.8); await tp(38, 45, N); await snap('27-sky'); await grabCard(20, 38, 44);
  check('картка 20: три сузір’я', await hasCard(20));
  await tp(38, 44, N); await cast('Телескоп'); await gw(2.5);
  await grabCard(21, 38, 40);
  check('картка 21: зорепад', await hasCard(21));
  await tp(32, 42, W); await cast('До галереї'); await waitState('play', 5); await gw(0.5);
  check('двері обсерваторії ведуть на галерею', (await zoneNow()) === 3);
}


// ---------- Зимова ніч: ялинка, сніг і сім паперових зірочок ----------
async function winter() {
  await tp(7, 25, W); await gw(0.6);
  check('у дворику падає сніг', await g(() => window.__g.snowOn()));
  await cast('Ялинка'); await gw(1.5);
  check('ялинка засвітилась', await has('xmasTree'));
  await snap('29-tree');
  await orbOff();
  await tp(37, 10, N); await gw(0.5);
  check('схована зірочка без світла не дається', !(await has('ps4')));
  for (const [cx, cz, hidden] of [[16, 19, 0], [9, 12, 0], [8, 15, 0], [36, 21, 0], [37, 10, 1], [10, 27, 1], [27, 12, 1]]) {
    await tp(cx, cz, N); if (hidden) await orbOn(); await gw(0.6);
  }
  check('усі сім паперових зірочок', await has('psAll'));
  await grabCard(22, 6, 26);
  check('картка 22: під ялинкою', await hasCard(22));
}


// ---------- Лисичка-вогник Жарівка ----------
async function foxFriend() {
  await tp(6, 26, S); await cast('Оранжерея'); await waitState('play', 5); await gw(0.5);
  await tp(5, 44, Math.atan2(-4, 2)); await cast('Сонна лисичка');
  check('лисичка прокидається', await waitState('talk', 6)); await talkThrough(); await waitState('play', 3);
  check('Жарівка йде з тобою', await g(() => window.__g.fox.awake));
  await tp(10, 40, E); await hold('KeyW', 1.2); await gw(2.5);
  const d = await g(() => Math.hypot(window.__g.fox.x - window.__g.hero.x, window.__g.fox.z - window.__g.hero.z));
  check('Жарівка тримається поруч', d < 3, 'd=' + d.toFixed(1));
  // нюх: тестова схованка за півтора метра від учня
  await g(() => { const G = window.__g; window.__sutinFox.add({ id: '__t', x: G.hero.x + 1.5, z: G.hero.z, y: G.hero.y }); });
  await gw(1.2);
  check('Жарівка чує схованку поруч', (await g(() => window.__sutinFox.target)) === '__t', String(await g(() => window.__sutinFox.target)));
  check('Жарівка пам’ятає, що вже чула', (await g(() => window.__sutinFox.seen)).includes('__t'));
  await g(() => window.__g.setPaused(true)); await page.waitForTimeout(300);
  check('у меню паузи є перемикач нюху', await page.isVisible('#mFox'));
  await page.click('#mFox'); await page.waitForTimeout(200);
  check('нюх вимикається', !(await g(() => window.__sutinFox.on)) && /вимкнено|off/.test(await page.textContent('#mFoxV')));
  await g(() => window.__g.setPaused(false)); await gw(0.8);
  check('без нюху Жарівка нічого не показує', (await g(() => window.__sutinFox.target)) === null);
  await g(() => window.__g.setPaused(true)); await page.waitForTimeout(200);
  await page.click('#mFox'); await page.waitForTimeout(200);
  check('нюх вмикається знову', await g(() => window.__sutinFox.on));
  await g(() => { window.__g.setPaused(false); window.__sutinFox.clear(); }); await gw(0.5);
  const fp = await g(() => [window.__g.fox.x, window.__g.fox.z, window.__g.hero.x, window.__g.hero.z]);
  await g(y => { const G = window.__g; G.hero.yaw = y; G.cam.yaw = y; }, Math.atan2(fp[0] - fp[2], fp[1] - fp[3])); await gw(0.4);
  await snap('31-fox'); await cast('Жарівка');
  await tp(6, 38, N); await cast('До дворика'); await waitState('play', 5); await gw(0.5);
}


// ---------- Кухня: глечики з фарбами й три казанки ----------
const JAR = { R: ['Червоний глечик', 85], B: ['Синій глечик', 88], Y: ['Жовтий глечик', 91] };
const paint = async (col, potCx) => { const [name, jx] = JAR[col]; await tp(potCx, 22, Math.atan2((jx - potCx) * 2, -12.3)); await cast(name); await gw(0.6); };
async function kitchen() {
  await tp(36, 23, E); await cast('Кухня'); await waitState('play', 5); await gw(0.5);
  check('герой на Кухні', (await zoneNow()) === 20);
  await paint('R', 85); await paint('Y', 85); await gw(0.8);
  check('не та страва нічого не забирає', !(await has('dish1')));
  for (const [cx, a, b, id] of [[85, 'B', 'R', 'dish1'], [88, 'B', 'Y', 'dish2'], [91, 'R', 'Y', 'dish3']]) {
    await paint(a, cx); await paint(b, cx); await gw(0.4);
    check('страва ' + id + ' готова', await has(id));
  }
  await snap('32-kitchen');
  if (shots) { await tp(91, 21, E); await snap('32b-kitchen-hearth'); }   // камін: у відкритій топці видно вогонь
  await grabCard(23, 88, 21);
  check('картка 23: Кухня', await hasCard(23));
  await tp(83, 21, W); await cast('До комори'); await waitState('play', 5); await gw(0.5);
  check('двері кухні ведуть у комору', (await zoneNow()) === 7);
}

// ---------- Зала променів: ліхтар, дзеркала й кристали ----------
const mirrorS = () => g(() => window.__g.beam.mirrors.map(m => m.s).join(''));
async function beamHall() {
  await tp(93, 18, E); await cast('Зала променів'); await waitState('play', 5); await gw(0.5);
  check('герой у Залі променів', (await zoneNow()) === 21);
  const s0 = await mirrorS(); await tp(77, 38, E); await cast('Дзеркало'); await gw(0.4);
  check('дзеркало крутиться й без світла', (await mirrorS()) !== s0);
  await tp(77, 38, E); await cast('Дзеркало'); await gw(0.4);
  await tp(76, 35, W); await cast('Мідний ліхтар'); await gw(0.4);
  check('ліхтар дає промінь', await g(() => window.__g.beam.on && window.__g.beam.group.children.length >= 4));
  check('промінь спершу б’є в стіну, а не в кристал', !(await has('beam1')) && !(await has('beam2')) && !(await has('beam3')));
  for (const [cx, cz, id] of [[78, 38, 'beam2'], [82, 38, 'beam3'], [78, 35, null], [78, 32, null], [82, 32, 'beam1']]) {
    await tp(cx - 1, cz, E); await cast('Дзеркало'); await gw(0.5);
    if (id) check('кристал ' + id + ' спалахнув', await has(id));
  }
  await snap('33-beam');
  await grabCard(24, 80, 35);
  check('картка 24: Зала променів', await hasCard(24));
  await tp(75, 39, W); await cast('До кухні'); await waitState('play', 5); await gw(0.5);
  check('двері зали ведуть на кухню', (await zoneNow()) === 20);
}

// ---------- Тиха заводь: паперові човники ----------
const boatAt = name => g(n => { const b = window.__g.boats.find(o => o.name === n); return [b.cx, b.cz]; }, name);
const pushFrom = async (cx, cz, name) => { const [bx, bz] = await boatAt(name); await tp(cx, cz, Math.atan2(bx - cx, bz - cz)); await cast(name); await gw(2.2); };
async function backwater() {
  await tp(85, 39, E); await cast('Тиха заводь'); await waitState('play', 5); await gw(0.5);
  check('герой у Тихій заводі', (await zoneNow()) === 23);
  await pushFrom(91, 40, 'Червоний човник');
  check('човник пливе від героя до берега', (await boatAt('Червоний човник')).join() === '96,38', (await boatAt('Червоний човник')).join());
  await pushFrom(91, 38, 'Червоний човник');
  check('у берег човник не пливе, але відповідає', (await boatAt('Червоний човник')).join() === '96,38', (await boatAt('Червоний човник')).join());
  await pushFrom(97, 38, 'Червоний човник');
  check('човник пливе назад через усю заводь', (await boatAt('Червоний човник')).join() === '92,38', (await boatAt('Червоний човник')).join());
  await pushFrom(94, 43, 'Золотий човник'); check('золотий човник удома', await has('boat1'));
  await pushFrom(91, 36, 'Синій човник'); await pushFrom(91, 32, 'Синій човник'); check('синій човник удома', await has('boat2'));
  await pushFrom(91, 36, 'Червоний човник'); check('червоний човник удома', await has('boat3'));
  await snap('36-boats');
  await grabCard(26, 91, 37);
  check('картка 26: Тиха заводь', await hasCard(26));
  await tp(90, 40, W); await cast('До Зали променів'); await waitState('play', 5); await gw(0.5);
  check('двері заводі ведуть у Залу променів', (await zoneNow()) === 21);
}

// ---------- Портретна зала: шість сонних портретів ----------
async function portraits() {
  await tp(24, 17, E); await cast('Портретна зала'); await waitState('play', 5); await gw(0.5);
  check('герой у Портретній залі', (await zoneNow()) === 22);
  const P6 = [['Орина Сутінкова', 78, 2], ['Савка Дзвонар', 82, 2], ["Мар'яна Зореока", 86, 2], ['Панас Відсіч', 78, 10], ['Христя Галушка', 82, 10], ['Килина Росинка', 86, 10]];
  for (const [name, cx, cz] of P6) {
    await tp(cx, cz === 2 ? 4 : 8, cz === 2 ? N : S); await cast(name);
    check(name + ' прокидається й говорить', await waitState('talk', 4)); await talkThrough(); await waitState('play', 3);
  }
  check('усі шість портретів не сплять', await has('pt0') && await has('pt5'));
  await tp(82, 8, S); await cast('Христя Галушка'); check('портрет говорить і вдруге', await waitState('talk', 3)); await gw(1.5);
  check('похвала знає про кухню', /Усі три страви/.test(await page.textContent('#talk')), await page.textContent('#talk'));
  await snap('34-portraits'); await talkThrough(); await waitState('play', 3);
  await grabCard(25, 82, 6);
  check('картка 25: Портретна зала', await hasCard(25));
  await tp(77, 6, W); await cast('До холу'); await waitState('play', 5); await gw(0.5);
  check('двері зали ведуть у хол', (await zoneNow()) === 2);
}

// ---------- Мильня: бульбашки ----------
async function soapRoom() {
  await tp(87, 8, E); await cast('Мильня'); await waitState('play', 5); await gw(0.5);
  check('герой у Мильні', (await zoneNow()) === 24);
  await tp(95, 6, E); await gw(1.5);
  for (let i = 0; i < 160 && (await g(() => window.__g.soap.pops)) < 30; i++) {
    const ok = await g(() => { const G = window.__g, bs = G.soap.list.filter(b => b.m.visible && b.y < 3.2); if (!bs.length) return false;
      const b = bs.sort((a, c) => Math.hypot(a.m.position.x - G.hero.x, a.m.position.z - G.hero.z) - Math.hypot(c.m.position.x - G.hero.x, c.m.position.z - G.hero.z))[0];
      const y = Math.atan2(b.m.position.x - G.hero.x, b.m.position.z - G.hero.z); G.hero.yaw = y; G.cam.yaw = y; G.hero.cool = 0; return true; });
    if (!ok) { await gw(0.3); continue; }
    await gw(0.1);
    if (/бульбашка/i.test(await g(() => (window.__g.target && window.__g.target.name) || ''))) await page.keyboard.press('Space');
    await gw(0.35);
  }
  check('тридцять бульбашок лопнуло', await has('bub30'), String(await g(() => window.__g.soap.pops)));
  await snap('37-soap');
  await grabCard(27, 95, 7);
  check('картка 27: Мильня', await hasCard(27));
  await tp(92, 8, W); await cast('До Портретної зали'); await waitState('play', 5); await gw(0.5);
  check('двері Мильні ведуть у Портретну залу', (await zoneNow()) === 22);
}

// ---------- Музична кімната: дзвіночки й нотна табличка ----------
const NOTE = ['До', 'Ре', 'Мі', 'Фа', 'Соль', 'Ля', 'Сі'];
const chime = async k => { await tp(42 + k, 23, N); await cast('Дзвіночок «' + NOTE[k] + '»'); };
async function musicRoom() {
  await tp(36, 20, E); await cast('Музична кімната'); await waitState('play', 5); await gw(0.5);
  check('герой у Музичній кімнаті', (await zoneNow()) === 25);
  for (const k of [0, 2, 6]) await chime(k);
  check('фальшива нота нічого не забирає', !(await has('tune1')));
  for (const k of [0, 2, 4]) await chime(k);
  check('табличка бачить, скільки вже зіграно', (await g(() => window.__g.music.match)) === 3);
  for (const k of [2, 0]) await chime(k);
  check('перша мелодія', await has('tune1'));
  for (const k of [4, 4, 5, 4, 2, 0]) await chime(k);
  check('друга мелодія', await has('tune2'));
  for (const k of [6, 5, 4, 2, 4, 5, 6]) await chime(k);
  check('третя мелодія', await has('tune3'));
  await snap('38-music');
  await grabCard(28, 45, 24);
  check('картка 28: Музична кімната', await hasCard(28));
  await tp(42, 25, W); await cast('До комори'); await waitState('play', 5); await gw(0.5);
  check('двері музичної кімнати ведуть у комору', (await zoneNow()) === 7);
}

// ---------- Бюро знахідок: шість загублених речей ----------
async function lostFound() {
  await tp(18, 17, W); await cast('Хома Знахідько');
  check('Хома вітається', await waitState('talk', 4)); await talkThrough(); await waitState('play', 3);
  for (const [cx, cz] of [[86, 19], [47, 27], [44, 46]]) { await tp(cx, cz, N); await gw(0.4); }
  check('речі підбираються ходою', await has('lost0') && await has('lost2'));
  await tp(18, 17, W); await cast('Хома Знахідько'); await waitState('talk', 4); await talkThrough(); await waitState('play', 3);
  check('Хома приймає принесене', await has('ret0') && await has('ret2') && !(await has('ret3')));
  for (const [cx, cz] of [[3, 38], [97, 44], [87, 9]]) { await tp(cx, cz, N); await gw(0.4); }
  await tp(18, 17, W); await cast('Хома Знахідько'); await waitState('talk', 4); await gw(1); await snap('39-lost'); await talkThrough(); await waitState('play', 3);
  check('усі шість речей удома', await has('ret5'));
  await grabCard(29, 17, 17);
  check('картка 29: Бюро знахідок', await hasCard(29));
}

// ---------- Казки замку: п'ять книжок на підставках ----------
async function tales() {
  const T5 = [[6, 13, S], [11, 21, E], [35, 20, N], [10, 45, S], [9, 6, N]];
  for (const [cx, cz, yaw] of T5) {
    await tp(cx, cz, yaw); await cast('Книжка казок');
    check('казка відкривається біля ' + cx + ',' + cz, await waitState('talk', 4)); await talkThrough(); await waitState('play', 3);
  }
  await waitCard(30); check('п’ять казок прочитано', await has('talesAll'));
  await grabCard(30, 6, 12);
  check('картка 30: Казки замку', await hasCard(30));
}

// ---------- Пекарня: піч і три хліби ----------
const bakeT = () => g(() => window.__g.bake.t);
const waitBake = async (lo) => { for (let i = 0; i < 200 && (await bakeT()) < lo; i++) await gw(0.1); };
async function bakery() {
  await tp(83, 18, W); await cast('Пекарня'); await waitState('play', 5); await gw(0.5);
  check('герой у Пекарні', (await zoneNow()) === 26);
  await tp(76, 21, W); await cast('Піч');
  check('хліб у печі', await g(() => window.__g.bake.on));
  await page.keyboard.press('Space'); await gw(0.6);
  check('зарано дістати нічого не забирає', await g(() => window.__g.bake.on));
  await waitBake(7); await page.keyboard.press('Space'); await gw(0.6);
  check('підгорілий хліб лише жарт', !(await has('bread1')) && !(await g(() => window.__g.bake.on)));
  for (const id of ['bread1', 'bread2', 'bread3']) {
    await cast('Піч'); await waitBake(5.2); await page.keyboard.press('Space'); await gw(0.6);
    check('ідеальний хліб ' + id, await has(id));
  }
  await snap('40-bakery');
  await grabCard(31, 77, 26);
  check('картка 31: Пекарня', await hasCard(31));
  await tp(78, 18, E); await cast('До кухні'); await waitState('play', 5); await gw(0.5);
  check('двері пекарні ведуть на кухню', (await zoneNow()) === 20);
}

// ---------- Хованки з Жарівкою в дворику ----------
const HIDE = [[4, 19], [10, 19], [12, 23], [3, 22], [9, 27]];
const STAND = [[4, 20, N], [10, 20, N], [11, 23, E], [4, 22, W], [9, 26, S]];
const bushAt = async k => { const [cx, cz, yaw] = STAND[k]; await tp(cx, cz, yaw); await cast('Кущ'); };
async function hideSeek() {
  await tp(8, 20, N); await cast('Кошик Жарівки');
  check('Жарівка ховається', await g(() => window.__g.fox.hiding && window.__g.hide.spot >= 0));
  for (let r = 1; r <= 3; r++) {
    if (r > 1) { await tp(8, 20, N); await cast('Кошик Жарівки'); }
    const spot = await g(() => window.__g.hide.spot);
    if (r === 1) { await bushAt((spot + 1) % 5); check('хибний кущ нічого не забирає', await g(() => window.__g.fox.hiding)); }
    await bushAt(spot); check('Жарівку знайдено, раунд ' + r, await has('hide' + r));
    if (r === 3) await snap('41-hide');
  }
  await waitCard(32); await grabCard(32, 8, 21);
  check('картка 32: Хованки', await hasCard(32));
}

// ---------- Сніговик Пухтій: три кучугури в дворику ----------
async function snowman() {
  const n = await g(() => window.__sutinNight.snowCard);   // номер картки береться з гри: це перша вільна після всіх інших
  await tp(7, 21, W); await cast('Кучугура'); await gw(1.8);
  check('кучугура скачалась у кулю', await has('snow0'));
  await tp(10, 22, S); await cast('Кучугура'); await gw(1.8);
  await tp(6, 25, E); await cast('Кучугура'); await gw(1.8);
  for (let i = 0; i < 60 && !(await has('snowAll')); i++) await page.waitForTimeout(100);   // сніговик оживає за setTimeout
  check('сніговик Пухтій ожив', await has('snowAll'));
  check('сніговик зліплений із трьох куль', await g(() => window.__sutinNight.snowman.parts.length === 3));
  await tp(6, 21, S); await snap('60-snowman'); await cast('Сніговик Пухтій');
  await grabCard(n, 7, 25);
  check('картка ' + n + ': сніговик Пухтій', await hasCard(n));
}

// ---------- Ковзанка: лід і вісім сніжинок ----------
async function rink() {
  await tp(11, 26, S); await cast('Ковзанка'); await waitState('play', 5); await gw(0.5);
  check('герой на Ковзанці', (await zoneNow()) === 27);
  await tp(17, 32, E); await hold('KeyW', 0.6);
  const x0 = await g(() => window.__g.hero.x); await gw(0.5); const x1 = await g(() => window.__g.hero.x);
  check('на льоду герой котиться й без клавіші', x1 - x0 > 0.3, 'dx=' + (x1 - x0).toFixed(2));
  for (const [cx, cz] of [[18, 30], [22, 31], [26, 30], [27, 33], [24, 34], [20, 33], [17, 34], [22, 32]]) { await tp(cx, cz, E); await gw(0.3); }
  check('вісім сніжинок', await has('flake7') && await has('flake0'));
  await snap('42-rink');
  await waitCard(33); await grabCard(33, 15, 33);
  check('картка 33: Ковзанка', await hasCard(33));
  await tp(15, 30, N); await cast('До дворика'); await waitState('play', 5); await gw(0.5);
  check('двері ковзанки ведуть у дворик', (await zoneNow()) === 5);
}

// ---------- Годинникова вежа: колеса й розклад ----------
const clk = () => g(() => [window.__g.clk.h, window.__g.clk.m]);
const turnTo = async (h, m) => {
  for (let i = 0; i < 12 && (await clk())[0] !== h; i++) { await tp(36, 31, E); await cast('Велике колесо'); }
  for (let i = 0; i < 4 && (await clk())[1] !== m; i++) { await tp(36, 35, E); await cast('Мале колесо'); }
  await gw(0.8);
};
async function clockTower() {
  await tp(27, 33, E); await cast('Годинникова вежа'); await waitState('play', 5); await gw(0.5);
  check('герой у Годинниковій вежі', (await zoneNow()) === 28);
  await tp(36, 31, E); await cast('Велике колесо');
  check('велике колесо крутить години', (await clk()).join(':') === '10:30', (await clk()).join(':'));
  await turnTo(12, 0); check('обід вибито', await has('clock1'));
  await turnTo(5, 45); check('вечірній чай вибито', await has('clock2'));
  await turnTo(9, 15); check('колискову вибито', await has('clock3'));
  await snap('43-clock');
  await grabCard(34, 35, 33);
  check('картка 34: Годинникова вежа', await hasCard(34));
  await tp(32, 33, W); await cast('До ковзанки'); await waitState('play', 5); await gw(0.5);
  check('двері вежі ведуть на ковзанку', (await zoneNow()) === 27);
}

// ---------- Нутро вежі: стрибки по виступах угору ----------
async function towerClimb() {
  await tp(35, 31, N); await cast('Двері нагору'); await waitState('play', 5); await gw(0.5);
  check('герой у нутрі вежі', (await zoneNow()) === 41);
  await tp(91, 68, W);
  check('поруч із першим виступом немає цілі', !(await g(() => window.__g.target)));
  await page.keyboard.down('KeyW'); await page.keyboard.press('Space'); await gw(0.15);
  check('пробіл без цілі стрибає', await g(() => window.__g.hero.air && window.__g.hero.vy > 0));
  await gw(0.9); await page.keyboard.up('KeyW'); await gw(0.4);
  const h1 = await g(() => { const G = window.__g; return { y: G.hero.y, cx: Math.floor(G.hero.x / 2), air: G.hero.air }; });
  check('стрибок виносить на перший виступ', !h1.air && h1.y > 0.8 && h1.cx === 90, JSON.stringify(h1));
  const TWR = [[89, 68], [88, 68], [88, 67], [88, 66], [88, 64], [88, 63], [88, 61], [88, 60], [89, 60], [91, 60], [92, 60], [95, 60], [96, 60], [96, 61], [96, 63], [96, 64], [96, 65]];
  for (const [cx, cz] of TWR) { await tp(cx, cz, N); await gw(0.15); }
  check('шестерні на виступах світяться', await has('twr1') && await has('twr2') && await has('twr3') && await has('twrTop'));
  await snap('44-tower-top');
  await grabCard(44, 96, 66);
  check('картка 44: вершина вежі', await hasCard(44));
  await tp(92, 66, N); await gw(0.3);
  check('герой знову внизу', (await g(() => window.__g.hero.y)) < 0.5);
  await cast('Дзвоник-підйомник'); await page.waitForTimeout(600); await waitState('play', 5); await gw(0.5);
  check('дзвоник піднімає до засвіченої шестерні', (await g(() => window.__g.hero.y)) > 15);
  await tp(94, 67, S); await cast('До годинника'); await waitState('play', 5); await gw(0.5);
  check('двері з вежі ведуть до годинника', (await zoneNow()) === 28);
}

// ---------- Майстерня ящиків: Левітація, плити й сходинки з ящиків ----------
async function crateWorkshop() {
  await tp(58, 5, N); await cast('Книга левітації'); await talkThrough(); await gw(0.5);
  check('закляття «Левітація» вивчено', await has('levLearn'));
  await tp(53, 5, N); await cast('Майстерня ящиків'); await waitState('play', 5); await gw(0.5);
  check('герой у Майстерні ящиків', (await zoneNow()) === 42);
  const v = async () => { await page.keyboard.press('KeyV'); await gw(0.35); };
  const held = () => g(() => window.__g.lev.held);
  const hAt = (cx, cz) => g(([cx, cz]) => window.__g.baseH[window.__g.idx(cx, cz)], [cx, cz]);
  await tp(67, 50, W); await v(); check('V піднімає ящик', (await held()) === 0);
  await tp(69, 50, E); await v(); check('ящик на першій плиті', (await held()) === -1 && (await hAt(70, 50)) === 1 && await has('lev1'));
  await tp(67, 54, W); await v(); await tp(69, 54, E); await v(); check('ящик на другій плиті', await has('lev2'));
  await tp(70, 52, W); await v(); await tp(71, 53, E); await v(); check('ящик на третій плиті', await has('lev3'));
  for (let i = 0; i < 30 && !(await has('levAll')); i++) await page.waitForTimeout(100);
  check('три плити дають картку на полиці', await has('levAll'));
  await tp(70, 53, S); await v(); await tp(71, 51, N); await v();
  await tp(72, 52, S); await v(); await tp(72, 51, N); await v();
  await tp(69, 50, E); await v(); await tp(72, 51, N); await v();
  const steps = [await hAt(71, 50), await hAt(72, 50), await hAt(70, 50)];
  check('сходинки з ящиків: 1 і 2 метри', steps.join(',') === '1,2,0', steps.join(','));
  check('плити пам’ятають, хоч ящики й забрано', await has('lev1') && await has('lev2') && await has('lev3'));
  await tp(70, 50, E);
  for (const want of [1, 2, 3]) {
    await page.keyboard.down('KeyW'); await page.keyboard.press('Space'); await gw(0.9); await page.keyboard.up('KeyW'); await gw(0.3);
    const y = await g(() => window.__g.hero.y);
    check('стрибок на висоту ' + want + ' м', Math.abs(y - want) < 0.2, 'y=' + y.toFixed(2));
  }
  await snap('45-crates');
  await grabCard(45, 74, 49);
  check('картка 45: Майстерня ящиків', await hasCard(45));
  await tp(65, 52, W); await cast('До класу'); await waitState('play', 5); await gw(0.5);
  check('двері майстерні ведуть у клас', (await zoneNow()) === 10);
}

// ---------- Мітла над Місячним озером: десять кілець ----------
async function broomLake() {
  await tp(41, 71, N); await cast('Мітла'); await gw(0.6);
  check('Іскра в мітлу піднімає в повітря', await g(() => window.__g.broom.on && window.__g.hero.y > 0.3));
  await page.keyboard.press('Space'); await page.waitForTimeout(900); await waitState('play', 5); await gw(0.3);
  check('пробіл у польоті повертає на землю', await g(() => !window.__g.broom.on && window.__g.hero.y < 0.3));
  await tp(41, 71, N); await cast('Мітла');
  for (let i = 0; i < 900 && !(await has('broomDone')); i++) {
    await g(() => { const G = window.__g, R = G.RINGS[G.broom.k]; if (R && G.broom.on) { G.hero.yaw = Math.atan2(R.x - G.hero.x, R.z - G.hero.z); } });
    if (i === 40) await snap('46-broom');
    await page.waitForTimeout(40);
  }
  check('десять кілець пролетіли', await has('broomDone'), 'кілець: ' + await g(() => window.__g.broom.k));
  check('найкращий час збережено', await g(() => window.__g.S.broom > 0));
  await page.waitForTimeout(1600); await waitState('play', 5); await gw(0.3);
  check('після кола герой на березі', await g(() => !window.__g.broom.on && window.__g.hero.y > -0.2));
  await grabCard(46, 43, 70);
  check('картка 46: Мітла над озером', await hasCard(46));
}

async function lanternHall() {
  await tp(43, 19, N); await cast('Зала ліхтариків'); await waitState('play', 5); await gw(0.5);
  check('герой у Залі ліхтариків', (await zoneNow()) === 29);
  const lit = () => g(() => window.__g.lampG.on.filter(Boolean).length);
  const press = async k => { const cx = 43 + (k % 3) * 2, cz = 6 + Math.floor(k / 3) * 2; await tp(cx, cz + 1, N);
    const ok = await g(([cx, cz]) => window.__g.target && window.__g.target.cell === window.__g.idx(cx, cz), [cx, cz]);
    check('ціль: ліхтарик ' + k, ok); await cast('Ліхтарик'); };
  const ROUNDS = [[4], [0, 8], [1, 3, 5, 7]];
  for (const [i, ks] of ROUNDS.entries()) {
    for (let t = 0; t < 50 && (await lit()) === 9; t++) await page.waitForTimeout(100);   // новий раунд ставиться за setTimeout
    check('загадка ' + (i + 1) + ' починається з погаслих', (await lit()) < 9);
    if (i === 0) {   // м’якші правила: дзвіночок повертає раунд на початок, після шести спроб один ліхтарик підморгує
      const start = await lit();
      await press(0); check('ліхтарик 0 перемкнув сусідів', (await lit()) !== start);
      await tp(43, 12, W); check('ціль: дзвіночок', await g(() => window.__g.target && window.__g.target.cell === window.__g.idx(42, 12))); await cast('Дзвіночок');
      check('дзвіночок повернув загадку на початок', (await lit()) === start && (await g(() => window.__g.lampG.presses)) === 0);
      for (let n = 0; n < 6; n++) await press(0);
      check('після шести спроб підморгує потрібний ліхтарик', (await g(() => window.__g.lampG.hint)) === 4);
    }
    await press(ks[0]); if (i === 0) check('іскра перемикає ліхтарик і сусідів', (await lit()) === 9 || (await g(() => window.__g.lampG.round)) >= 1);   // на повільній машині нова загадка може встигнути з’явитися
    for (const k of ks.slice(1)) await press(k);
    for (let t = 0; t < 30 && !(await has('lamp' + (i + 1))); t++) await page.waitForTimeout(100);
    check('загадку ' + (i + 1) + ' розгадано', await has('lamp' + (i + 1)));
    if (i === 0) check('підказка гасне, коли загадку розгадано', (await g(() => window.__g.lampG.hint)) === -1);
  }
  await snap('44-lanterns');
  await grabCard(35, 44, 11);
  check('картка 35: Зала ліхтариків', await hasCard(35));
  await tp(43, 12, S); await cast('До Музичної кімнати'); await waitState('play', 5); await gw(0.5);
  check('двері зали ведуть у Музичну кімнату', (await zoneNow()) === 25);
}

async function fireflies() {
  await tp(91, 44, W); await cast('Світлякова галявина'); await waitState('play', 5); await gw(0.5);
  check('герой на Світляковій галявині', (await zoneNow()) === 30);
  const wild = () => g(() => window.__g.ff.list.filter(f => f.st === 0).map(f => [Math.round(f.home.x / 2 - .5), Math.round(f.home.z / 2 - .5)]));
  const ffN = () => g(() => window.__g.ff.n);
  let caught = 0;
  for (let i = 0; i < 20; i++) { const w = await wild(); if (!w.length) break; const [hx, hz] = w[0];
    if (hz + 2 <= 46) await tp(hx, hz + 2, N); else await tp(hx, hz - 2, S);
    const before = w.length; await cast('Світлячок'); if ((await wild()).length < before) caught++; }
  check('усі дванадцять світлячків летять за героєм', caught === 12 && (await g(() => window.__g.ff.followers.length + window.__g.ff.n)) === 12, 'спіймано: ' + caught);
  await tp(72, 44, E); await hold('KeyW', 0.8); await gw(1.2); await snap('45-fireflies');
  for (let i = 0; i < 30 && (await ffN()) < 12; i++) { await tp(79, 43, S); await hold('KeyW', 0.4); await hold('KeyS', 0.6); }
  check('світлячки злетілися в банку', (await ffN()) === 12, 'у банці: ' + (await ffN()));
  for (let t = 0; t < 40 && !(await has('ff3')); t++) await page.waitForTimeout(100);
  check('банка світить: чотири, вісім, дванадцять', (await has('ff1')) && (await has('ff2')) && (await has('ff3')));
  await grabCard(36, 79, 46);
  check('картка 36: Світлякова галявина', await hasCard(36));
  await tp(87, 44, E); await cast('До Тихої заводі'); await waitState('play', 5); await gw(0.5);
  check('двері галявини ведуть у Тиху заводь', (await zoneNow()) === 23);
}

async function potions() {
  await tp(47, 27, S); await cast('Зіллярня'); await waitState('play', 5); await gw(0.5);
  check('герой у Зіллярні', (await zoneNow()) === 40);
  const jar = async (cx, cz, name) => { await tp(44, cz, W); await cast(name); };
  const fx = () => g(() => { const f = window.__g.potion.fx; return { id: f.id, speed: f.speed, scale: f.scale, light: f.light, magnet: f.magnet, rainbow: f.rainbow, giggle: f.giggle }; });
  const brew = async (a, b) => { await jar(42, a[1], a[0]); await jar(42, b[1], b[0]); for (let t = 0; t < 40 && (await g(() => window.__g.potion.busy || window.__g.potion.inCauldron.length > 0)); t++) await page.waitForTimeout(100); await gw(2.2); };
  const M = ['Місячний мох', 31], Nm = ['Сніжна м’ята', 32], J = ['Жар-ягода', 33], R = ['Роса з латаття', 34], Sa = ['Зоряна сіль', 35], F = ['Світлячковий пилок', 36];
  await jar(42, 33, 'Жар-ягода');
  check('порожня баночка підказує, де шукати складник', /Залі жаровень/.test(await page.textContent('#toast')) && (await g(() => window.__g.potion.inCauldron.length)) === 0);
  await brew(M, Nm);
  check('мох і м’ята варять «Легкокрок»', (await has('pot1')) && (await fx()).speed > 1.5);
  check('над героєм видно назву зілля', (await page.isVisible('#potion')) && /Легкокрок/.test(await page.textContent('#potName')));
  await tp(47, 31, S); const z0 = await g(() => window.__g.hero.z); await hold('KeyW', 0.6);
  check('з «Легкокроком» герой біжить швидше', (await g(() => window.__g.hero.z)) - z0 > 3.8, 'пробіг: ' + ((await g(() => window.__g.hero.z)) - z0).toFixed(2));
  for (const [k, cx, cz] of [['J', 35, 10], ['R', 11, 39], ['S', 43, 39], ['F', 82, 44]]) { await tp(cx, cz, N); for (let t = 0; t < 20 && !(await has('ing' + k)); t++) await gw(0.2); }
  check('чотири складники знайдено по замку', (await has('ingJ')) && (await has('ingR')) && (await has('ingS')) && (await has('ingF')));
  await tp(47, 31, S); await gw(0.3);
  await brew(M, J);
  check('чужа пара дає жартівливе зілля гикавки', (await fx()).id === 'hic' && (await fx()).speed === 1);
  await brew(M, F); check('«Пір’їнка» робить героя меншим', (await has('pot2')) && (await fx()).scale < 1);
  await brew(F, R); check('«Світлячкове» дає світло', (await has('pot3')) && (await fx()).light > 0);
  await brew(J, Sa); check('«Іскролов» притягує іскри', (await has('pot4')) && (await fx()).magnet);
  await brew(R, Sa); check('«Веселкове» малює веселку', (await has('pot5')) && (await fx()).rainbow);
  await tp(47, 31, S); await hold('KeyW', 0.5); await snap('46-potions');
  await brew(J, Nm); check('«Сміхотливе» смішить', (await has('pot6')) && (await fx()).giggle);
  await tp(49, 33, N); await cast('Книга зілль'); check('книга рецептів відкривається', (await state()) === 'talk'); await talkThrough();
  await grabCard(37, 46, 35);
  check('картка 37: Зіллярня', await hasCard(37));
  await tp(47, 31, N); await cast('До Музичної кімнати'); await waitState('play', 5); await gw(0.5);
  check('двері Зіллярні ведуть у Музичну кімнату', (await zoneNow()) === 25);
}

async function decorBarrels() {
  const d = await g(() => window.__g.decor);
  check('у кімнатах нові бра, гобелени, килими й люстри', d.sconces > 40 && d.banners > 30 && d.rugs >= 8 && d.chandeliers >= 8 && d.motes > 300, JSON.stringify(d));
  await tp(93, 23, S); const sp0 = await g(() => window.__g.S.sparks);
  await cast('Бочка'); const c1 = await g(() => window.__g.sparkCol);
  check('бочка розлітається від Іскри', await g(() => window.__g.barrels.some(b => b.broken)));
  for (let i = 0; i < 20 && (await g(() => window.__g.S.sparks)) <= sp0; i++) await page.waitForTimeout(100);
  check('перша бочка дає іскру', (await g(() => window.__g.S.sparks)) === sp0 + 1 && (await g(() => window.__g.S.barrels.size)) >= 1);
  await tp(92, 24, S); await cast('Бочка'); const c2 = await g(() => window.__g.sparkCol);
  check('Іскра щоразу іншого кольору', c1 !== c2, c1 + ' / ' + c2);
  await tp(85, 18, W); await gw(32);
  check('розбиті бочки згодом збираються назад', await g(() => !window.__g.barrels.some(b => b.broken)));
}

async function grounds() {
  await tp(20, 19, S); await cast('Головна брама'); await waitState('play', 5); await gw(0.5);
  check('Головна брама веде в нічний сад', (await zoneNow()) === 31);
  await tp(40, 62, N); await cast('Кам’яна сова'); await waitState('talk', 5); await talkThrough(); await gw(0.5);
  check('сова Ухна знайомиться', await has('owl'));
  await tp(46, 66, N); await cast('Фонтан');
  check('фонтан приймає бажання', await has('wish'));
  for (const [cx, cz, fx, fz, yaw] of [[38, 59, 38, 61, N], [54, 59, 54, 61, N], [38, 67, 38, 65, S], [54, 67, 54, 65, S], [43, 66, 43, 64, S], [50, 61, 50, 63, N]]) {
    await tp(fx, fz, yaw); await cast('Садовий ліхтар'); }
  for (let t = 0; t < 30 && !(await has('glampAll')); t++) await page.waitForTimeout(100);
  check('усі шість садових ліхтарів світять', await has('glampAll'));
  await snap('46-garden');
  await tp(52, 64, S); await cast('Лавка');
  check('на лавці можна перепочити', await has('bench0'));

  // лабіринт: живоплоти не пускають і не дають цілитись крізь себе
  await tp(29, 64, W); await hold('KeyW', 1.2);
  check('герой у лабіринті', (await zoneNow()) === 32);
  check('живопліт стоїть стіною', await g(() => { const G = window.__g; return (G.solid[G.idx(6, 57)] & 1) === 1; }));
  const buns = await g(() => window.__g.bunnies.map(b => b.from));
  check('у лабіринті четверо зайчиків', buns.length === 4);
  for (const [k, [fx, fz, yaw]] of buns.entries()) { await tp(fx, fz, yaw); await cast('Кам’яний зайчик'); check('зайчик ' + (k + 1) + ' знайшовся', await has('bun' + k)); }
  await snap('47-maze');
  await grabCard(38, 17, 70);
  check('картка 38: лабіринт', await hasCard(38));

  // озеро: три важелі піднімають дошки до альтанки
  await tp(46, 69, S); await hold('KeyW', 0.6);
  check('герой на березі Місячного озера', (await zoneNow()) === 33);
  check('вода не пускає на острів', await g(() => window.__g.baseH[window.__g.idx(46, 73)] < -0.5));
  await tp(39, 71, S); await cast('Озеро');
  check('риба вистрибує з озера', await has('fish'));
  for (const [fx, fz, yaw] of [[35, 74, S], [57, 74, S], [44, 82, E]]) { await tp(fx, fz, yaw); await cast('Важіль'); }
  const planksUp = () => g(() => [72, 73, 74].every(z => window.__g.baseH[window.__g.idx(46, z)] === 0));
  await gw(2);   // дошки виринають тривнем в ігровому часі, картка з'являється за setTimeout
  for (let t = 0; t < 100 && !((await has('bridgeAll')) && (await planksUp())); t++) await page.waitForTimeout(100);
  check('три дошки піднялися з води', (await has('bridgeAll')) && (await planksUp()));
  await tp(46, 71, S); await hold('KeyW', 2.2);
  check('містком можна дійти до острова', (await g(() => Math.floor(window.__g.hero.z / 2))) >= 75);
  await snap('48-lake');
  await grabCard(39, 46, 78);
  check('картка 39: Місячне озеро', await hasCard(39));

  // «Шлях учня», точка Є: ліхтар в альтанці, салют над озером, картка 41
  check('рядок мети веде до альтанки', (await page.textContent('#goal')).includes('Є. Альтанка'), await page.textContent('#goal'));
  await tp(46, 76, S); await cast('Ліхтар альтанки');
  check('засновниця прощається біля альтанки', await waitState('talk', 6)); await snap('52-gazebo'); await talkThrough(); await waitState('play', 3);
  check('ліхтар альтанки завершує «Шлях учня»', await has('storyEnd'));
  check('після шляху рядок мети ховається', !(await page.isVisible('#goal')));
  await grabCard(41, 46, 78);
  check('картка 41: Учень першої ночі', await hasCard(41));

  // город: шість грядок і опудало
  await tp(75, 63, E); await cast('Опудало'); await waitState('talk', 5); await talkThrough(); await gw(0.5);
  check('опудало Гарбузик знайомиться', await has('scare'));
  for (const [fx, fz, yaw] of [[65, 63, N], [70, 63, N], [75, 63, N], [65, 64, S], [70, 64, S], [75, 64, S]]) { await tp(fx, fz, yaw); await cast('Грядка'); }
  for (let t = 0; t < 30 && !(await has('herbsAll')); t++) await page.waitForTimeout(100);
  check('усі шість трав розказали запах', await has('herbsAll') && (await g(() => window.__g.herbs.length)) === 6);
  await snap('49-herbs');
  await grabCard(40, 70, 63);
  check('картка 40: Трав’яний город', await hasCard(40));
  for (let i = 0; i < 120 && !(await has('finale')); i++) await page.waitForTimeout(100);   // салют стартує за setTimeout
  check('усі картки: замок святкує', await has('finale')); await gw(1); await snap('35-finale');
  await tp(46, 60, N); await cast('До замку'); await waitState('play', 5); await gw(0.5);
  check('двері саду ведуть назад у хол', (await zoneNow()) === 2);
}

// ---------- Ніч і світанок: циферблат вежі, пташка, роса й метелик ----------
async function dawnNight() {
  const day = () => g(() => window.__sutinDay.k);
  await tp(37, 33, E); await cast('Циферблат');
  await gw(4);   // Іскра летить до циферблата, а світанок настає за три секунди ігрового часу
  check('циферблат кличе світанок', (await has('dawn')) && (await day()) === 1, String(await day()));
  check('світанок збережено окремим ключем', (await g(() => localStorage.getItem('sutin.daytime.v1'))) === 'dawn');
  await tp(50, 65, S); await gw(0.4); await snap('62-dawn-garden');
  await cast('Рання пташка'); await gw(0.4);
  check('рання пташка співає на світанку', await has('dawnBird'));
  await tp(68, 61, N); await cast('Павутинка'); await gw(0.4);
  check('роса на павутинці видна на світанку', await has('dawnDew'));
  await tp(41, 64, N); await gw(0.4);
  check('метелика на світанку немає', (await g(() => window.__g.target && window.__g.target.name)) !== 'Місячний метелик');
  await tp(37, 33, E); await cast('Циферблат');
  await gw(4);
  check('циферблат повертає ніч', (await day()) === 0 && (await g(() => localStorage.getItem('sutin.daytime.v1'))) === 'night');
  await tp(41, 64, N); await gw(0.4); await cast('Місячний метелик'); await gw(0.4);
  check('місячний метелик прилітає вночі після першого світанку', await has('nightMoth'));
  await tp(50, 65, S); await gw(0.4);
  check('уночі пташки немає', (await g(() => window.__g.target && window.__g.target.name)) !== 'Рання пташка');
}

// ---------- Сад засновниці: «Дощик», шість рослин і букети біля статуї ----------
// Відпочинок рослини між поливами в тесті вимкнено (garden.rest = 0), бо ігровий час у CI повільний.
const GD_STAND = [[44, 45, S], [77, 22, E], [80, 6, N], [8, 21, S], [62, 65, S], [47, 65, S]];
const GD_NAMES = ['Місячний дзвоник', 'Чорнобривці', 'Шепітка', 'Мальва', 'Соняшник', 'Барвінок'];
const gdStage = k => g(k => window.__g.garden.stages[k], k);
const gdWait = async (k, s) => { for (let i = 0; i < 80 && (await gdStage(k)) !== s; i++) await page.waitForTimeout(100); return (await gdStage(k)) === s; };
async function gdTouch(k) { const [cx, cz, yaw] = GD_STAND[k]; await tp(cx, cz, yaw); await cast(GD_NAMES[k]); }
async function flowerGarden() {
  await g(() => { window.__g.garden.rest = 0; });
  await gdTouch(3);
  check('без «Дощику» насінина лише підказує', (await gdStage(3)) === 0 && !(await has('gdLearn')));
  await tp(20, 46, W); await cast('Срібна лійка');
  check('срібна лійка вчить «Дощику»', await has('gdLearn'));
  await snap('50-watering-can');
  for (let k = 0; k < 6; k++) {
    await gdTouch(k);
    check(GD_NAMES[k] + ': з насінини проклюнувся росток', await gdWait(k, 1));
    await gdTouch(k);
    check(GD_NAMES[k] + ': розцвіло', (await gdWait(k, 2)) && (await has('gdBloom' + k)));
    if (k === 4) await snap('51-sunflower');
    await gdTouch(k);
    check(GD_NAMES[k] + ': квітка в кошику', (await gdWait(k, 1)) && (await g(k => window.__g.garden.basket[k], k)) === 1);
  }
  const [cCan, cBq] = await g(() => window.__g.garden.cards);
  await grabCard(cCan, 17, 46);
  check('картка ' + cCan + ': усі шість рослин цвіли', await hasCard(cCan));
  for (let b = 1; b <= 2; b++) {
    await tp(22, 15, N); await cast('Квітник засновниці');
    check('засновниця дякує за букет ' + b, await waitState('talk', 6)); await talkThrough(); await waitState('play', 3);
    check('букет ' + b + ' стоїть у квітнику', await has('gdBq' + b));
  }
  await tp(22, 15, N); await cast('Квітник засновниці');
  check('без квітів третій букет лише підказує, чого бракує', !(await has('gdBq3')) && (await state()) === 'play');
  for (let k = 0; k < 6; k++) {
    await gdTouch(k); check(GD_NAMES[k] + ': після зривання розцвіло знову', await gdWait(k, 2));
    await gdTouch(k); await gdWait(k, 1);
  }
  await tp(22, 15, N); await cast('Квітник засновниці');
  check('засновниця дякує за великий букет', await waitState('talk', 6)); await talkThrough(); await waitState('play', 3);
  check('усі три букети біля статуї', await has('gdBq3'));
  await snap('52-bouquets');
  await grabCard(cBq, 22, 14);
  check('картка ' + cBq + ': букети засновниці', await hasCard(cBq));
}

// ---------- пауза і збереження ----------
// ---------- гра разом: два гравці через тестову дорогу ----------
// Другий гравець живе в окремому контексті браузера (своє збереження). Повідомлення між сторінками носить сам тест:
// гра кладе зашифровані рядки в window.__netOut, тест переносить їх у window.__netIn іншої сторінки.
async function together() {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, locale: 'uk-UA' });
  const pb = await ctx.newPage();
  await pb.addInitScript(() => { window.__sutinDtMax = 0.1; window.__sutinNetRoad = 'loop'; window.__sutinNoDom = true; });
  pb.on('pageerror', e => errors.push('B pageerror: ' + e.message));
  pb.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|fonts\.g/.test(m.text())) errors.push('B console: ' + m.text()); });
  if (fs.existsSync(threeLocal)) await pb.route('**/three.min.js', r => r.fulfill({ path: threeLocal, contentType: 'application/javascript' }));
  await pb.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  const gB = (fn, arg) => pb.evaluate(fn, arg);
  const gwB = async sec => { const t0 = await gB(() => window.__g.time); for (let i = 0, n = Math.max(900, sec * 60); i < n; i++) { await pb.waitForTimeout(80); if ((await gB(() => window.__g.time)) >= t0 + sec) return; } throw new Error('ігровий час B не рухається'); };
  const until = async (fn, what) => { for (let i = 0; i < 300; i++) { if (await fn()) return true; await page.waitForTimeout(100); } console.log('      не дочекався: ' + what); return false; };
  // Перша сторінка весь час малює кадри, тож на повільному програмному WebGL (Windows CI) друга вантажиться довше за стандартні 30 с.
  await pb.goto(pathToFileURL(path.join(root, 'index.html')).href, { timeout: 180000 }); await pb.waitForTimeout(1200);
  await pb.click('#btnStart', { timeout: 120000 }); await gwB(0.5);
  await g(() => { window.__sutinNetRoad = 'loop'; });
  let pumping = true, wire = '', gc = false;
  // код друга: рядки йдуть у __netIn; Game Center: застосунок віддає їх у sutinNet.recv разом з іменем гравця
  const give = (pg, m, name) => gc ? pg.evaluate(([m, name]) => { for (const s of m) window.sutinNet.recv(s, name); }, [m, name])
    : pg.evaluate(m => { (window.__netIn = window.__netIn || []).push(...m); }, m);
  const pump = (async () => { while (pumping) { try {
    const a = await page.evaluate(() => (window.__netOut || []).splice(0)), b = await pb.evaluate(() => (window.__netOut || []).splice(0));
    if (a.length) { wire = a[a.length - 1]; await give(pb, a, 'Зоряна'); }
    if (b.length) await give(page, b, 'Хмаринка');
  } catch (e) {} await new Promise(r => setTimeout(r, 120)); } })();
  try {
    await tp(22, 17, S);   // посеред холу, далеко від дверей і статуї: Іскра друга має знайти саме господаря
    const homeB = await gB(() => [window.__g.hero.x, window.__g.hero.z]);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await page.click('#mRazom'); await page.waitForTimeout(300);
    check('панель «Гра разом» відкривається', await page.isVisible('#razomPanel'));
    await page.click('#rzHost'); await page.waitForTimeout(300);
    const code = (await page.textContent('#rzCodeV')) || '';
    check('господар отримує код із шести знаків', /^[A-HJ-NP-Z2-9]{6}$/.test(code), code);
    await snap('42-together-code');
    await pb.keyboard.press('Escape'); await pb.waitForTimeout(300);
    await pb.click('#mRazom'); await pb.waitForTimeout(300);
    await pb.click('#rzCode'); await pb.keyboard.type(code.toLowerCase());
    check('код друга вводиться з клавіатури', (await pb.inputValue('#rzCode')) === code, await pb.inputValue('#rzCode'));
    await pb.click('#rzJoin');
    check('друг заходить у гру за кодом', await until(() => gB(() => window.__g.net.st === 'on'), 'друг у грі'));
    check('господар бачить друга', await until(() => g(() => window.__g.net.peers.size === 1), 'друг у господаря'));
    const near = await gB(() => { const G = window.__g, p = [...G.net.peers.values()][0]; return Math.hypot(G.hero.x - p.tgt.x, G.hero.z - p.tgt.z); });
    check('друг з’являється поруч із господарем', near < 3 && near > 0.5, 'відстань ' + near.toFixed(2));
    const plain = Buffer.from(wire, 'base64').toString('latin1');
    check('без відкритого тексту в дорозі', wire.length > 20 && /^[A-Za-z0-9+/=]+$/.test(wire) && !plain.includes('"t"') && !plain.includes(code), wire.slice(0, 40));
    await pb.waitForTimeout(300); if (shots) await pb.screenshot({ path: path.join(outDir, '43-together-friend-panel.png') });
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await pb.keyboard.press('Escape'); await pb.keyboard.press('Escape');
    await gw(0.6); await gwB(0.6);
    // Іскра в друга: друг дивиться на господаря, автоприціл бачить його позивний
    const hostName = await g(() => window.__g.csName(window.__g.S.cs));
    await gB(() => { const G = window.__g, p = [...G.net.peers.values()][0]; G.hero.yaw = Math.atan2(p.w.x - G.hero.x, p.w.z - G.hero.z); G.cam.yaw = G.hero.yaw; G.hero.cool = 0; });
    await gwB(0.3);
    const tB = await gB(() => window.__g.target && window.__g.target.name);
    check('друг бачить господаря як ціль', tB === hostName, 'бачу: ' + tB + ', чекав: ' + hostName);
    await pb.keyboard.press('Space');
    check('закляття друга видно в господаря', await until(() => g(() => (window.__g.net.got.c || 0) >= 1), 'закляття'));
    check('Іскра від друга долітає', await until(() => g(() => (window.__g.net.got.z || 0) >= 1), 'іскра'));
    await gw(0.3); await snap('44-together-spark');
    await pb.keyboard.press('Digit3');
    check('жест друга доходить', await until(() => g(() => (window.__g.net.got.e || 0) >= 1), 'жест'));
    check('кнопки жестів видно в грі разом', await page.isVisible('#emotes'));
    await gw(0.4); await snap('45-together-heart');
    // дружня дуель: обоє в Дуельному клубі, Іскра друга дає очко йому, а піднятий Щит господаря відбиває її й дає очко господарю
    await tp(53, 42, S);
    await gB(() => { const G = window.__g, p = G.P(53, 40); G.trigger('clubIntro', true); G.trigger('shieldLearn', true); G.hero.x = p.x; G.hero.z = p.z; G.hero.y = G.heightAt(p.x, p.z); });
    check('дуель разом вмикається в клубі', await until(() => g(() => { const p = [...window.__g.net.peers.values()][0]; return !!p && !!p.duelHi && !document.getElementById('duel').hidden; }), 'дуель у господаря'));
    check('друг теж бачить рахунок дуелі', await until(() => gB(() => { const p = [...window.__g.net.peers.values()][0]; return !!p && !!p.duelHi && !document.getElementById('duel').hidden; }), 'дуель у друга'));
    const aimB = async () => { await gB(() => { const G = window.__g, p = [...G.net.peers.values()][0]; G.hero.yaw = Math.atan2(p.w.x - G.hero.x, p.w.z - G.hero.z); G.cam.yaw = G.hero.yaw; G.hero.cool = 0; G.hero.castT = 0; }); await gwB(0.3); };
    const score = (gg) => gg(() => { const p = [...window.__g.net.peers.values()][0], d = p && p.duel; return d ? d.me + ':' + d.them : '0:0'; });
    await g(() => { window.__g.shield.t = 0; });
    await aimB();
    const tD = await gB(() => window.__g.target && window.__g.target.name);
    check('у клубі друг цілиться в господаря', tD === hostName, 'бачу: ' + tD);
    await pb.keyboard.press('Space');
    check('влучна Іскра друга: очко другові в обох', await until(async () => (await score(gB)) === '1:0' && (await score(g)) === '0:1', 'очко за влучання'), (await score(gB)) + ' / ' + (await score(g)));
    await gwB(0.6);
    await g(() => { window.__g.shield.t = 60; });   // Щит господаря піднятий на весь політ Іскри
    await aimB(); await pb.keyboard.press('Space');
    check('Щит відбиває Іскру друга: очко господарю в обох', await until(async () => (await score(gB)) === '1:1' && (await score(g)) === '1:1', 'очко за Щит'), (await score(gB)) + ' / ' + (await score(g)));
    await g(() => { window.__g.shield.t = 0; });
    await gw(0.3); await snap('45b-together-duel');
    // друг іде, господар бачить, як він рухається
    await gwB(0.2); await pb.keyboard.down('KeyW'); await gwB(0.8); await pb.keyboard.up('KeyW'); await gwB(0.4);
    const bPos = await gB(() => [window.__g.hero.x, window.__g.hero.z]);
    check('господар бачить, куди пішов друг', await until(() => g(([x, z]) => { const p = [...window.__g.net.peers.values()][0]; return p && Math.hypot(p.w.x - x, p.w.z - z) < 0.6; }, bPos), 'рух'));
    // друг завершує гру разом і повертається на своє місце
    await pb.keyboard.press('Escape'); await pb.waitForTimeout(300); await pb.click('#mRazom'); await pb.waitForTimeout(300);
    check('друг може повернутися на своє місце', await pb.isVisible('#rzHome'));
    await pb.click('#rzLeave'); await pb.waitForTimeout(300);
    const backB = await gB(([x, z]) => window.__g.net.st === 'off' && Math.hypot(window.__g.hero.x - x, window.__g.hero.z - z) < 0.2, homeB);
    check('після гри разом друг знову у своєму замку', backB);
    check('господар бачить, що друг пішов', await until(() => g(() => window.__g.net.peers.size === 0), 'прощання'));
    await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.click('#mRazom'); await page.waitForTimeout(300);
    await page.click('#rzLeave'); await page.waitForTimeout(300);
    check('господар завершує гру разом', (await g(() => window.__g.net.st)) === 'off' && !(await page.isVisible('#emotes')));
    // Game Center: застосунок дає матч між друзями й їхні імена; тут його заміняє той самий насос
    gc = true;
    await g(() => window.sutinNetGC(true)); await page.waitForTimeout(200);
    check('Game Center: кнопка запрошення є, коли застосунок дозволяє', await page.isVisible('#rzGC'));
    await page.click('#rzGC'); await page.waitForTimeout(200);
    check('Game Center: панель підказує, що робити', /Game Center/.test((await page.textContent('#rzBody')) || ''));
    await g(() => window.sutinNet.open({ host: true }));
    await gB(() => window.sutinNet.open({ host: false }));
    check('Game Center: друг заходить у гру', await until(() => gB(() => window.__g.net.st === 'on'), 'друг у грі через Game Center'));
    check('Game Center: господар бачить ім’я друга з Game Center', await until(() => g(() => { const p = [...window.__g.net.peers.values()][0]; return !!p && p.name === 'Хмаринка'; }), 'ім’я з Game Center'));
    check('Game Center: коду не видно', !(await page.isVisible('#rzCodeV')));
    check('гра разом лічиться для досягнень', (await g(() => window.__g.S.rzBest)) >= 2 && (await gB(() => window.__g.S.rzBest)) >= 2);
    await gw(0.3); await snap('46-together-gamecenter');
    await g(() => window.sutinNet.end());
    check('Game Center: кінець матчу повертає господаря', (await g(() => window.__g.net.st)) === 'off');
    check('Game Center: друг теж повертається у свій замок', await until(() => gB(() => window.__g.net.st === 'off'), 'кінець матчу в друга'));
    gc = false;
    // бот-друг: друга сторінка відкривається з #bot=КОД, сама заходить, іде за господарем і відповідає на Іскру Іскрою
    const saveB = await gB(() => localStorage.getItem('sutin.castle.v1'));
    await g(() => window.__g.setPaused(false)); await page.waitForTimeout(200);   // після Game Center господар ще стоїть у меню паузи
    check('господар знову в грі перед ботом', (await g(() => window.__g.state)) === 'play');
    await tp(19, 15, S);
    await g(() => window.__g.netHost());
    const botCode = await g(() => window.__g.net.code);
    await pb.goto('about:blank');   // та сама адреса з новим #bot не перезавантажує сторінку, тож спершу йдемо геть
    await pb.goto(pathToFileURL(path.join(root, 'index.html')).href + '#bot=' + botCode, { timeout: 180000 }); await pb.waitForTimeout(1200);
    await pb.click('#btnStart', { timeout: 120000 }); await gwB(0.5);
    check('бот-друг сам заходить за кодом', await until(() => gB(() => window.__g.BOT && window.__g.net.st === 'on'), 'бот у грі'));
    check('господар бачить бота', await until(() => g(() => window.__g.net.peers.size === 1), 'бот у господаря'));
    const e0 = await g(() => window.__g.net.got.e || 0);
    check('бот-друг махає, коли зайшов', await until(() => g(e0 => (window.__g.net.got.e || 0) > e0, e0), 'привітання бота'));
    await tp(22, 17, S);   // посеред холу, далеко від дверей і статуї: бот має сам дійти
    check('бот-друг іде за господарем', await until(() => g(() => { const G = window.__g, p = [...G.net.peers.values()][0]; return !!p && Math.hypot(p.w.x - G.hero.x, p.w.z - G.hero.z) < 3.4; }), 'бот поруч'));
    const z0 = await g(() => window.__g.net.got.z || 0);
    await g(() => { const G = window.__g, p = [...G.net.peers.values()][0]; G.hero.yaw = Math.atan2(p.w.x - G.hero.x, p.w.z - G.hero.z); G.cam.yaw = G.hero.yaw; G.hero.cool = 0; });
    await gw(0.3);
    const botName = await g(() => [...window.__g.net.peers.values()][0].name), tBot = await g(() => window.__g.target && window.__g.target.name);
    check('господар бачить бота як ціль', tBot === botName, 'бачу: ' + tBot + ', чекав: ' + botName);
    await page.keyboard.press('Space');
    check('Іскра господаря долітає до бота', await until(() => gB(() => (window.__g.net.got.z || 0) >= 1), 'Іскра в бота'));
    check('бот-друг відповідає на Іскру Іскрою', await until(() => g(z0 => (window.__g.net.got.z || 0) > z0, z0), 'Іскра бота'));
    await gw(0.3); await snap('47-together-bot');
    check('бот-друг нічого не зберігає', (await gB(() => localStorage.getItem('sutin.castle.v1'))) === saveB);
    await g(() => window.__g.netLeave());
    check('після господаря бот теж виходить', await until(() => gB(() => window.__g.net.st === 'off'), 'бот вийшов'));
    check('після гри разом гра триває', (await g(() => window.__g.state)) === 'play');
  } finally { pumping = false; await pump; await ctx.close(); }
}

// ---------- сенсорний екран ----------
// Довгий натиск на iOS виділяв усю сторінку, дотик губився, і джойстик застрягав. Тут окрема сторінка з дотиком.
async function touchScreen() {
  await page.goto('about:blank');   // головна сторінка вже не потрібна, а її рендер на повільному CI не дає завантажитись другій
  const tp_ = await browser.newPage({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true, locale: 'uk-UA',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });   // як на iPhone: звук іде гілкою для Apple
  await tp_.addInitScript(() => { window.__sutinDtMax = 0.1; window.__sutinNoDom = true; window.__sutinHidden = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) window.__sutinHidden++; }); });
  await tp_.bringToFront();   // на Windows-CI нова сторінка часом лишається схованою: кадри стоять, а гра сама стає на паузу
  if (fs.existsSync(threeLocal)) await tp_.route('**/three.min.js', r => r.fulfill({ path: threeLocal, contentType: 'application/javascript' }));
  await tp_.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  tp_.on('pageerror', e => errors.push('pageerror (дотик): ' + e.message));
  await tp_.goto(pathToFileURL(path.join(root, 'index.html')).href + '#touch', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await tp_.waitForFunction(() => window.__g && document.getElementById('btnStart'), null, { timeout: 120000 });
  await tp_.waitForTimeout(1200);
  await tp_.tap('#btnStart'); await tp_.waitForTimeout(600);
  const t = (fn, arg) => tp_.evaluate(fn, arg);
  check('дотик: гра стартує з кнопками', (await t(() => window.__g.state)) === 'play' && !!(await t(() => window.__sutinStick)));
  const sel = await t(() => ['body', 'canvas', '#hud', '#tStick'].map(q => { const el = document.querySelector(q); return el ? getComputedStyle(el).userSelect : 'нема'; }));
  check('дотик: сторінку не виділиш', sel.every(v => v === 'none'), sel.join(','));
  check('дотик: повзунки гучності лишаються живими', (await t(() => getComputedStyle(document.querySelector('#vMusic')).userSelect)) !== 'none');
  await t(() => { document.getSelection().selectAllChildren(document.body); });
  await tp_.waitForTimeout(100);
  check('дотик: випадкове виділення зникає саме', await t(() => document.getSelection().isCollapsed));
  const cdp = await tp_.context().newCDPSession(tp_);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await touch('touchStart', [{ x: 120, y: 280, id: 1 }]); await touch('touchMove', [{ x: 120, y: 230, id: 1 }]);
  check('дотик: джойстик тягнеться', (await t(() => window.__sutinStick.id)) !== null && (await t(() => window.__sutinStick.y)) > 0.5);
  await touch('touchCancel', []);   // так iOS губить дотик, коли забирає його під виділення
  check('дотик: загублений дотик відпускає джойстик', (await t(() => window.__sutinStick.id)) === null && (await t(() => window.__sutinStick.y)) === 0);
  // Пауза, яку поставило сховане вікно браузера, це середовище тесту, а не гра: знімаємо її й пишемо, що так було.
  await t(() => { if (window.__sutinHidden && window.__g.state === 'pause') window.__g.setPaused(false); });
  const where = () => t(() => ({ x: window.__g.hero.x, z: window.__g.hero.z, time: window.__g.time, state: window.__g.state }));
  const p0 = await where();
  await touch('touchStart', [{ x: 120, y: 280, id: 2 }]);
  for (const y of [270, 255, 240, 230]) await touch('touchMove', [{ x: 120, y, id: 2 }]);
  const held = await t(() => ({ id: window.__sutinStick.id, y: window.__sutinStick.y }));
  // повільний CI: чекаємо ходу, а не годинника; опитуємо таймером, бо requestAnimationFrame на схованій сторінці стоїть
  await tp_.waitForFunction(p => { const G = window.__g; if (window.__sutinHidden && G.state === 'pause') G.setPaused(false); return Math.hypot(G.hero.x - p.x, G.hero.z - p.z) > 0.5; }, p0, { timeout: 60000, polling: 250 }).catch(() => {});
  const p1 = await where(), hid2 = await t(() => window.__sutinHidden);
  const dz = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  await touch('touchEnd', []);
  const after = await t(() => window.__sutinStick.id);
  check('дотик: новий дотик знову бере джойстик', held.id !== null && held.y > 0.5, JSON.stringify(held));
  check('дотик: після цього герой знову ходить', dz > 0.5, 'зсув ' + dz.toFixed(2) + ', стан ' + p0.state + '→' + p1.state + ', ігровий час +' + (p1.time - p0.time).toFixed(1) + ' с' + (hid2 ? ', сторінка ховалась ' + hid2 + ' р.' : ''));
  check('дотик: піднятий палець відпускає джойстик', after === null, String(after));
  await touch('touchStart', [{ x: 120, y: 280, id: 3 }]); await touch('touchMove', [{ x: 160, y: 280, id: 3 }]);
  await t(() => window.dispatchEvent(new Event('blur')));
  check('дотик: втрата фокуса відпускає джойстик', (await t(() => window.__sutinStick.id)) === null);
  await touch('touchEnd', []);
  // кнопки малі й тиснуться в кут, а решта правого боку крутить камеру
  const box = await t(() => { const r = q => document.getElementById(q).getBoundingClientRect(); const c = r('tCast'), j = r('tJump'); return { cast: c.width, jump: j.width, left: j.left, top: c.top, jx: j.left + j.width / 2, jy: j.top + j.height / 2 }; });
  check('дотик: кнопки менші й тісні в куті', box.cast <= 70 && box.jump <= 52 && box.left > 640 - 200 && box.top > 360 - 120, JSON.stringify(box));
  const yaw = () => t(() => window.__g.cam.yaw);
  let y0 = await yaw();
  await touch('touchStart', [{ x: 470, y: 140, id: 4 }]); for (const x of [450, 420, 390, 360]) await touch('touchMove', [{ x, y: 140, id: 4 }]); await touch('touchEnd', []);
  check('дотик: тягнеш по порожньому екрану праворуч, камера крутиться', Math.abs((await yaw()) - y0) > 0.5, ((await yaw()) - y0).toFixed(2));
  y0 = await yaw();
  await touch('touchStart', [{ x: box.jx, y: box.jy, id: 5 }]); for (const d of [10, 30, 60, 90]) await touch('touchMove', [{ x: box.jx - d, y: box.jy, id: 5 }]); await touch('touchEnd', []);
  check('дотик: тягнеш із кнопки, камера теж крутиться', Math.abs((await yaw()) - y0) > 0.4, ((await yaw()) - y0).toFixed(2));
  // клавіатурні підказки на телефоні заміщені дотиковими
  await t(() => { document.getElementById('cOrb').hidden = false; });
  check('дотик: у куті немає клавіш X і C', (await t(() => getComputedStyle(document.getElementById('cOrb')).display)) === 'none');
  check('дотик: у розмові «Торкнися: далі»', (await t(() => document.querySelector('#talk small').textContent)) === 'Торкнися: далі');
  await t(() => { const G = window.__g, p = G.P(36, 16); G.hero.x = p.x; G.hero.z = p.z; G.hero.y = G.heightAt(p.x, p.z); G.hero.yaw = Math.PI / 2; G.cam.yaw = Math.PI / 2; });
  await tp_.waitForFunction(() => document.getElementById('prompt').classList.contains('on'), null, { timeout: 60000 }).catch(() => {});
  const pr = await t(() => document.getElementById('prompt').textContent);
  check('дотик: підказка цілі показує ✦, а не Пробіл', /✦/.test(pr) && !/Пробіл/.test(pr), pr);
  // звук після згортання застосунку: повертається, будується наново й не двоїться
  const au = () => t(() => window.__g.Snd.stats());
  const a0 = await au();
  await t(() => window.__sutinAudio.sleep()); await tp_.waitForTimeout(300);
  const a1 = await au();
  await t(() => window.__sutinAudio.wake()); await tp_.waitForTimeout(800);
  const a2 = await au();
  check('звук: згорнули й повернули, звук будується наново', a0.running && !a1.running && a2.running && a2.gen === a0.gen + 1, JSON.stringify([a0, a1, a2]));
  await tp_.tap('#tPause'); await tp_.waitForTimeout(500);   // перший дотик після повернення; пауза, щоб дотик не кинув Іскру
  const a3 = await au();
  check('звук: перший дотик після повернення ще раз будує його в жесті, і він один', a3.running && a3.gen === a2.gen + 1 && !a3.stale && a3.stray === 0, JSON.stringify(a3));
  await tp_.tap('#mResume'); await tp_.waitForTimeout(400);
  check('звук: наступні дотики його не чіпають', (await au()).gen === a3.gen && (await t(() => window.__g.state)) === 'play');
  await tp_.tap('#tPause'); await tp_.waitForTimeout(400); await tp_.tap('#mPhoto'); await tp_.waitForTimeout(400);
  check('дотик: фоторежим із меню паузи, свої кнопки замість кнопок заклять', (await t(() => window.__g.state)) === 'photo' && (await tp_.isVisible('#phShot')) && !(await tp_.isVisible('#tCast')));
  await tp_.tap('#phShot');
  await tp_.waitForFunction(() => window.__sutinPhoto.n === 1, null, { timeout: 60000 }).catch(() => {});
  check('дотик: кнопка знімка кладе його в альбом', (await t(() => window.__sutinPhoto.n)) === 1);
  await tp_.tap('#phExit'); await tp_.waitForTimeout(300);
  check('дотик: кнопка ✕ повертає в гру', (await t(() => window.__g.state)) === 'play');
  await tp_.close();
}

async function photoMode() {
  await tp(4, 16, E);
  const h0 = await g(() => [window.__g.hero.x, window.__g.hero.z]);
  await page.keyboard.press('KeyO'); await gw(0.3);
  check('O вмикає фоторежим', (await g(() => window.__g.state)) === 'photo' && (await page.isVisible('#photo')) && !(await page.isVisible('#hud')));
  const p0 = await g(() => [window.__sutinPhoto.x, window.__sutinPhoto.z]);
  await hold('KeyW', 0.6);
  const p1 = await g(() => [window.__sutinPhoto.x, window.__sutinPhoto.z]), h1 = await g(() => [window.__g.hero.x, window.__g.hero.z]);
  const moved = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), stood = Math.hypot(h1[0] - h0[0], h1[1] - h0[1]);
  check('у фоторежимі летить камера, а учень стоїть', moved > 0.5 && stood < 0.01, 'камера ' + moved.toFixed(2) + ', учень ' + stood.toFixed(3));
  await page.keyboard.press('KeyF'); await gw(0.2);
  check('F міняє фільтр', (await g(() => window.__sutinPhoto.filter)) === 1 && /phf1/.test(await g(() => document.getElementById('view').style.filter)));
  await snap('60-photo-mode');
  await page.keyboard.press('Space'); await gw(0.6);
  check('знімок лягає в альбом', (await g(() => window.__sutinPhoto.n)) === 1);
  const stored = await g(() => { try { const a = JSON.parse(localStorage.getItem('sutin.photos.v1')); return a.length + ':' + a[0].d.slice(0, 15) + ':' + a[0].z; } catch (e) { return 'нема'; } });
  check('альбом зберігся окремим ключем', /^1:data:image\/jpeg:/.test(stored), stored.slice(0, 40));
  await page.keyboard.press('Escape'); await gw(0.3);
  check('Esc повертає з фоторежиму в гру', (await g(() => window.__g.state)) === 'play' && (await page.isVisible('#hud')) && !(await g(() => document.getElementById('view').style.filter)));
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.click('#mPhoto'); await gw(0.3);
  check('фоторежим вмикається з меню паузи', (await g(() => window.__g.state)) === 'photo');
  await page.keyboard.press('KeyO'); await gw(0.3);
  check('O вимикає фоторежим', (await g(() => window.__g.state)) === 'play');
}

async function escAndMusic() {
  const st = () => g(() => window.__g.state);
  if ((await st()) !== 'play') await g(() => window.__g.setPaused(false));
  // повний екран у безголовому браузері не вмикається, тож підставляємо його: сторінка бачить fullscreenElement, а exitFullscreen рахує виходи
  await g(() => { window.__fsEl = document.documentElement; window.__fsExits = 0;
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => window.__fsEl });
    document.exitFullscreen = () => { window.__fsExits++; window.__fsEl = null; document.dispatchEvent(new Event('fullscreenchange')); return Promise.resolve(); }; });
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  check('Esc у повному екрані лише виходить із нього, меню не відкриває', (await st()) === 'play' && (await g(() => window.__fsExits)) === 1, await st());
  // Safari може вийти з повного екрана сам і лише потім віддати Esc сторінці
  await g(() => { window.__fsEl = document.documentElement; document.dispatchEvent(new Event('fullscreenchange')); window.__fsEl = null; document.dispatchEvent(new Event('fullscreenchange')); });
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  check('Esc одразу після виходу з повного екрана меню не відкриває', (await st()) === 'play', await st());
  await g(() => { delete document.fullscreenElement; delete document.exitFullscreen; });
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check('без повного екрана Esc ставить на паузу', (await st()) === 'pause', await st());
  // Esc швидко раз за разом: музика меню не має накладатися сама на себе
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); }
  await page.waitForTimeout(1500);
  const s = await g(() => window.__g.Snd.stats());
  check('після частих Esc музика меню грає одна', s.running && s.menu && s.stray === 0, JSON.stringify(s));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check('Esc знову повертає в гру', (await st()) === 'play', await st());
}

async function pauseAndSave() {
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  check('Esc ставить на паузу', (await g(() => window.__g.state)) === 'pause');
  await page.click('#mCards'); await page.waitForTimeout(300); await snap('05-pause');
  check('у галереї кожна знайдена картка жива', (await page.locator('#cardsGrid canvas').count()) === (await g(() => window.__g.S.cards.size)));
  const px = () => page.evaluate(() => { const c = document.querySelector('#cardsGrid canvas'); return c.toDataURL().length + ':' + c.getContext('2d').getImageData(0, 0, 256, 366).data.reduce((a, v, i) => (a + v * (i % 97)) % 1000003, 0); });
  const f1 = await px(); await page.waitForTimeout(700); const f2 = await px();
  check('картки в галереї рухаються', f1 !== f2);
  // 40 живих карток на програмному WebGL (Windows CI) надовго займають сторінку, і page.click ловив 30-секундний тайм-аут уже після самого кліку
  await page.click('#cardsGrid .lc', { noWaitAfter: true, timeout: 120000 });
  await page.waitForSelector('#cardView', { state: 'visible', timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(500); await snap('28-card-view');
  check('картку можна розглянути зблизька', await page.isVisible('#cardView'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check('Esc закриває перегляд, галерея лишається', !(await page.isVisible('#cardView')) && (await page.isVisible('#cardsPanel')));
  await page.click('#mMap'); await page.waitForTimeout(400); await snap('24-map');
  { const [v, all] = await g(() => window.__g.zonesVisited()); check('проходження побувало в кожній залі (досягнення «Мапа замку» досяжне)', v === all, v + ' / ' + all); }
  check('мапа відкривається замість карток', (await page.isVisible('#mapCanvas, #mapCv')) && !(await page.isVisible('#cardsPanel')));
  const seenN = await g(() => { let n = 0; for (const b of window.__g.seen) for (let k = 0; k < 8; k++) n += (b >> k) & 1; return n; });
  check('мапа пам’ятає побачене', seenN > 400, 'клітинок: ' + seenN);
  const lit = await page.evaluate(() => { const d = document.getElementById('mapCv').getContext('2d').getImageData(0, 0, 750, 480).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; });
  check('на мапі щось намальовано', lit > 20000, 'пікселів: ' + lit);
  await page.click('#mDiary'); await page.waitForTimeout(300); await snap('30-diary');
  check('щоденник показує тридцять шість розділів', (await page.locator('#diaryList .dy').count()) === 36);
  check('перший розділ щоденника це пройдений «Шлях учня»', (await page.locator('#diaryList .dy:first-child.story.full').count()) === 1);
  const full = await page.locator('#diaryList .dy.full').count();
  check('пройдене в щоденнику позначено', full >= 7, 'повних: ' + full);
  check('в альбомі щоденника є знімок', (await page.locator('#album img').count()) === 1);
  await page.click('#album .phT'); await page.waitForTimeout(300); await snap('61-photo-view');
  check('знімок можна розглянути', await page.isVisible('#phView'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  check('Esc закриває знімок, щоденник лишається', !(await page.isVisible('#phView')) && (await page.isVisible('#diaryPanel')));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  check('Esc закриває щоденник, пауза лишається', !(await page.isVisible('#diaryPanel')) && (await g(() => window.__g.state)) === 'pause');
  await page.click('#mGoal'); await page.waitForTimeout(200);
  check('перемикач у паузі вимикає рядок мети', (await g(() => window.__g.S.goal)) === false && /ні/.test(await page.textContent('#mGoalV')));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check('Esc повертає в гру', (await g(() => window.__g.state)) === 'play');
  const before = await cards();
  await gw(5.5);                                   // автозбереження раз на 5 с
  await page.reload(); await page.waitForTimeout(1200);
  check('поступ пережив перезавантаження', (await cards()) === before, before);
  check('сад пережив перезавантаження', (await g(() => window.__g.garden.stages.join(','))) === '1,1,1,1,1,1' && (await has('gdBq3')));
  check('плащ пережив перезавантаження', (await g(() => window.__g.S.outfit)) === 1);
  check('вимкнений рядок мети пережив перезавантаження', (await g(() => window.__g.S.goal)) === false);
  check('мапа пережила перезавантаження', (await g(() => { let n = 0; for (const b of window.__g.seen) n += b ? 1 : 0; return n; })) > 50);
  // перемикач мови: стартовий екран, перезавантаження, англійські тексти, поступ на місці
  check('з українським браузером гра українською', (await g(() => window.__g.lang)) === 'uk');
  await page.click('#btnLang'); await page.waitForTimeout(1500);
  check('перемикач вмикає англійську', (await g(() => window.__g.lang)) === 'en' && (await page.textContent('#start h1')) === 'Sutin');
  check('англійською поступ на місці', (await cards()) === before);
  await page.click('#btnStart'); await gw(0.5);
  await tp(4, 16, E); await tp(36, 16, E); await gw(0.4);
  check('підказка цілі англійською', /Spark/.test(await page.textContent('#prompt')) && /Duelling Club/.test(await page.textContent('#prompt')), await page.textContent('#prompt'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  check('меню паузи англійською', (await page.textContent('#pause h2')) === 'Paused');
  await page.click('#mCards'); await page.waitForTimeout(300); await snap('14-english');
  check('картки англійською', (await page.textContent('#cardsGrid figure b')) === 'Lukian the Shadowless');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
}

// ---------- вікна не стоять на дверях ----------
async function wallsClear() {
  const clash = await g(() => { const W = window.__g.WALLITEMS, out = [];
    for (const d of W) if (d.kind === 'door') for (const w of W) if (w.kind === 'window' && w.ax === d.ax && Math.abs(w.line - d.line) < 0.8
      && Math.abs(w.c - d.c) < (w.w + d.w) / 2 && w.y0 < d.y1 && d.y0 < w.y1) out.push(d.label + ' @' + d.c.toFixed(1));
    return { n: W.length, out }; });
  check('жодне вікно не стоїть на дверях', clash.n > 20 && !clash.out.length, clash.out.join('; ') || clash.n + ' вікон і дверей');
}

try {
  await wallsClear();
  await mouseAim();
  await castle();
  await observatoryEarly();
  await lesson();
  await radianceCastle();
  await club();
  await masks();
  await garden();
  await wardrobe();
  await observatory();
  await winter();
  await foxFriend();
  await kitchen();
  await decorBarrels();
  await beamHall();
  await backwater();
  await soapRoom();
  await musicRoom();
  await lostFound();
  await tales();
  await bakery();
  await hideSeek();
  await snowman();
  await rink();
  await clockTower();
  await towerClimb();
  await crateWorkshop();
  await broomLake();
  await lanternHall();
  await fireflies();
  await potions();
  await portraits();
  await flowerGarden();
  await domovyk();
  await cranes();
  await grounds();
  await dawnNight();
  await together();
  await photoMode();
  await escAndMusic();
  await pauseAndSave();
  await touchScreen();
} catch (e) {
  check('проходження дійшло до кінця', false, e.message);
  await page.screenshot({ path: path.join(outDir, 'crash.png') }).catch(() => {});
}
check('без помилок у консолі', errors.length === 0, errors.slice(0, 5).join(' | '));
if (fails.length) await page.screenshot({ path: path.join(outDir, 'last-frame.png') }).catch(() => {});
await browser.close();
console.log(fails.length ? '\nПРОВАЛЕНО: ' + fails.length + '\n- ' + fails.join('\n- ') : '\nУсе пройдено.');
process.exit(fails.length ? 1 : 0);
