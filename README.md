# Интеграл дойбы (madiar-ansar-krash)

Әр жүріс үшін интеграл шешу керек болатын дойбы ойыны. Оқушылар бір-бірімен онлайн ойнай алады.

## Қалай ойнайды
1. Бірінші оқушы **Онлайн · досыңмен ойна** режимін таңдап, атын жазады да, **Бөлме ашу** түймесін басады. 5 таңбалы код шығады.
2. Екінші оқушы сол сайтты өз құрылғысынан ашып, атын және кодты жазып, **Кіру** түймесін басады.
3. Көк бірінші жүреді. Жүріс жасау үшін тест сұрағына жауап беру керек: 4 нұсқаның біреуі дұрыс, бір мүмкіндік және 30 секунд беріледі. Қате жауаптан кейін дұрыс жауап пен қысқа шешімі көрсетіледі.

Деңгейлер: **Жеңіл** (дәреже ережесі, sin, cos, eˣ, 1/x), **Орташа** (қосынды, тұрақты көбейткіш, қарапайым алмастыру), **Анықталған интегралдар** (жауабы бүтін сан).

Формулалар KaTeX арқылы нағыз математикалық түрде (бөлшек, дәреже, түбір) көрсетіледі. KaTeX пен JUZ40 шрифті сайттың ішінде, сондықтан олар интернеттен бөлек жүктелмейді.

---

# INTEGRAL CHECKERS (English notes)

A browser-based checkers game where every human move is unlocked by an integral challenge.

## Run it
1. Download and unzip `integral-checkers.zip`.
2. Open `index.html` in a modern browser (Chrome, Safari, Firefox, or Edge).
3. Choose **Online**, **2 Player Local** or **Player vs Computer**, choose a difficulty, and start.

No build step, paid API, or server is required. Internet is only needed to load the optional Google Fonts; system fonts are used as fallback.

## Controls and rules
- Tap/click one of your pieces, then a highlighted destination.
- Solve the displayed integral to approve your move (two attempts, 45 seconds).
- Captures are mandatory. If the same piece can capture again, the turn continues.
- Men move forward diagonally. Kings move diagonally in both directions.
- Reach the opposite back row to promote to king.
- The match ends when the opponent has no pieces or no legal moves.
- In computer mode, Blue is the human player and Red is controlled by a simple legal-move opponent.

## Math answer checking
Indefinite integral answers are checked by numerically differentiating the entered expression at multiple sample points and comparing it with the derivative of the expected antiderivative. This accepts many algebraically equivalent forms and ignores an optional integration constant. Definite integrals are checked by numerical value.

Supported answer syntax includes `x`, numbers, `+ - * / ^`, parentheses, `e`, `pi`, and functions `sin`, `cos`, `tan`, `ln`, `log`, `exp`, `sqrt`, `abs`, `atan`. Use `*` for multiplication (for example `x*e^x`). The checker is numerical rather than a full computer algebra system, so unusual equivalent forms, domain-sensitive identities, or expressions outside the supported syntax may not be recognized.

## Included files
- `index.html` — interface and dialogs
- `style.css` — responsive visual design
- `game.js` — rules, question bank, answer parser/checker, scoring, local statistics

## Online multiplayer (students play each other)
1. Student A opens the site, picks **Online · play a classmate**, types a name and presses **Create room**. A 5-letter code appears.
2. Student B opens the same site on their own device, types a name, enters the code and presses **Join**.
3. Player A is Blue and moves first. Each player sees their own pieces at the bottom of the board, and sees when the opponent is solving an integral.
4. If someone reloads or loses the connection, they can join again with the same code and the game continues. The room exists as long as Student A keeps the page open.

Online play is peer-to-peer (WebRTC via PeerJS and its free public connection server), so no server or database of your own is needed: any static host works (GitHub Pages, Netlify, school web hosting). Both devices need internet access. On very strict school networks, a direct connection can occasionally fail; mobile data usually works in that case.
