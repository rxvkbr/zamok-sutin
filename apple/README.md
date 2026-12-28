# Застосунок для Apple

Проєкт Xcode `ZamokSutin.xcodeproj`: застосунок для iPhone, iPad і Mac та розширення `SutinWidgets` з віджетами й Live Activity.

| Тека | Що там |
| --- | --- |
| `App/` | застосунок: `WKWebView` з грою, міст `Bridge`, Live Activity, Game Center (`GameCenter.swift`) і гра разом через Game Center (`Together.swift`) |
| `Widgets/` | віджети «Остання картка», «Колекція» і Dynamic Island |
| `Shared/` | спільні типи й шляхи App Group |
| `Web/three.min.js` | Three.js 0.149.0, щоб гра йшла без мережі |
| `Web/mqtt.min.js` | mqtt.js 5.16.1 для «Гри разом»; збирання підставляє його замість адреси на CDN |
| `Config/` | Info.plist розширення й entitlements |
| `App/GameCenter.json` | досягнення й таблиці лідерів: ідентифікатори, бали, тексти, з якою подією гри пов’язані |
| `GameCenter/images/` | значки досягнень 512 × 512, малює `tools/make-badges.py` |
| `tools/gamecenter.swift` | заносить досягнення, таблиці й значки в App Store Connect |
| `tools/stamp-version.sh` | ставить версію з `package.json` і номер збірки під час Archive |
| `App/PrivacyInfo.xcprivacy` | privacy manifest: застосунок читає `UserDefaults` лише для себе |
| `tools/make-icon.py` | малює іконку й усі її розміри: `python3 tools/make-icon.py` (потрібен Pillow) |
| `tools/store-shots.mjs` | знімає скриншоти для App Store з підписами: `node apple/tools/store-shots.mjs` |
| `AppStore/` | тексти сторінки в App Store, політика приватності, готові скриншоти |

## Зібрати

Відкрити проєкт у Xcode й натиснути Run, або з термінала:

```bash
xcodebuild -project ZamokSutin.xcodeproj -scheme ZamokSutin -destination 'platform=iOS Simulator,name=iPhone 18 Pro' build
```

`index.html` з кореня репозиторію копіюється в пакет під час кожного збирання, тож зміни гри потрапляють у застосунок самі.

## Викласти в TestFlight і App Store

Команда розробника `G52558SB6U`, ідентифікатори `com.rxvkbr.zamoksutin` і `com.rxvkbr.zamoksutin.widgets`, App Group `group.com.rxvkbr.zamoksutin`.

Один раз на Mac:

- `sudo xcode-select -s /Applications/Xcode.app`, щоб термінал і скрипти брали той самий Xcode.
- Xcode → Settings → Accounts: увійти в Apple ID команди `G52558SB6U`.
- Для Mac-версії: Signing & Capabilities → Register Device, щоб цей Mac був у команді.

Кожне викладання:

- Підтягнути гілку `apple-app`: `git pull`.
- Відкрити `apple/ZamokSutin.xcodeproj`. Саме `.xcodeproj`: CocoaPods тут немає, workspace не потрібен.
- Угорі вибрати схему `ZamokSutin` і призначення **Any iOS Device (arm64)**.
- Product → Archive.
- В Organizer: Distribute App → TestFlight & App Store → Distribute.
- Для Mac: призначення **Any Mac**, знову Product → Archive і Distribute App.
- Збірка з’являється в TestFlight за 10–30 хвилин.

Версію й номер збірки руками не міняй. Фаза «Stamp version and build» бере версію з `package.json`, а під час Archive ставить номер збірки з часу UTC, як-от `261212.1530`. Застосунок і віджети отримують однаковий номер, як вимагає App Store. Xcode Cloud підставляє свій `CI_BUILD_NUMBER`.

Якщо щось пішло не так:

- «Signing requires a development team»: у Signing & Capabilities вибрати команду для обох цілей, `ZamokSutin` і `SutinWidgets`.
- «Bundle version already used»: зачекати хвилину й зробити Archive ще раз, номер буде новий.
- «Train version is closed»: ця версія вже в App Store, тож підняти `version` у `package.json`.
- Перевірити без Xcode-вікна: `xcodebuild -project apple/ZamokSutin.xcodeproj -scheme ZamokSutin -destination 'generic/platform=iOS' archive -archivePath /tmp/Sutin.xcarchive`.

Налаштування, на яких уже спотикалися з іншим застосунком, тут стоять заздалегідь, а `tests/apple-config.mjs` у CI стежить, щоб вони не загубились: команда в обох цілях, `ENABLE_USER_SCRIPT_SANDBOXING = NO`, спільна схема для Xcode Cloud, `App/PrivacyInfo.xcprivacy`, іконка без прозорості, Game Center і пісочниця в entitlements.

## Game Center

Гра після кожного збереження шле застосунку прогрес, а `App/GameCenter.swift` звіряє його з `App/GameCenter.json`: досягнення за картки (з відсотком поступу), кімнати, таємниці, бочки, плащі й мапу, та дві таблиці лідерів, «Картки чаклунів» і «Іскри». Таблиця карток несе знайдені картки в полі context, тож панель «Друзі» в паузі показує колекції друзів без власного сервера. «Гра разом» у застосунку має ще одну кнопку: «Покликати друга з Game Center». `App/Together.swift` відкриває запрошення лише для друзів (до чотирьох гравців) і пересилає повідомлення гри через `GKMatch`; якщо мультиплеєр вимкнено в Екранному часі, кнопки немає. Перевірити це можна лише на двох пристроях із різними Apple ID. Вхід у Game Center не обов’язковий: якщо гравець відмовиться, гра йде як раніше, лише без «Друзів» і «Досягнень» у паузі.

Завести все в App Store Connect одним запуском:

1. App Store Connect → Users and Access → Integrations → App Store Connect API → «+», роль App Manager. Завантаж файл `AuthKey_<ID>.p8` і скопіюй Issuer ID зі сторінки.
2. З кореня репозиторію:

```bash
swift apple/tools/gamecenter.swift --key ~/Downloads/AuthKey_<ID>.p8 --issuer <Issuer ID>
```

Скрипт можна запускати повторно: наявне він оновлює, а не дублює. `--dry-run` лише показує, що змінилося б.

Нові досягнення й таблиці Apple перевіряє разом із версією застосунку. Щоб покласти їх у чернетку ревʼю:

```bash
swift apple/tools/gamecenter.swift --key ~/Downloads/AuthKey_<ID>.p8 --issuer <Issuer ID> --add-to-review
```

Скрипт знаходить чернетку для iOS (`--platform MAC_OS` для Mac) або створює її, якщо її немає, і додає туди версії всіх досягнень і таблиць із `GameCenter.json`, які чекають на ревʼю. Те, що вже лежить у чернетці, пропускає. На ревʼю він нічого не відправляє: версію застосунку в ту саму чернетку додає Add for Review на сторінці версії, а Submit for Review натискаєш сам. З `--dry-run` лише показує, що додав би. Після першого живого релізу досягнення вже не видалити, тож ідентифікатори в `GameCenter.json` не перейменовуй.
