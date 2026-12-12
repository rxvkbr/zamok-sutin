# Застосунок для Apple

Проєкт Xcode `ZamokSutin.xcodeproj`: застосунок для iPhone, iPad і Mac та розширення `SutinWidgets` з віджетами й Live Activity.

| Тека | Що там |
| --- | --- |
| `App/` | застосунок: `WKWebView` з грою, міст `Bridge`, Live Activity |
| `Widgets/` | віджети «Остання картка», «Колекція» і Dynamic Island |
| `Shared/` | спільні типи й шляхи App Group |
| `Web/three.min.js` | Three.js 0.149.0, щоб гра йшла без мережі |
| `Web/mqtt.min.js` | mqtt.js 5.16.1 для «Гри разом»; збирання підставляє його замість адреси на CDN |
| `Config/` | Info.plist розширення й entitlements |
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
