# Nomometro architecture

A minimal web metronome. Plain HTML + CSS + JS: no build step, no framework, no dependencies. Open `index.html` and it runs.

Ukrainian translation: `ARCHITECTURE.ua.md`. Keep both in sync.

## Map

| File | What it is |
|---|---|
| `index.html` | The whole UI: header (logo, theme toggle), sidebar (beat markers), main (BPM number, tempo slider), footer (time signature, accent toggle, controls, info button), info panel. |
| `style.css` | All styles. Design tokens in `:root`, night theme in `[data-theme="night"]`, then one section per UI block. |
| `script.js` | Entry module (`type="module"`): DOM and events. Wires the controls to the state and draws the page from it; also the info panel. |
| `state.js` | The app state store with no DOM (`createStore`): one object (`bpm`, `signature`, `accented`, `theme`, `playing`), changed only through `set`, which tells listeners what changed. |
| `scheduler.js` | The click scheduler with no DOM and no sound (`createScheduler`, `secondsPerBeat`, `LOOKAHEAD`): decides when the next click sounds and whether it is accented. Time comes from outside, so it is unit-tested with a made-up clock. |
| `audio.js` | The synthesized click (`playClick`): Web Audio only, no files. |
| `tempo.js` | Pure tempo logic with no DOM (`clampTempo`, `toFraction`, `toTickPosition`, tempo names `TEMPO_TERMS` / `getTempoTerm`, `describeTempo` for screen readers, `beatsPerBar` for the time signature), so it can be unit-tested. |
| `package.json`, `vitest.config.js`, `playwright.config.js` | Dev-only tooling for tests; `package.json` also holds the project version (`version`, release tags `vX.Y.Z`). Nothing here ships to the site. |
| `scripts/serve.js` | Local static server: always on through launchd, also `npm run dev` and the e2e tests. Dev-only. |
| `tests/` | `unit/` — Vitest tests for pure logic; `e2e/` — Playwright tests in a real browser. |
| `modern-normalize.css` | Vendor CSS reset, modern-normalize v3.0.1. Do not edit; project resets the design relies on (`h1, h2, p` margins, `font: inherit` on form controls) live at the top of `style.css`. |
| `img/` | `Checkmark-icon.svg` for the `::checkmark` of the time signature list, author photo for the info panel. A pseudo-element cannot hold inline SVG, and an image from `url()` cannot take `currentColor`, so the checkmark is a mask over `background-color: currentColor`. All other icons are inline SVG in `index.html` on `currentColor`. |
| `PLAN.md` | Roadmap (phases 1–8), open tasks and open questions. |
| `CLAUDE.md` | Working rules for Claude. |
| `DESIGN.md` | Pointer to the design system, which lives in the `kazachek-design` skill (built from this project, shared by all of Kyrylo's web projects). |

## How it works

### State

Everything the user can change lives in one object in `state.js`: `bpm`, `signature`, `accented`, `theme` (the user's own choice, `null` while the theme follows the system) and `playing`. Controls only change the state (`store.set`); `script.js` listens and redraws just the part whose fields changed: `renderTempo`, `renderMarkers`, `renderTheme`, `renderPlaying`. Controls are drawn from the state too (the slider value, the select, the toggles), so a value set from code shows up everywhere. The initial values are read from the markup, which holds the visible defaults. The sound reads this same object, and saving (phase 4) will too.

### Design tokens and theme
Three layers of custom properties in `:root`: raw RGB channels (`--dark-rgb`), palette with opacity (`--dark-200`), semantic roles (`--color-text`). Components use semantic roles only. `[data-theme="night"]` swaps the semantic roles; panels (the info panel and the time signature list) stay white in both themes, a Nomometro-only decision that differs from `kazachek-design`: `--color-panel*` do not change at night, and inside a panel, and on the "i" button that lies over it, the night theme declares the day roles again, so hovers, focus rings and the button stay dark on white. The day values are written once, as `--day-*` in `:root`, and the day theme and both panel scopes refer to them, so they cannot drift apart. The list gets its own rule (`::picker(select)`), since a pseudo-element a browser does not know would drop a whole selector list. The author's name uses `--color-panel-text-muted` (`dark-400`). A tiny inline script in `<head>` sets `data-theme` from `prefers-color-scheme` before the first paint, so a dark system never flashes the light page; it also sets `<meta name="theme-color">` right away (the two background colours are repeated there, since the styles have not loaded yet). Then the header toggle sets `theme` in the state, and `renderTheme()` switches `data-theme`, keeps the switch in sync and copies the page background into `<meta name="theme-color">` (the browser frame colour on phones). While `theme` is `null` the theme follows the system; the choice is not remembered between visits yet (phase 4).

### Tempo slider
A native `<input type="range">` (30–280 BPM; the bounds live only in its `min`/`max`, `script.js` reads them) stays on top and handles mouse, touch and keyboard. Under it `script.js` generates 50 `.tempo-slider__tick` elements, each with `--index`. On every `input` event it sets two custom properties on `.tempo-slider`:
- `--fraction` — position within the range, 0–1 (the accent thumb uses it);
- `--normalized-value` — BPM mapped onto the tick index range (0–49).

CSS then computes each tick's `--distance` from the current value and derives width (exponential falloff) and opacity from it. That part sits behind `@supports` for `exp()`: without it a rule with `var()` would turn width into `auto` instead of falling back, so browsers without `exp()` keep plain 1.125rem ticks. The ends of the scale fade out through a `mask-image` gradient, but the fade never comes closer than `--fade-clearance` (2rem) to the thumb: its stops are `min()`/`max()` of the usual 40%/60% and the thumb position from `--fraction`, so near an end the fade on that side shrinks to nothing and the widest ticks stay visible. Decorative layers (`ticks`, `thumb`) have `pointer-events: none` so they never steal input from the range. For screen readers the range is named `Tempo` (`aria-label`), and `renderTempo()` keeps `aria-valuetext` as "92 BPM, Andante", so it speaks the tempo with its term instead of a bare number (`describeTempo`). After the −/+ buttons focus stays on the button, so the slider's value would not be spoken; the button handler also writes the same text into `.tempo-announcer`, a visually hidden `aria-live="polite"` paragraph. Dragging or arrowing the slider does not touch it, so nothing is spoken twice.

The ticks are spread over the whole inner height (`justify-content: space-between`), and the accent line and the range share one track, from the centre of the bottom tick to the centre of the top one (`--track-inset` = padding + half a tick). So at 30 and 280 the line lies exactly on the end tick, and in between it is never more than half a tick step from the widest one. The line has a 0.25rem halo in the page colour (`box-shadow` with spread, so its size and centre stay the same), which keeps it from merging with the ticks under it. The range reaches `--thumb-reach` (1.5rem) past both ends of that track, and its invisible native thumb is twice that tall (3rem, like the buttons): the thumb centre travels along the same track and matches the line, and there is a full touch area around the line even at 30 and 280.

### BPM number
Every tempo change, from the range or from code, goes through `setTempo(bpm)`: it keeps the value within `min`/`max` and whole (`clampTempo`) and puts it into the state. `renderTempo()` is the one place that redraws everything tied to the tempo (slider value, number, tempo name, `aria-valuetext`, the buttons at the bounds). The footer −/+ buttons carry `data-tempo-step="-1"` / `"1"` and call `setTempo` with the current value plus the step. At 30 `renderTempo()` marks "−" and at 280 "+" with `aria-disabled="true"` (not `disabled`, which would throw keyboard focus off the button): the background turns `--color-disabled` (dark 50 by day, light 50 at night), the icon `text-muted` (dark 200 / light 200), and hover and press stop reacting. DM Sans from Google Fonts has no tabular (equal-width) digits, so "111" is less than half as wide as "200". The figure therefore keeps `min-width: 1.87em`, the width of the widest value (200), and stays right-aligned: only the digits change, while the number's edge and the slider never move. The width is in `em`, so it scales with the smaller font on narrow screens.

### Tempo name
`tempo.js` keeps Kyrylo's table of tempo names with their meanings (`TEMPO_TERMS`). The source ranges overlap and leave gaps, so each name applies from its own lower bound up to the next one (`getTempoTerm(bpm)`); Larghissimo (<20 BPM) never fits into 30–280, so everything below 45 is Largo. On every `input` event `script.js` writes the name into `.tempo-slider__term` and the meaning into its `title`. The name sits to the right of the accent line, 1.25rem past its end, and shares its height through `--line-center` (the same custom property the line uses). It lies outside the range input, so hovering it never gets in the way of dragging. The meaning shows as the browser's own tooltip next to the cursor on hover (`title`), not a custom one.

### Time signature select
Uses the customizable `<select>` (`appearance: base-select`) where supported, with a plain styled select as the fallback in `@supports not (appearance: base-select)`. It offers the approved list (2/4 … 12/8, 4/4 by default). When `signature` or `accented` changes in the state, `renderMarkers()` rebuilds the sidebar: one marker per beat, `beatsPerBar("6/8")` = 6 (one unit of the signature is one click and one marker). The first marker is accented while the Accented toggle is on (it is on by default); the toggle only changes `accented`. The sidebar is its own grid column of fixed width, so more markers never move the tempo block; twelve fit even in a 500px-tall window. The chevron is an inline SVG next to the `<select>`, not inside it (without `base-select` a browser drops everything in a select except options), laid over the pill's right edge with `pointer-events: none`, so clicks reach the select; one chevron serves both variants. While the list is open (`select:open`) the chevron turns up, 0.2s, only without `prefers-reduced-motion`. On hover the pill takes `--color-text-hover` (dark 700 by day, light 600 at night); the pointer lands on the `<select>` itself, not on the `<button>` inside it, so the rule is `.time-sig__options:hover button`. The pill keeps `min-width: 4.625rem`, the width of the widest value (12/8), with the chevron at its right edge, so the Accented toggle next to it never moves when the signature changes.

### Buttons
The base `button` rule sets a 3rem square with a squircle corner (`corner-shape`, behind `@supports`). Local buttons override `width/height/corner-shape/padding`. Play/pause icons switch on `data-playing`.

### Info panel
The "i" button toggles its own `aria-expanded`; `script.js` does nothing else. The button holds two inline SVG icons, "i" and a cross, and CSS shows one of them by the same `aria-expanded`: the cross while the panel is open. Escape also closes it and, if focus was inside the panel, moves focus back to the button. CSS reacts with `:has()`: the panel shows as a flex sibling of `.page` on desktop (the page narrows), and as a fixed overlay at `max-width: 37.5em` (600px at the default font size; in `em`, so it switches earlier when the user enlarges the text). While open, the button is pinned to the screen corner above the panel, so it doesn't move with the narrowed page; its corner offset is the same `--page-padding` as the page itself. The panel is `min(30%, 40rem)` wide: a fixed share of the window, so the proportions stay the same on any screen, but no wider than 40rem (640px), so lines stay readable on ultra-wide monitors.

### Sound
The Play button only flips `playing` in the state; `renderPlaying()` renames the button for screen readers ("Play" ↔ "Pause", no `aria-pressed`, which would read as "Pause, pressed"), sets `data-playing` for the icons and starts or stops the sound. Browser timers are not precise, so they never play a click themselves. A timer every 25 ms asks the scheduler to queue every click due within the next `LOOKAHEAD` (0.1 s) on the `AudioContext` clock, which is exact. The scheduler reads the fresh state for each click, so changes apply while playing: a new tempo from the next click, a new time signature from the next bar (so the count never breaks mid-bar), Accented at once. If the clock ran ahead while the tab slept, it carries on from "now" instead of firing the missed clicks in a burst. The `AudioContext` is created by the first press of Play, since browsers (Safari on iOS above all) allow sound only from a user's touch. Each start gets its own output node; Pause disconnects it, so clicks already queued do not sound after the pause. A click is a sine (`OscillatorNode`) with a 2 ms attack and a 40 ms fade: E6 at half volume for a beat, A6 at full volume for the accent. Chrome does not throttle timers in a tab that is playing sound, which a running metronome always is.

### Not built yet
Beat markers in time with the sound, tap tempo, saving settings. See `PLAN.md`.

## Build and release
No build. Locally the app is always at http://localhost:4173: a launchd agent, `me.kazachek.nomometro` (installed with the `dev-workflow` skill's `always-on-server/install.sh`), runs `scripts/serve.js` from login and restarts it if it crashes; the log is `~/Library/Logs/nomometro.log`. `scripts/serve.js` is a tiny Node static server: listens on this Mac only, no caching, hides dotfiles and `node_modules`. It serves the working folder, so it shows whatever branch is checked out. `.claude/launch.json` only attaches the Claude app's browser pane to it, without starting a second server; `npm run dev` runs the same server by hand, but only while the agent is off (the port is taken). Opening `index.html` by double-click no longer works: browsers block ES modules from `file://`.

Tests: `npm test` runs Vitest (`tests/unit/`) and then Playwright (`tests/e2e/`, Chromium for now; it starts its own server on port 4174, independent of the one you run). Node is needed only for tests; first-time setup is `npm install` and `npx playwright install chromium`.

Versions are semantic (`MAJOR.MINOR.PATCH`) and live in `package.json`: `0.x` until the site is published, `1.0.0` is the first version on kazachek.me. A release is a deliberate step: a `Release X.Y.Z` commit (`npm version X.Y.Z --no-git-tag-version`) merged through a PR, then a `vX.Y.Z` tag on the merge commit in `main`. The post-commit hook counts commits since the last `v*` tag.

Deployment is not set up yet (planned: preview deploy per PR, production only on an explicit release tag, so for now a release is just a marker).

## Gotchas
- Safari does not focus buttons with Tab by default (a macOS setting). Not a bug.
- `base-select`, `corner-shape` and math functions like `exp()` in `calc()` are recent: check support before relying on them, keep a fallback. A rule with `var()` and an unknown function is not dropped but breaks at computed-value time, so for those the fallback only works through `@supports`.
- `index.html` holds what is visible before `script.js` runs (120, Allegro, four markers), so a slow network never shows empty spots; `script.js` draws the same again. `initial-state.spec.js` fails if the two drift apart. Attributes nobody sees (`aria-valuetext`, `title`, `aria-disabled`) live only in `script.js`.

## Where things live
- Code: github.com/Kazachek/nomometro (private), branch `main`; work happens in `feat/*`, `fix/*`, `chore/*` branches merged via PR.
- Fonts: DM Sans from Google Fonts.
- Planned public URL: kazachek.me/nomometro (the canonical link in `index.html`).
