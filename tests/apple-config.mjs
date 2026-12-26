// Перевіряє проєкт Xcode у apple/ на граблі, через які збірка чи аплоуд у App Store Connect ламаються вже на Mac.
// Xcode тут не запускається: це лише статичні перевірки й прогін скрипта номера збірки з підробленим PlistBuddy.
import { readFileSync, existsSync, readdirSync, mkdtempSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const apple = join(root, 'apple');
const read = p => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n'); // на Windows git може дати CRLF
let failed = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) failed++; };

if (!existsSync(join(apple, 'ZamokSutin.xcodeproj'))) { console.log('apple/ немає, пропускаю'); process.exit(0); }

const pbx = read('apple/ZamokSutin.xcodeproj/project.pbxproj');
check(count(pbx, '{') === count(pbx, '}') && count(pbx, '(') === count(pbx, ')'), 'project.pbxproj: дужки збалансовані');

// Налаштування обох цілей (застосунок і віджети), Debug і Release.
const targetConfigs = ['5A170000000000000000001B', '5A170000000000000000001C', '5A170000000000000000001E', '5A170000000000000000001F']
  .map(id => { const m = pbx.match(new RegExp(id + ' /\\* \\w+ \\*/ = \\{[\\s\\S]*?buildSettings = \\{([\\s\\S]*?)\\n\\t\\t\\t\\};')); return m ? m[1] : ''; });
check(targetConfigs.every(Boolean), 'знайдено 4 конфігурації цілей');
const setting = (cfg, key) => { const m = cfg.match(new RegExp('\\n\\s*' + key + ' = ([^;]+);')); return m ? m[1].replace(/"/g, '') : undefined; };
for (const key of ['DEVELOPMENT_TEAM', 'CURRENT_PROJECT_VERSION', 'MARKETING_VERSION', 'CODE_SIGN_STYLE']) {
  const vals = new Set(targetConfigs.map(c => setting(c, key)));
  check(vals.size === 1 && !vals.has(undefined), `${key} однаковий в обох цілях і конфігураціях (${[...vals].join(', ')})`);
}
check(targetConfigs.every(c => setting(c, 'ENABLE_USER_SCRIPT_SANDBOXING') === 'NO'), 'ENABLE_USER_SCRIPT_SANDBOXING = NO: скрипти збирання можуть читати index.html і package.json');
check(!/CocoaPods|Pods-|\.xcworkspace/.test(pbx), 'без CocoaPods: відкривати можна сам ZamokSutin.xcodeproj');

// Фази номера збірки в обох цілях.
check(/5A1700000000000000000020[\s\S]*stamp-version\.sh\\" widget/.test(pbx), 'SutinWidgets ставить версію й номер збірки');
check(/5A1700000000000000000021[\s\S]*stamp-version\.sh\\" app/.test(pbx), 'ZamokSutin бере номер збірки з розширення');
check(/5A170000000000000000000F \/\* Embed Foundation Extensions \*\/,\s*5A1700000000000000000021/.test(pbx), 'фаза номера в застосунку йде після вбудовування віджетів');
check(existsSync(join(apple, 'tools/stamp-version.sh')), 'apple/tools/stamp-version.sh є');

// Спільна схема потрібна Xcode Cloud і xcodebuild на чистому клоні.
const schemePath = 'apple/ZamokSutin.xcodeproj/xcshareddata/xcschemes/ZamokSutin.xcscheme';
check(existsSync(join(root, schemePath)) && read(schemePath).includes('BlueprintIdentifier = "5A170000000000000000000A"'), 'спільна схема ZamokSutin є в репозиторії');
const scheme = existsSync(join(root, schemePath)) ? read(schemePath) : '';
check(/<ArchiveAction\s+buildConfiguration = "Release"/.test(scheme), 'Archive у схемі збирає Release');

// Entitlements: валідні ключі, без дублів, потрібні можливості.
const ent = {};
for (const f of readdirSync(join(apple, 'Config')).filter(f => f.endsWith('.entitlements'))) {
  const text = read('apple/Config/' + f);
  const keys = [...text.matchAll(/<key>([^<]+)<\/key>/g)].map(m => m[1]);
  check(keys.length === new Set(keys).size, `${f}: ключі не повторюються`);
  ent[f] = new Set(keys);
}
check(ent['App-iOS.entitlements']?.has('com.apple.developer.game-center') && ent['App-macOS.entitlements']?.has('com.apple.developer.game-center'), 'Game Center увімкнено для iOS і Mac');
check(ent['App-macOS.entitlements']?.has('com.apple.security.app-sandbox') && ent['Widgets-macOS.entitlements']?.has('com.apple.security.app-sandbox'), 'на Mac застосунок і віджети в пісочниці (вимога Mac App Store)');
check(ent['App-macOS.entitlements']?.has('com.apple.security.network.client'), 'на Mac є вихід у мережу для «Гри разом» і Game Center');

// Privacy manifest: без нього App Store Connect відхиляє збірку, що читає UserDefaults (ITMS-91053).
const usesDefaults = readdirSync(join(apple, 'App')).filter(f => f.endsWith('.swift')).some(f => read('apple/App/' + f).includes('UserDefaults'));
const privacy = existsSync(join(apple, 'App/PrivacyInfo.xcprivacy')) ? read('apple/App/PrivacyInfo.xcprivacy') : '';
check(!usesDefaults || privacy.includes('NSPrivacyAccessedAPICategoryUserDefaults'), 'PrivacyInfo.xcprivacy пояснює UserDefaults');

// Іконка iOS 1024 без альфа-каналу, інакше аплоуд відхиляють.
const icon = readFileSync(join(apple, 'App/Assets.xcassets/AppIcon.appiconset/icon-1024.png'));
check(icon[25] === 2, 'іконка iOS 1024 без прозорості (PNG RGB)');

// Фаза «Bundle the game» підміняє адреси CDN; якщо вони змінились, збірка на Mac падає.
const html = read('index.html');
check(html.includes('https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js') && html.includes('https://cdn.jsdelivr.net/npm/mqtt@5.16.1/dist/mqtt.min.js'), 'index.html містить адреси CDN, які підміняє збирання');

check(/mkdir -p \\"\$DEST\/fonts\\"/.test(pbx) && ['sutin-kai.woff2', 'OFL.txt'].every(f => pbx.includes('fonts/' + f + '\\"') && existsSync(join(root, 'fonts', f))), 'збирання кладе в застосунок китайський шрифт разом із ліцензією');
// Китайські тексти ще не вичитав носій мови: вони лежать у маніфесті, але в App Store Connect не йдуть.
const zhOpen = /const ZH_OPEN=true/.test(html), zhUploads = /let locales = \[[^\]]*"zh"/.test(read('apple/tools/gamecenter.swift'));
check(zhOpen || !zhUploads, 'поки китайська чернетка, gamecenter.swift її не вивантажує');

const version = JSON.parse(read('package.json')).version;
check(/^\d+(\.\d+){0,2}$/.test(version), `версія з package.json годиться для App Store (${version})`);

// Прогін скрипта номера збірки з підробленим PlistBuddy (на Windows немає sh, пропускаю).
if (process.platform !== 'win32') {
  const dir = mkdtempSync(join(tmpdir(), 'sutin-stamp-'));
  const fake = join(dir, 'PlistBuddy');
  writeFileSync(fake, `#!/bin/sh
# Підробка: plist це текст «Ключ=значення».
cmd="$2"; f="$3"; set -- $cmd; op="$1"; key="\${2#:}"
case "$op" in
  Print) v=$(sed -n "s/^$key=//p" "$f"); [ -n "$v" ] || exit 1; echo "$v" ;;
  Set) grep -q "^$key=" "$f" || exit 1; sed -i.bak "s/^$key=.*/$key=$3/" "$f" ;;
  Add) echo "$key=$4" >> "$f" ;;
esac
`);
  chmodSync(fake, 0o755);
  const mk = (sub, text) => { const p = join(dir, sub); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); return p; };
  const wPlist = mk('build/ZamokSutin.app/PlugIns/SutinWidgets.appex/Info.plist', 'CFBundleShortVersionString=0.29\nCFBundleVersion=1\n');
  const aPlist = mk('build/ZamokSutin.app/Info.plist', 'CFBundleShortVersionString=0.29\nCFBundleVersion=1\n');
  const run = (mode, plist, extra) => execFileSync('sh', [join(apple, 'tools/stamp-version.sh'), mode], {
    env: { ...process.env, PLISTBUDDY: fake, SRCROOT: apple, TARGET_BUILD_DIR: join(dir, 'build'), INFOPLIST_PATH: plist, PLUGINS_FOLDER_PATH: 'ZamokSutin.app/PlugIns', ...extra },
    encoding: 'utf8' });
  const get = (p, k) => (readFileSync(p, 'utf8').match(new RegExp('^' + k + '=(.*)$', 'm')) || [])[1];

  run('widget', 'ZamokSutin.app/PlugIns/SutinWidgets.appex/Info.plist', { ACTION: 'build' });
  check(get(wPlist, 'CFBundleVersion') === '1' && get(wPlist, 'CFBundleShortVersionString') === version, 'звичайне збирання: версія з package.json, номер не чіпає');

  run('widget', 'ZamokSutin.app/PlugIns/SutinWidgets.appex/Info.plist', { ACTION: 'install' });
  run('app', 'ZamokSutin.app/Info.plist', { ACTION: 'install' });
  const b = get(wPlist, 'CFBundleVersion');
  check(/^\d{6}\.([1-9]\d{0,3}|0)$/.test(b), `Archive: номер збірки з часу, без нулів спереду (${b})`);
  check(get(aPlist, 'CFBundleVersion') === b && get(aPlist, 'CFBundleShortVersionString') === version, 'Archive: застосунок і віджети мають однакові версію й номер');

  run('widget', 'ZamokSutin.app/PlugIns/SutinWidgets.appex/Info.plist', { ACTION: 'install', CI_BUILD_NUMBER: '57' });
  check(get(wPlist, 'CFBundleVersion') === '57', 'Xcode Cloud: номер збірки з CI_BUILD_NUMBER');
}

function count(s, ch) { return s.split(ch).length - 1; }
if (failed) { console.log(`\n${failed} перевірок проєкту Xcode не пройшли`); process.exit(1); }
console.log('\nПроєкт Xcode: усе на місці');
