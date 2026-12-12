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
| `tools/make-icon.py` | малює іконку й усі її розміри: `python3 tools/make-icon.py` (потрібен Pillow) |
| `tools/store-shots.mjs` | знімає скриншоти для App Store з підписами: `node apple/tools/store-shots.mjs` |
| `AppStore/` | тексти сторінки в App Store, політика приватності, готові скриншоти |

## Зібрати

Відкрити проєкт у Xcode й натиснути Run, або з термінала:

```bash
xcodebuild -project ZamokSutin.xcodeproj -scheme ZamokSutin -destination 'platform=iOS Simulator,name=iPhone 18 Pro' build
```

`index.html` з кореня репозиторію копіюється в пакет під час кожного збирання, тож зміни гри потрапляють у застосунок самі.

## Викласти в TestFlight

Команда розробника `G52558SB6U`, ідентифікатори `com.rxvkbr.zamoksutin` і `com.rxvkbr.zamoksutin.widgets`, App Group `group.com.rxvkbr.zamoksutin`. Перед першим викладанням у App Store Connect має бути запис застосунку з ідентифікатором `com.rxvkbr.zamoksutin`. Далі: Product → Archive, потім Distribute App → TestFlight & App Store. Для Mac Xcode ще просить зареєструвати цей Mac у команді (Signing & Capabilities → Register Device).

## Game Center

Гра після кожного збереження шле застосунку прогрес, а `App/GameCenter.swift` звіряє його з `App/GameCenter.json`: досягнення за картки (з відсотком поступу), кімнати, таємниці, бочки, плащі й мапу, та дві таблиці лідерів, «Картки чаклунів» і «Іскри». Таблиця карток несе знайдені картки в полі context, тож панель «Друзі» в паузі показує колекції друзів без власного сервера. «Гра разом» у застосунку має ще одну кнопку: «Покликати друга з Game Center». `App/Together.swift` відкриває запрошення лише для друзів (до чотирьох гравців) і пересилає повідомлення гри через `GKMatch`; якщо мультиплеєр вимкнено в Екранному часі, кнопки немає. Перевірити це можна лише на двох пристроях із різними Apple ID. Вхід у Game Center не обов’язковий: якщо гравець відмовиться, гра йде як раніше, лише без «Друзів» і «Досягнень» у паузі.

Завести все в App Store Connect одним запуском:

1. App Store Connect → Users and Access → Integrations → App Store Connect API → «+», роль App Manager. Завантаж файл `AuthKey_<ID>.p8` і скопіюй Issuer ID зі сторінки.
2. З кореня репозиторію:

```bash
swift apple/tools/gamecenter.swift --key ~/Downloads/AuthKey_<ID>.p8 --issuer <Issuer ID>
```

Скрипт можна запускати повторно: наявне він оновлює, а не дублює. `--dry-run` лише показує, що змінилося б. Після першого живого релізу досягнення вже не видалити, тож ідентифікатори в `GameCenter.json` не перейменовуй.
