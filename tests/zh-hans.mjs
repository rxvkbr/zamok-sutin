// Китайська версія: повнота словника, знаки в шрифті й сама гра за адресою з #zh.
//
//   node tests/zh-hans.mjs             усі перевірки
//   node tests/zh-hans.mjs --static    лише словник і шрифт, без браузера
//   node tests/zh-hans.mjs --shots     ще й скриншоти в test-artifacts/zh-*.png
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fails = [];
const check = (name, ok, info = '') => { console.log((ok ? 'ok    ' : 'FAIL  ') + name + (info ? '   ' + info : ''));
  if (!ok) { fails.push(name); if (process.env.GITHUB_ACTIONS) console.log('::error title=zh-hans::' + (name + ': ' + info).replace(/\r?\n/g, ' ').slice(0, 900)); } };
const CYR = /[\u0400-\u04ff]/;

// ---------- словник ----------
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const literal = (start, end) => { const a = html.indexOf(start) + start.length - 1; return vm.runInNewContext('(' + html.slice(a, html.indexOf(end, a) + end.length - 1) + ')'); };
const EN = literal('const EN={', '\n  };'), ZH = literal('const ZH={', '\n  };'), UI = literal('const UI_ZH=[', ']];');
for (let at = 0; (at = html.indexOf('Object.assign(EN,{', at)) >= 0; at++) {   // секції дописують свої рядки в EN
  const a = at + 'Object.assign(EN,'.length; let depth = 0, quote = null, j = a;
  for (; ; j++) { const c = html[j]; if (quote) { if (c === '\\') j++; else if (c === quote) quote = null; } else if (c === '"' || c === "'") quote = c; else if (c === '{') depth++; else if (c === '}' && !--depth) break; }
  Object.assign(EN, vm.runInNewContext('(' + html.slice(a, j + 1) + ')'));
}
const keys = Object.keys(EN);
check('кожен рядок має китайський переклад', keys.length > 1100 && keys.every(k => k in ZH), keys.filter(k => !(k in ZH)).slice(0, 5).join(' | ') || keys.length + ' рядків');
check('у китайському словнику немає зайвих рядків', Object.keys(ZH).every(k => k in EN), Object.keys(ZH).filter(k => !(k in EN)).slice(0, 5).join(' | '));
check('у перекладі немає кирилиці', ![...Object.values(ZH), ...UI.map(r => r[2])].some(v => CYR.test(v)));
const tags = s => (s.match(/<[^>]+>|✦|⤒/g) || []).sort().join();
check('теги й знаки кнопок ті самі', keys.every(k => tags(ZH[k] || '') === tags(k)), keys.filter(k => tags(ZH[k] || '') !== tags(k)).slice(0, 5).join(' | '));
check('розмітка для обох мов торкається тих самих місць', ((en, zh) => en.every(s => zh.includes(s)))([...html.slice(html.indexOf('LANG===\'zh\'?UI_ZH:['), html.indexOf(']){ const el=document.querySelector(sel)')).matchAll(/\['((?:#|label)[^']+)',/g)].map(m => m[1]), UI.map(r => r[0])));

// ---------- шрифт ----------
const glyphs = new Set(fs.readFileSync(path.join(root, 'fonts', 'sutin-kai.txt'), 'utf8'));
const short = [...Object.values(ZH), ...UI.map(r => r[2]), ...[...html.matchAll(/Z:'(.)'/g)].map(m => m[1])].filter(v => v.length <= 16).join('');   // те саме правило, що в tools/build-kai.py
const lost = [...new Set([...short].filter(c => c >= '\u2e80' && !glyphs.has(c)))];
check('усі знаки назв є в шрифті', !lost.length, lost.length ? 'запусти tools/build-kai.py, бракує: ' + lost.join('') : glyphs.size + ' знаків');
check('ліцензія лежить поруч зі шрифтом', /SIL OPEN FONT LICENSE Version 1\.1/.test(fs.readFileSync(path.join(root, 'fonts', 'OFL.txt'), 'utf8')));

if (!process.argv.includes('--static')) await play().catch(e => check('перевірка дійшла до кінця', false, e.message));
console.log(fails.length ? '\nПРОВАЛЕНО: ' + fails.length + '\n- ' + fails.join('\n- ') : '\nКитайська версія: усе пройдено.');
process.exit(fails.length ? 1 : 0);

// ---------- гра ----------
async function play() {
  process.env.PORT = process.env.PORT || '8137';
  await import('../tools/serve.mjs');   // з file:// браузер може не віддати шрифт, тож граємо з локального сервера
  const url = 'http://localhost:' + process.env.PORT + '/';
  const { chromium } = await import('playwright');
  const shots = process.argv.includes('--shots'), outDir = path.join(root, 'test-artifacts');
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chromium' }),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const three = path.join(root, 'node_modules', 'three', 'build', 'three.min.js'), errors = [], fontHits = [];
  const open = async locale => { const p = await browser.newPage({ viewport: { width: 800, height: 450 }, locale }); p.setDefaultNavigationTimeout(120000);
    await p.addInitScript(() => { window.__sutinDtMax = 0.1; window.__sutinNoDom = true; });
    // Вимірювач рівня: слухає те, що гра віддає в динаміки. Звучання він не оцінює. Вікно довге (0,7 с), бо на повільній машині кадр може тривати довше за саму ноту.
    await p.addInitScript(() => { const c = AudioNode.prototype.connect; AudioNode.prototype.connect = function (d, ...a) { const r = c.call(this, d, ...a);
      if (d instanceof AudioDestinationNode) { const an = this.context.createAnalyser(); an.fftSize = 32768; c.call(this, an); window.__level = an; } return r; }; });
    p.on('pageerror', e => errors.push(e.message));
    p.on('request', r => { if (/sutin-kai/.test(r.url())) fontHits.push(locale); });
    if (fs.existsSync(three)) await p.route('**/three.min.js', r => r.fulfill({ path: three, contentType: 'application/javascript' }));
    await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    return p; };
  const ready = p => p.waitForFunction(() => window.__g && window.__g.lang, null, { timeout: 120000 });
  const lang = p => p.evaluate(() => window.__g.lang);

  // Гравець із китайським браузером поки не бачить чернетки: ні сам собою, ні через перемикач.
  const cn = await open('zh-CN');
  await cn.goto(url); await ready(cn);
  check('китайський браузер поки отримує англійську', (await lang(cn)) === 'en', await lang(cn));
  check('перемикач поки не пропонує китайської', (await cn.textContent('#btnLang')) === 'Українською', await cn.textContent('#btnLang'));
  check('без #zh шрифт не вантажиться', !fontHits.length, fontHits.join());
  await cn.close();

  const p = await open('uk-UA');
  const snap = name => shots ? p.screenshot({ path: path.join(outDir, 'zh-' + name + '.png') }) : null;
  const text = sel => p.textContent(sel), g = (fn, a) => p.evaluate(fn, a);
  /** Видимий текст кирилицею: його в китайській версії бути не має. */
  const leftovers = () => g(() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) { const e = n.parentElement; if (e && !/^(SCRIPT|STYLE)$/.test(e.tagName) && e.id !== 'btnLang' && e.offsetParent && /[\u0400-\u04ff]/.test(n.nodeValue)) out.push(n.nodeValue.trim()); } return out; });
  await p.goto(url); await ready(p);
  await p.evaluate(() => localStorage.setItem('sutin.lang', 'uk'));
  await p.goto(url + '#zh'); await p.reload(); await ready(p);
  check('адреса з #zh відкриває китайську', (await lang(p)) === 'zh' && (await g(() => document.documentElement.lang)) === 'zh-Hans');
  check('чернетку позначено на старті', /草稿/.test(await text('#start .kick')) && (await text('#start h1')) === '薄暮');
  check('шрифт завантажився до малювання табличок', await g(() => [...document.fonts].some(f => /Sutin Kai/.test(f.family) && f.status === 'loaded')));
  check('на старті немає кирилиці', !(await leftovers()).length, (await leftovers()).join(' | '));
  await snap('1-start');
  await p.click('#btnStart'); await p.waitForFunction(() => window.__g.state === 'play', null, { timeout: 60000 });
  await p.waitForTimeout(1500); await snap('2-hall');
  await g(() => window.__g.trigger('statue')); await p.waitForTimeout(400);
  await p.waitForFunction(() => window.__g.state === 'talk', null, { timeout: 60000 }).catch(() => {});
  check('засновниця говорить китайською', /薄暮/.test(await text('#talkWho')) && !CYR.test(await text('#talkText')), await text('#talkText'));
  await snap('3-talk');
  for (let i = 0; i < 12 && (await g(() => window.__g.state)) === 'talk'; i++) { await p.keyboard.press('Space'); await p.waitForTimeout(250); }
  check('рядок мети китайською, з позначкою точки', /乙 · 咒语教室：/.test(await text('#goal')), await text('#goal'));
  await g(() => { const G = window.__g, e = Object.values(G.cardEnts)[0]; if (e) G.collectCard(e); for (const n of [1, 3, 8, 10]) G.S.cards.add(n); });
  await p.waitForTimeout(600); check('нова картка китайською', (await g(() => document.getElementById('reveal').hidden)) || /·/.test(await text('#revName')), await text('#revName')); await snap('4-card');
  await p.keyboard.press('Escape'); await p.waitForFunction(() => window.__g.state === 'pause', null, { timeout: 60000 });
  check('меню паузи китайською', (await text('#pause h2')) === '暂停' && (await text('#mLangV')) === '中文（草稿）');
  for (const [btn, name] of [['#mCards', '5-cards'], ['#mMap', '6-map'], ['#mDiary', '7-diary'], ['#mRazom', '8-together']]) {
    await p.click(btn); await p.waitForTimeout(500); await snap(name);
    const cyr = await leftovers(); check('розділ ' + name.slice(2) + ' без кирилиці', !cyr.length, cyr.slice(0, 4).join(' | '));
  }
  const wide = await g(() => [...document.querySelectorAll('#menu button, #menu .row')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
  check('пункти меню вміщаються', !wide.length, wide.join(' | '));
  // Звук: рівні меню, нічної музики й заклять. Мають бути чутні й не впиратися в стелю.
  // Звук запускається вже тоді, коли вимірювач слухає: між двома окремими викликами повільний кадр устигав з'їсти цілу ноту.
  const level = (p, ms, fx) => p.evaluate(([ms, fx]) => new Promise(done => { const an = window.__level, b = new Float32Array(an.fftSize); let peak = 0, sum = 0, n = 0;
    const read = () => { an.getFloatTimeDomainData(b); for (const x of b) { peak = Math.max(peak, Math.abs(x)); sum += x * x; n++; } };
    const id = setInterval(read, 200); if (fx) window.__g.Snd[fx](1); setTimeout(() => { clearInterval(id); read(); done({ peak: +peak.toFixed(3), rms: +Math.sqrt(sum / n).toFixed(4) }); }, ms); }), [ms, fx]);
  const loud = async (p, tag) => { const out = { menu: await level(p, 11000) }; await p.evaluate(() => window.__g.setPaused(false)); await p.waitForTimeout(3000); out.night = await level(p, 20000);
    for (const s of ['cast', 'radiance', 'lift', 'shield', 'card', 'spark']) { out[s] = await level(p, 1500, s); await p.waitForTimeout(1500); } const line = tag + ' ' + JSON.stringify(out); console.log(line); if (process.env.GITHUB_ACTIONS) console.log('::notice title=levels::' + line); return out; };
  const zhLoud = await loud(p, 'рівні zh');
  check('усі звуки ночі чутні й не перевантажені', Object.values(zhLoud).every(l => l.peak > 0.008 && l.peak < 1), JSON.stringify(zhLoud));
  // Музична кімната: сім струн, мелодія-загадка за номерами струн.
  await g(() => { const G = window.__g, q = G.P(43, 24); G.hero.x = q.x; G.hero.z = q.z; });
  await g(() => { for (const k of [0, 2, 4, 2, 0]) G_hit(k); function G_hit(k) { window.__g.music.chimes[k].it.onHit(); } });
  await p.waitForFunction(() => window.__g.S.trig.has('tune1'), null, { timeout: 60000 }).catch(() => {});
  check('перша мелодія зіграна на струнах', await g(() => window.__g.S.trig.has('tune1')) && (await g(() => window.__g.music.chimes[0].it.name)) === 'Перша струна');
  // Сад Сучжоу: інший вигляд, але та сама сітка й ті самі колізії, що в українській грі.
  const look = async (name, cx, cz, yaw) => { await g(([cx, cz, yaw]) => { const G = window.__g, q = G.P(cx, cz); G.hero.x = q.x; G.hero.z = q.z; G.hero.y = 0; G.hero.yaw = yaw; G.cam.yaw = yaw; }, [cx, cz, yaw]); await p.waitForTimeout(1500); await snap(name); };
  await look('9-music', 45, 25, Math.PI); await look('10-garden', 46, 68, Math.PI); await look('11-gate', 46, 61, Math.PI);
  await g(() => { for (const k of [1, 2, 3]) window.__g.trigger('lever' + k); });
  // Містки піднімаються за часом гри, а він на повільній машині тече повільніше за годинник, тож чекаємо самих містків.
  const bridges = () => window.__g.S.trig.has('bridgeAll') && [72, 73, 74].every(z => window.__g.baseH[window.__g.idx(46, z)] === 0);
  await p.waitForFunction(bridges, null, { timeout: 120000 }).catch(() => {}); await look('12-lake', 46, 70, 0);
  check('три містки піднялися й тримають героя', await g(bridges), await g(() => window.__g.state + ' ' + [72, 73, 74].map(z => window.__g.baseH[window.__g.idx(46, z)]).join()));
  // Обсерваторія, портрети, сніговий лев і ластівки: ті самі механізми, інший вигляд.
  await g(() => { for (const id of ['snow0', 'snow1', 'snow2', 'star1', 'pt0', 'crane0']) window.__g.trigger(id); });
  const lion = () => window.__sutinNight.snowman.alive && window.__sutinNight.snowman.parts.length === 3;   // кулі теж котяться за часом гри
  await p.waitForFunction(lion, null, { timeout: 120000 }).catch(() => {});
  check('сніговий лев ожив із трьох куль', await g(lion));
  check('сузір’я, портрет і ластівка спрацювали', await g(() => ['star1', 'pt0', 'crane0'].every(id => window.__g.S.trig.has(id))));
  await look('13-lion', 6, 21, 0); await look('14-portraits', 80, 6, Math.PI); await look('15-stars', 38, 40, Math.PI); await look('16-swallows', 20, 19, Math.PI); await look('17-owl', 41, 62, Math.PI);
  // Збереження спільне для всіх мов, а чернетка не запам'ятовується.
  await p.waitForFunction(() => /statue/.test(localStorage.getItem('sutin.castle.v1') || ''), null, { timeout: 60000 }).catch(() => {});
  check('поступ китайської гри збережено під тим самим ключем', await g(() => /statue/.test(localStorage.getItem('sutin.castle.v1') || '')));
  await p.goto('about:blank'); await p.goto(url); await ready(p);
  check('без #zh повертається збережена мова', (await lang(p)) === 'uk', await lang(p));
  check('українською поступ на місці', await g(() => window.__g.S.trig.has('statue')));
  check('українська гра звучить по-старому', (await g(() => window.__g.suzhou)) === false);
  await p.goto('about:blank'); await p.goto(url + '#sad'); await ready(p);
  check('#sad дає ту саму ніч з українським текстом', (await lang(p)) === 'uk' && (await g(() => window.__g.suzhou)) === true);
  await p.close();   // далі порівнюємо дві свіжі гри, і третя не має забирати в них процесор
  const shape = q => q.evaluate(() => { const G = window.__g, r = v => Math.round(v * 1000) / 1000; return { zone: G.zone.join(''), solid: G.solid.join(''), circles: JSON.stringify(G.circles.map(c => [r(c.x), r(c.z), r(c.r)])), targets: G.interactables.length, sparks: JSON.stringify(G.sparkList.length) }; });
  const twins = []; for (const hash of ['#zh', '#uk']) { const q = await open('uk-UA'); await q.goto(url + hash); await ready(q); twins.push(await shape(q)); await q.close(); }
  const differ = Object.keys(twins[0]).filter(k => twins[0][k] !== twins[1][k]);
  check('сітка, колізії, цілі й іскри однакові в обох виглядах', !differ.length, differ.join());
  check('китайська версія без помилок', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
}
