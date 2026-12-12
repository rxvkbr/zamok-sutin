# Сторінка в App Store

Тексти для App Store Connect: застосунок → Розповсюдження → вкладка версії. Основна мова застосунку українська, англійська додається як друга локалізація (App Information → Localizable Information → «+»).

Ліміти App Store перевірені скриптом: назва й підзаголовок до 30 символів, рекламний текст до 170, ключові слова до 100, опис до 4000.

## Загальне (App Information)

| Поле | Значення |
| --- | --- |
| Primary Language | Ukrainian |
| Category | Games → Adventure; друга: Games → Puzzle |
| Content Rights | Не містить чужого контенту (Does not contain third-party content) |
| Age Rating | усі відповіді «None» / «No» → 4+ |
| Price | Free |
| App Privacy | Data Not Collected |
| Privacy Policy URL | https://github.com/rxvkbr/zamok-sutin/blob/main/apple/AppStore/privacy.md |
| Support URL | https://github.com/rxvkbr/zamok-sutin/issues |
| Copyright | 2026 Andrii |

Посилання на політику приватності запрацює, коли гілку з цим файлом зіллють у `main`.

## Українська

**Name (30)**

```
Замок Сутінь
```

**Subtitle (30)**

```
Нічна школа магії без поспіху
```

**Promotional Text (170)**

```
Нічний замок школи магії чекає на тебе. Пускай закляття, відчиняй схованки, збирай 36 карток чаклунів разом із лисичкою Жарівкою. Без реклами, таймерів і покарань.
```

**Keywords (100)**

```
магія,замок,чарівник,закляття,загадки,пригода,картки,лисичка,затишна,спокійна,дитяча,українська
```

**Description**

```
Замок Сутінь — нічна школа магії, яка рада тебе бачити.

Тут ніхто не квапить. Ходи коридорами, у яких горять факели, піднімайся на галереї, зазирай у бібліотеку, оранжерею, кухню й обсерваторію. У кожній кімнаті своя таємниця, а за кожною таємницею картка чаклуна з коротенькою історією.

ЩО ТУТ РОБИТИ
• Пускати Іскру: вона сама знаходить ціль і запалює ліхтарі, дзвонить у дзвони, відчиняє скрині.
• Запалювати Сяйво в темних залах і ставити Щит у Дуельному клубі.
• Розгадувати загадки: ловити промені дзеркалами, складати мелодії, пекти хліб, пускати паперові кораблики й водити світлячків.
• Грати в схованки з лисичкою Жарівкою, яка ходить слідом і радіє кожній знахідці.
• Збирати 36 карток чаклунів, переодягатися, вести щоденник і дивитися на мапу замку.

ЧОМУ ТУТ СПОКІЙНО
• Немає життів, таймерів і «гру закінчено».
• Знайдене лишається знайденим.
• Кожна дія дістає відповідь: звук, іскри, тепле слово.
• Жодної реклами, покупок і нагадувань.

Грається з дотику, клавіатури чи геймпада. На iPhone, iPad і Mac, українською та англійською, без інтернету. Віджети показують останню знайдену картку й колекцію.
```

**What's New (перша версія)**

```
Перша версія Замку Сутінь у App Store. Гарних тобі прогулянок замком.
```

**Підписи на скриншотах** (уже вшиті в картинки)

1. Нічний замок, де на тебе чекають
2. Загадки без поспіху і без покарань
3. Десятки кімнат, і в кожній таємниця
4. Закляття, що світять у темних залах
5. Лисичка Жарівка складе компанію
6. Знайдене лишається знайденим
7. 36 карток чаклунів у твоїй колекції

## English

**Name (30)**

```
Zamok Sutin: Twilight Castle
```

**Subtitle (30)**

```
A cozy night school of magic
```

**Promotional Text (170)**

```
A night castle school of magic is waiting for you. Cast spells, open secret rooms and collect 36 wizard cards with Ember the fox. No ads, no timers, no penalties.
```

**Keywords (100)**

```
magic,castle,wizard,spells,puzzle,adventure,cards,fox,cozy,calm,relaxing,kids,explore,school
```

**Description**

```
Zamok Sutin is a night school of magic that is glad to see you.

Nobody rushes you here. Walk torch-lit corridors, climb to the galleries, peek into the library, the greenhouse, the kitchen and the observatory. Every room keeps a secret, and every secret hides a wizard card with a short story.

WHAT YOU DO
• Cast the Spark: it finds its own target and lights lanterns, rings bells and opens chests.
• Light Radiance in dark halls and raise a Shield in the Duel Club.
• Solve puzzles: bend light beams with mirrors, play tunes, bake bread, sail paper boats and guide fireflies.
• Play hide-and-seek with Ember the fox, who follows you around and cheers every find.
• Collect 36 wizard cards, change outfits, keep a diary and check the castle map.

WHY IT FEELS CALM
• No lives, no timers, no game over.
• What you find stays found.
• Every action gets a reply: a sound, sparks, a kind word.
• No ads, no purchases, no reminders.

Play with touch, keyboard or a game controller. On iPhone, iPad and Mac, in English and Ukrainian, fully offline. Widgets show your latest card and your collection.
```

**What's New (first version)**

```
The first App Store version of Zamok Sutin. Enjoy your walks around the castle.
```

## Скриншоти

Папка `screenshots/<мова>/<пристрій>/`, по 7 штук, у порядку номерів:

| Пристрій | Розмір | Куди в App Store Connect |
| --- | --- | --- |
| `iphone` | 2868×1320 | iPhone 6.9" Display (App Store сам зменшить для менших iPhone) |
| `ipad` | 2752×2064 | iPad 13" Display |
| `mac` | 2880×1800 | Mac |

Перезняти: `npm ci`, потім `node apple/tools/store-shots.mjs`. Сцени й підписи лежать на початку скрипта. Гра на знімках справжня, з трохи піднятою яскравістю, щоб нічні зали не губилися на сторінці магазину.
