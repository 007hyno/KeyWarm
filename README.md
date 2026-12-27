# KEYWARM

Retro arcade typing warm-up app in vanilla HTML, CSS, and JS. Zero frameworks, build steps, external fonts, or network calls.

## Modes
- **`[1]` LETTERS** (max 2:30): Round 1 `a`–`z` in order, Round 2 home/top/bottom row drills, Round 3 random letters weighted toward slow or mistyped keys. Press `Enter` on completion to continue to `WORDS`.
- **`[2]` WORDS** (max 4:00): Lines of 8–10 common lowercase words with spaces and a next-line preview. Scores each key by error rate and response time, selects the 3 weakest focus keys after each line, and picks ~60% of words containing one of them (random when there is no history).

Full combined session never exceeds 6.5 minutes of active typing.

## Controls
- `1` / `2`: Start `LETTERS` or `WORDS` from the start screen.
- `Esc`: Return to the start screen (stops timer and resets session state).
- `Enter`: Continue from `LETTERS` summary to `WORDS`.
- `M`: Toggle sound effects on the start/end screens (or click `SFX: ON/OFF [M]` anytime).
- Modifiers (`Shift`, `Ctrl`, `Alt`, `Meta`), key repeat, and browser shortcuts are ignored/unblocked. Timer starts on first keypress and pauses on window blur, tab hide, or 5 s idle.

## Features
- Live `WPM = (correct / 5) / active minutes`, `ACC = correct / total`, timer, score (`+10 × multiplier`, `+1` every 10 consecutive correct, max `x4`, reset on mistake), and `COLD > WARM > HOT` warm-up bar.
- End screen shows score, WPM, accuracy, max combo, rank (`Bronze < 90%`, `Silver 90–96%`, `Gold > 96%`), best score, daily streak (local date), weakest keys, and per-key stats table.
- WebAudio beeps for error, combo up, and finish (muted preference saved).
- `localStorage` persistence with recent sessions weighted higher (`old * 0.7 + session`), safe fallback on missing or corrupt data.
- Respects `prefers-reduced-motion: reduce`.

## Usage
Open `index.html` directly via `file://` in any modern browser, or serve the folder on GitHub Pages.

## Files
- `index.html`, `style.css`, `app.js`, `words.js`, `README.md`, `AGENTS.md`
