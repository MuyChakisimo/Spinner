# Rat Wheel

Custom wheels that chain together. Each result can send you to another wheel ("Advanced Order"), and every finished run is saved to History.

- **3 spin styles:** Spin the Wheel, Dart Throw (you aim, or random), Casino Roulette (you release the ball; every option gets the same number of pockets)
- **Default wheels** (your own text options) and **Quick wheels** (number ranges, e.g. 20–150 and 180–200)
- Per option: colour, background image, pop-up message, grey out, "lock after N wins / unlock after N spins", and which wheel comes next
- Saves automatically in the browser; Export/Import a `.json` file to move setups between computers
- Works offline once installed as an app (PWA)

## Run it locally

Needs [Node.js](https://nodejs.org) (nothing to install from npm).

```powershell
node tools/serve.mjs
```

Then open http://localhost:5173. Stop it with Ctrl+C.

To try it on a phone on the same Wi-Fi, run `node tools/serve.mjs --lan` and open the address it prints (Windows may ask to allow Node through the firewall). Over plain Wi-Fi the layout, rotate prompt and screen lock all work; installing it as an app needs the HTTPS (published) version.

On phones the app is landscape-only: it goes fullscreen and locks sideways on the first tap where the phone allows it (Android), and shows a "Rotate your device" screen when held upright (iPhone can't lock, so it relies on that screen).

## Project layout

```
index.html             page
manifest.webmanifest   PWA app info (name, icons)
sw.js                  offline support (must stay at the root)
src/                   all app code, styles and icons
tools/serve.mjs        local test server
Reference Images/      original sketches
```

Inside `src/`:

| File | What it does |
|---|---|
| `app.js` | Starts the app and connects everything |
| `model.js` | Wheel/option data and slice sizes (`weightOf()` is where weighted slices would go) |
| `engine.js` | Applies results, locks, next-wheel logic, History |
| `rng.js` | All randomness (uses the browser's crypto generator) |
| `store.js` | Saving, loading, export/import |
| `stage.js`, `wheel-render.js` | Canvas drawing and animation loop |
| `mode-spin.js`, `mode-dart.js`, `mode-roulette.js` | The three spin styles |
| `editor.js`, `panels.js` | ☰ slide-out editor, and the Results/History panel beside the wheel |

## Fairness

Every mode decides the result from *where it lands* on the wheel, and slice sizes come from one function (`weightOf` in `model.js`). Today every option is the same size, so every option has the same chance; on Quick wheels every number has the same chance. Dart Throw with "Aim: You" is partly skill by design.

## Later: portable .exe

The app is plain HTML/CSS/JS with no build step, so it can be wrapped as a single portable Windows `.exe` (planned: Tauri) without code changes, apart from swapping browser storage for a save file next to the program (`store.js`).
