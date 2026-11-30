<div align="center">

# wordfall

**A typing game: type the words before they land. English or Tagalog.**

[**Play now**](https://xyz-ndwl.github.io/wordfall/) · [Features](#features) · [How to play](#how-to-play) · [Screenshots](#screenshots) · [Getting started](#getting-started)

![HTML](https://img.shields.io/badge/HTML-10162e?style=flat-square&logo=html5&logoColor=f5b82e)
![CSS](https://img.shields.io/badge/CSS-10162e?style=flat-square&logo=css&logoColor=f5b82e)
![JavaScript](https://img.shields.io/badge/JavaScript-10162e?style=flat-square&logo=javascript&logoColor=f5b82e)
![Firebase](https://img.shields.io/badge/Firebase-10162e?style=flat-square&logo=firebase&logoColor=f5b82e)

<br>

<img src="docs/screenshots/gameplay.gif" width="760" alt="Gameplay: words fall over a city street at night while the player types">

</div>

## About

Words fall over a busy city street, and you type them before they hit the ground. Keep your combo going, catch special words, and watch for the boss. It runs in the browser with no framework and no build step.

## Features

| | |
|---|---|
| **Three modes** | Classic with lives, a 60-second Sprint, and Zen for practice |
| **Two languages** | English and Tagalog words |
| **Three difficulties** | Easy, Normal and Hard |
| **Special words** | Double points, slow motion, a sky-clearing bomb, and an extra life or extra time |
| **Boss words** | A long, slow word every five levels, worth triple points |
| **Global leaderboard** | Live top scores for Classic mode, plus your own best runs |
| **Results** | WPM, accuracy, best combo, a WPM chart and words to practice |
| **Day and night** | Light and dark themes with moving traffic, birds and shooting stars |
| **Sound** | Music and sound effects made in the browser |
| **Responsive** | Plays on desktop, tablet and phone |

## How to play

1. **Type the first letter** of any falling word to target it.
2. **Finish the word** to clear it and score.
3. **Don't let it land.** In Classic, a missed word costs a life and a missed boss costs two.

| Special word | What it does |
|---|---|
| **x2** | Doubles the points for that word |
| **slow** | Slows every word for a few seconds |
| **boom** | Clears every word in the sky |
| **+1** | One more life in Classic, or five more seconds in Sprint |

- **Levels:** every 10 words is a new level. Special words start at level 3.
- **Combo:** every 8 words in a row adds to your multiplier, up to x5. A wrong letter or a missed word resets it.
- **Pause:** press <kbd>Esc</kbd>.

| Difficulty | Lives in Classic | Pace |
|---|:---:|---|
| Easy | 7 | Slower, fewer words |
| Normal | 5 | Standard |
| Hard | 3 | Faster, more words |

## Screenshots

### Home

![Home screen with the wordfall title over a city at night](docs/screenshots/home.webp)

| Setup | Special words |
|---|---|
| ![Setup screen with name, mode, language and difficulty](docs/screenshots/setup.webp) | ![Gameplay with slow and double-point words](docs/screenshots/gameplay.webp) |

| Light theme, Tagalog words | Results |
|---|---|
| ![Daytime street with Tagalog words falling](docs/screenshots/light-tagalog.webp) | ![Results screen with score, WPM, accuracy and a chart](docs/screenshots/results.webp) |

### Mobile

| Home | Setup | Game |
|---|---|---|
| <img src="docs/screenshots/mobile-home.webp" width="260" alt="Home screen on a phone"> | <img src="docs/screenshots/mobile-setup.webp" width="260" alt="Setup screen on a phone"> | <img src="docs/screenshots/mobile-gameplay.webp" width="260" alt="Gameplay on a phone"> |

Screenshots were taken with sample scores.

## Built with

- **HTML, CSS and plain JavaScript**, with no framework
- **Canvas** for the street, traffic, words and effects
- **Web Audio** for the music and sounds
- **Firebase Firestore** for the global leaderboard
- **localStorage** for settings and your best runs

## Getting started

Play it online at [xyz-ndwl.github.io/wordfall](https://xyz-ndwl.github.io/wordfall/), or run it on your computer:

```bash
git clone https://github.com/xyz-ndwl/wordfall.git
cd wordfall
```

Then open `index.html` in your browser. There is nothing to install.

## Project structure

```
index.html            screens and layout
style.css             styles and themes
js/
  game.js             game loop, input and canvas drawing
  config.js           modes, difficulties and special words
  words.js            English and Tagalog word lists
  audio.js            music and sound effects
  leaderboard.js      global and personal scores
  firebase-config.js  Firebase project settings
```

<details>
<summary><b>Add words</b></summary>

Open `js/words.js` and type new words into the right list, separated by spaces or new lines. Use lowercase letters a to z only.

</details>

<details>
<summary><b>Use your own leaderboard</b></summary>

1. Create a Firebase project and turn on Firestore.
2. Replace the values in `js/firebase-config.js` with your web app's config.
3. Set Firestore security rules for the `scores` collection.

Without Firebase, the game still works and keeps your scores in your browser.

</details>

---

<div align="center">

Made by [xyz-ndwl](https://github.com/xyz-ndwl)

</div>
