# Nomometro

A dead simple metronome: clean, unobtrusive and free of ads.

**Try it:** https://kazachek.me/nomometro/

Made by [Kyrylo Kazachek](https://kazachek.me/).

## What it does

- Tempo from 30 to 280 BPM: drag the scale, use − and +, tap the rhythm with Tap, or use the arrow keys.
- Play and pause with the Play button, Space or, on a touch screen, a tap on the tempo number.
- Letter keys for the rest: T for Tap, A for the accent, S for the time signature, N for the theme, I for the info panel.
- Time signatures from 2/4 to 12/8, with an optional accent on the first beat.
- Day and night themes; your tempo, signature, accent and theme are remembered.
- Keeps time on a locked phone and keeps the screen awake while playing.
- Keyboard and screen reader friendly; respects reduced motion.
- Counts visits anonymously with [Umami](https://umami.is/), no cookies.

## How it is built

Plain HTML, CSS and JavaScript modules, with no framework and no build step for the code itself: the browser runs the files as they are. The click is synthesized with Web Audio and scheduled ahead on the audio clock, so the timing stays exact. The font, DM Sans, is served from the site itself.

How it all fits together is described in [ARCHITECTURE.md](ARCHITECTURE.md) (in Ukrainian too: [ARCHITECTURE.ua.md](ARCHITECTURE.ua.md)).

## Run it locally

```sh
npm install
npm run dev
```

Then open http://localhost:4173. Opening `index.html` straight from the disk will not work: browsers do not load JavaScript modules from `file://`.

The analytics tag in `index.html` only counts on kazachek.me, so a local copy sends nothing. In a fork of your own, remove it or put in your own Umami ID.

## Tests

```sh
npm test            # unit tests and the interface in five browsers
npm run test:quick  # unit tests and the interface in Chromium only
```

Unit tests use [Vitest](https://vitest.dev/), interface tests use [Playwright](https://playwright.dev/) in Chromium, WebKit, Firefox and emulated iPhone and Android phones. Run `npx playwright install` once to get the browsers.

## Bugs and ideas

Open an [issue](https://github.com/Kazachek/nomometro/issues) or use Send feedback in the metronome's info panel.

## License

The code is under the [MIT License](LICENSE). DM Sans is under the [SIL Open Font License](fonts/OFL.txt).
