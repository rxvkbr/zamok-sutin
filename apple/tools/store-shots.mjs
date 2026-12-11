// Знімає скриншоти для App Store: справжня гра в Chromium, підпис зверху.
//   node apple/tools/store-shots.mjs            усі пристрої, обидві мови → apple/AppStore/screenshots/
//   node apple/tools/store-shots.mjs mac uk     лише Mac українською
//   node apple/tools/store-shots.mjs stars      лише сцени, у назві яких є «stars»
//   CHROME_PATH=/шлях/chrome node ...           взяти інший Chromium
// Потрібні npm ci (Playwright і three з node_modules) і доступ до Google Fonts для шрифтів гри.
import { chromium } from 'playwright';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const outRoot = path.join(root, 'apple', 'AppStore', 'screenshots');
const threeLocal = path.join(root, 'node_modules', 'three', 'build', 'three.min.js');
const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;

// Розміри з App Store Connect (CSS-пікселі × 2 = точний розмір файлу)
const DEVICES = {
  iphone: { w: 1434, h: 660, label: 'iPhone 6.9" 2868×1320' },
  ipad:   { w: 1376, h: 1032, label: 'iPad 13" 2752×2064' },
  mac:    { w: 1440, h: 900, label: 'Mac 2880×1800' },
};

// Сцени. cell: клітинка героя, yaw: куди він дивиться, off/pitch/dist: камера.
const SCENES = [
  { key: '1-hall', cell: [20, 18], yaw: N, off: 0.4, pitch: 0.25,
    uk: ['Нічний замок,', 'де на тебе чекають'], en: ['A night castle', 'that is glad to see you'] },
  { key: '2-lanterns', cell: [45, 11], yaw: N, off: 0.5, pitch: 0.3,
    uk: ['Загадки без поспіху', 'і без покарань'], en: ['Puzzles with no rush', 'and no penalties'] },
  { key: '3-greenhouse', cell: [11, 43], yaw: N, off: 0.5, pitch: 0.3,
    uk: ['Десятки кімнат,', 'і в кожній таємниця'], en: ['Dozens of rooms,', 'each with a secret'] },
  { key: '4-beam', cell: [80, 37], yaw: N, off: -0.4, pitch: 0.3,
    uk: ['Закляття, що світять', 'у темних залах'], en: ['Spells that light up', 'dark halls'] },
  { key: '5-boats', cell: [94, 41], yaw: N, off: 0.5, pitch: 0.3,
    uk: ['Лисичка Жарівка', 'складе компанію'], en: ['Ember the fox', 'keeps you company'] },
  { key: '6-stars', cell: [67, 4], yaw: N, off: -0.45, pitch: 0.36,
    uk: ['Знайдене лишається', 'знайденим'], en: ['What you find', 'stays found'] },
  { key: '7-cards', pause: true,
    uk: ['36 карток чаклунів', 'у твоїй колекції'], en: ['36 wizard cards', 'to collect'] },
];

const want = process.argv.slice(2);
const devs = Object.keys(DEVICES).filter(d => !want.some(a => DEVICES[a]) || want.includes(d));
const langs = ['uk', 'en'].filter(l => !want.some(a => a === 'uk' || a === 'en') || want.includes(l));
const only = want.filter(a => !DEVICES[a] && a !== 'uk' && a !== 'en');

const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

async function scene(page, sc) {
  if (sc.pause) {
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    await page.click('#mCards'); await page.waitForTimeout(500);
    await page.click('#cardsGrid figure:nth-child(16) .lc'); await page.waitForTimeout(800);
    return;
  }
  await page.evaluate(sc => {
    const G = window.__g, p = G.P(sc.cell[0], sc.cell[1]);
    G.hero.x = p.x; G.hero.z = p.z; G.hero.y = G.heightAt(p.x, p.z); G.hero.yaw = sc.yaw;
    G.cam.yaw = sc.yaw; G.cam.off = sc.off || 0; G.cam.pitch = sc.pitch ?? 0.3; G.cam.manual = 99;
    if (sc.dist) G.cam.want = sc.dist;
  }, sc);
  await page.waitForTimeout(2600);
  if (sc.cast) { await page.keyboard.press('Space'); await page.waitForTimeout(sc.cast); }
}

async function caption(page, lines, dev) {
  await page.evaluate(([lines, tall]) => {
    document.getElementById('hud').style.visibility = 'hidden';
    document.querySelector('canvas').style.filter = 'brightness(1.3) saturate(1.1)';
    const tu = document.querySelector('#tStick')?.parentElement; if (tu) tu.style.visibility = 'hidden';
    let c = document.getElementById('__cap');
    if (!c) { c = document.createElement('div'); c.id = '__cap'; document.body.appendChild(c); }
    c.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99;pointer-events:none;padding:' + (tall ? '6vh 6vw 14vh' : '5vh 5vw 12vh') +
      ';background:linear-gradient(rgba(5,7,13,.92),rgba(5,7,13,.6) 55%,rgba(5,7,13,0));font-family:Kurale,Georgia,serif;color:#f3e6c8;text-shadow:0 3px 18px #000';
    c.innerHTML = '<div style="font-size:' + (tall ? '4.4vw' : '3.6vw') + ';line-height:1.12">' + lines[0] +
      '</div><div style="font-size:' + (tall ? '4.4vw' : '3.6vw') + ';line-height:1.12;color:#f0a558">' + lines[1] + '</div>';
  }, [lines, dev.h / dev.w > 0.6]);
  await page.waitForTimeout(150);
}

for (const lang of langs) {
  for (const d of devs) {
    const dev = DEVICES[d];
    const ctx = await browser.newContext({ viewport: { width: dev.w, height: dev.h }, deviceScaleFactor: 2, locale: lang === 'uk' ? 'uk-UA' : 'en-US' });
    const page = await ctx.newPage();
    if (fs.existsSync(threeLocal)) await page.route('**/three.min.js', r => r.fulfill({ path: threeLocal, contentType: 'application/javascript' }));
    await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
    await page.waitForTimeout(1500);
    // Майже пройдена гра: усі механізми відкриті, крім фінального салюту, усі картки в колекції.
    await page.evaluate(() => {
      const G = window.__g;
      const trig = Object.keys(G.mech).filter(id => id !== 'finale');
      localStorage.setItem('sutin.castle.v1', JSON.stringify({ cards: Array.from({ length: 36 }, (_, i) => i + 1), sparks: 24, sparkIds: [], trig, mode: 'classic', music: 0, sfx: 0 }));
    });
    await page.reload(); await page.waitForTimeout(1500);
    await page.click('#btnStart'); await page.waitForTimeout(1200);
    const dir = path.join(outRoot, lang, d); fs.mkdirSync(dir, { recursive: true });
    for (const sc of SCENES) {
      if (only.length && !only.some(o => sc.key.includes(o))) continue;
      await scene(page, sc);
      await caption(page, sc[lang], dev);
      await page.screenshot({ path: path.join(dir, sc.key + '.jpg'), type: 'jpeg', quality: 92 });   // JPEG: без прозорості, як вимагає App Store, і вдесятеро легше за PNG
      console.log(lang, d, sc.key);
      if (sc.pause) { await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
    }
    await ctx.close();
  }
}
await browser.close();
