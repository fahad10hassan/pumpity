# Pumpity

Fahad's training app. It runs on the iPhone from the home screen icon.

- Live at https://pumpity.netlify.app
- Netlify publishes the `dist` folder of the `live` branch. Every push to `live` goes live in about a minute.
- The app itself is one file: `dist/index.html`. It is put together from the parts in `src/` by `python3 build.py`.

## Folders

| Folder | What is in it |
|---|---|
| `src/` | The parts: `shell.html` (page frame), `style.css`, `data.js` (week plan, PRs, form cards), `app1.js` (storage, sync, numbers), `app2.js` (screens), `sw.js` (lets the app open with no signal), `icon.png` |
| `dist/` | What Netlify publishes: `index.html`, `sw.js`, `icon.png` |
| `test/` | Checks that run the app in a headless browser at iPhone size |

## Change something

1. Edit the files in `src/`.
2. `python3 build.py`
3. `python3 test/run.py` and `python3 test/sync.py` (need Python Playwright and Chrome)
4. Commit and push to `live`.
