# Замок Сутінь: приватність

Гра нічого про тебе не збирає й не зберігає поза твоїм пристроєм. Немає реклами, аналітики, облікових записів чи покупок.

Поступ гри (знайдені картки, відчинені двері, гучність) зберігається лише на твоєму пристрої. Віджети читають його звідти ж. Якщо видалити застосунок, поступ зникне разом із ним.

Якщо ти ввімкнеш Game Center, досягнення й рекорди обробляє Apple за власними правилами; розробник бачить лише загальні таблиці рекордів.

## Гра разом

«Гра разом» вимкнена, доки ти сам її не відкриєш і не створиш кімнату або не введеш код друга. Лише тоді гра починає щось надсилати.

- **Що надсилається:** положення твого чарівника, закляття, жести, дуелі, номер вбрання й позивний, складений грою зі своїх слів (наприклад, «Тихий Сич»). Ніякого вільного тексту, імені, контактів чи поступу гри.
- **Кому:** іншим гравцям твоєї кімнати, тобто тим, кому ти дав код.
- **Як:** якщо грати за кодом, повідомлення йдуть через три публічні MQTT-сервери: broker.emqx.io, broker.hivemq.com і public.cloud.shiftr.io. Вони лише пересилають повідомлення в цю мить і нічого не зберігають на прохання гри. Повідомлення зашифровані ключем, зробленим із коду кімнати, тож сервери бачать лише незрозумілий набір знаків. Як і будь-який сервер в інтернеті, вони бачать IP-адресу твого пристрою; що вони з нею роблять, вирішують їхні власні правила.
- **Через Game Center:** якщо запрошуєш друзів через Game Center, повідомлення пересилає Apple, а твоє ім’я в Game Center бачать інші гравці цієї гри.
- **Розробник** не має свого сервера, нічого з цього не отримує й не зберігає.

Коли кімнату закрито, гра більше нічого не надсилає.

## Шрифти й вебверсія

Коли є інтернет, гра бере два шрифти з Google Fonts (fonts.googleapis.com). Без інтернету вона показує звичайні шрифти пристрою. Вебверсія на GitHub Pages ще й завантажує бібліотеки з cdn.jsdelivr.net, а застосунок для iPhone, iPad і Mac несе їх у собі. Ці сервіси бачать IP-адресу пристрою за своїми правилами; гра нічого їм про тебе не передає.

Питання: https://github.com/rxvkbr/zamok-sutin/issues

---

# Zamok Sutin: privacy

The game collects nothing about you and stores nothing off your device. There are no ads, analytics, accounts or purchases.

Your progress (found cards, opened doors, volume) is stored only on your device. The widgets read it from there too. Deleting the app deletes your progress with it.

If you turn on Game Center, Apple handles achievements and leaderboards under its own terms; the developer only sees the public leaderboards.

## Playing together

Playing together stays off until you open it yourself and create a room or enter a friend's code. Only then does the game start sending anything.

- **What is sent:** your wizard's position, spells, gestures, duels, outfit number and a call sign that the game builds from its own word lists (for example, "Quiet Owlet"). No free text, names, contacts or game progress.
- **To whom:** the other players in your room, meaning the people you gave the code to.
- **How:** when you play with a code, messages go through three public MQTT servers: broker.emqx.io, broker.hivemq.com and public.cloud.shiftr.io. They only pass messages on in real time, and the game asks them to keep nothing. Messages are encrypted with a key made from the room code, so the servers see only scrambled characters. Like any internet server, they see your device's IP address; what they do with it is up to their own terms.
- **Through Game Center:** when you invite friends through Game Center, Apple carries the messages, and the other players in the match see your Game Center name.
- **The developer** runs no server and receives or stores none of this.

Once the room is closed, the game sends nothing more.

## Fonts and the web version

When online, the game fetches two fonts from Google Fonts (fonts.googleapis.com). Offline it uses the device's own fonts. The web version on GitHub Pages also loads its libraries from cdn.jsdelivr.net, while the iPhone, iPad and Mac app carries them inside. These services see the device's IP address under their own terms; the game tells them nothing about you.

Questions: https://github.com/rxvkbr/zamok-sutin/issues
