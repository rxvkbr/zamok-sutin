# «Шлях учня» Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Центральний сюжет із восьми точок А–Є, що веде гравця через ключові механіки до альтанки на озері й картки № 41.

**Architecture:** Усе в `index.html`. Масив `STORY` описує точки; стан виводиться з `mech[id].done`. Хук у `trigger()` дає реплики-зв'язки, рядок `#goal` у HUD показує поточну мету, щоденник, мапа й сова читають той самий `storyNow()`. Новий механізм `storyEnd` на ліхтарі альтанки.

**Tech Stack:** Three.js r149 (CDN), Playwright-тест `tests/playthrough.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-12-shliakh-uchnia-design.md`

## Global Constraints

- Один файл `index.html`, без збирання й залежностей; `event.code` для клавіш.
- Новий механізм лише через `defMech`/`trigger`; гілка `inst===true` відновлює стан без звуку.
- Збереження `sutin.castle.v1`: лише нове поле `goal`; старі збереження відкриваються.
- Не більше 11 точкових джерел: ліхтар альтанки вже в пулі `lightsC`.
- Кожен новий український рядок має запис у `EN`; статична розмітка через `applyLang()`; не називати змінні `tr`.
- Без покарань і таймерів: незавершений шлях лише лагідно нагадує.

## Review Focus

- Старе збереження, де всі точки вже пройдені: рядок мети показує Є, альтанка спрацьовує з першого дотику.
- Точки пройдені не по порядку: мета завжди перша непройдена, репліка-зв'язка звучить лише для поточної.
- `storyEnd` у збереженні: ліхтар альтанки світить після перезавантаження, рядок мети схований.
- Статуя після запалення лишається ціллю Іскри: не перехоплює сусідні цілі в холі (зменшена дальність і вага).
- Англійська мова: рядок мети, щоденник і мітки зірочок перекладені.

---

### Task 1: Дані шляху, статуя, рядок мети, реплики-зв'язки

**Files:** Modify `index.html`, `tests/playthrough.mjs`

**Interfaces:**
- Produces: `STORY` (масив `{L,id,room,goal,how,cell}`), `storyNow(): entry|null`, `storyStep(id)`, `updGoal()`, `S.goal:boolean`.

- [ ] Тест у `castle()`: після `cast('Ліхтар статуї')` чекати `talk`, `talkThrough()`; перевірити `#goal` видимий і містить «Б.».
- [ ] Реалізувати `STORY`, `storyNow`, `storyStep` (виклик із `trigger()` лише для живого спрацювання й після готовності гри), `#goal` у HUD, репліки засновниці.
- [ ] `npm test`, коміт.

### Task 2: Пауза, щоденник, мапа, сова

- [ ] Тест у `pauseAndSave()`: `#diaryList .dy` = 29, перший розділ «Шлях учня»; перемикач `#mGoal` ховає `#goal` і переживає перезавантаження.
- [ ] Кнопка `mGoal` у паузі, поле `goal` у `serialize`/`applySave`, розділ щоденника, зірочка в `drawMap`, перша порада Ухни.
- [ ] `npm test`, коміт.

### Task 3: Альтанка, `storyEnd`, картка 41

- [ ] Тест у `grounds()` після картки 39: `cast('Ліхтар альтанки')`, `talkThrough()`, `has('storyEnd')`, `grabCard(41,46,78)`; фінал «усі картки» лишається останньою перевіркою.
- [ ] Згаслий ліхтар альтанки, ціль Іскри з перевіркою А–Е, салют над озером, картка 41 з іконкою `torch`.
- [ ] `npm test`, оновити `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, коміт, PR у `apple-app`.
