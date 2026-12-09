# Pumpity: notes for Claude

Pumpity is Fahad's personal training app: an iPhone web app opened from the home screen icon. Hand-written HTML, CSS and JavaScript, no framework. Hosted on Netlify, with Firebase (Firestore + Auth) for optional cloud backup.

## How a change goes live
- Netlify watches the **`live`** branch and publishes the **`dist/`** folder (see `netlify.toml`). There is no build on Netlify.
- So a release is: edit `src/`, run `python3 build.py`, run the tests, commit `src/` and `dist/` together, push to `live`.
- Fahad does not handle files. When he asks for a change, make it, test it, push it, and tell him in one or two lines what changed. Bump `APP_VER` in `src/data.js` on every release (it shows at the bottom of Settings).
- Each production deploy costs Netlify credits, so batch small changes into one push.
- After a push, check that https://pumpity.netlify.app/version.txt shows the new version (about a minute). `build.py` writes that file.
- **This repository is public on purpose. Do not make it private.** On Netlify's Free and Personal plans a private repo blocks every deploy of a commit pushed by anyone but the owner ("Unrecognized Git contributor"). Retrying from the Netlify dashboard is blocked too.

## Layout
- `src/shell.html`: page frame with `/*__CSS__*/` and `/*__JS__*/` placeholders.
- `src/style.css`: all styles. Dark theme, orange accent.
- `src/data.js`: `DEFAULT_PLAN_TEXT` (the week, in his Notes format), `DEFAULT_PRS`, `LIB` (exercise library with form cards), `DEFAULT_SETTINGS` (calorie, macro and step targets, weight checkpoints), `FIREBASE_CONFIG`.
- `src/app1.js`: helpers, `Store` (localStorage, one record per key), `Cloud` (Firebase sync), plan parser, PR and log maths.
- `src/app2.js`: screens (Today, PRs, Log, Settings), actions, rest timer, drag to reorder, the iPhone viewport fix (`Heal`), `boot()`.
- `src/sw.js`: service worker, network-first for the app's own files.

## Data
- Records live in localStorage under the prefix `sg1:` (keep this prefix, or existing data disappears): `plan`, `settings`, `pr_<id>`, `ses_<date>`, `log_<date>`, `fb` (feedback notes).
- A session written by 1.6 or later has `v: 2`; an exercise is finished only when it is locked (`x: 1`). Older sessions have no lock: there, every set ticked means finished (`exDone` in `app1.js`).
- With Firebase connected, each record is one Firestore document at `users/{uid}/gym/{key}`. Newest timestamp `t` wins. Built-in defaults are seeded with `t = 1` and are not uploaded until edited.
- A changed default in `data.js` does not reach a phone that already has that record stored. To change his live plan, either he pastes a new week in Settings > Workout plan, or add a one-time migration in `migrate()` (`app1.js`). Rest times: change them in `LIB`, move the old values into `OLD_REST`, and raise `PLAN_RV`; a stored rest is only replaced when it still equals the old built-in value, so his own edits stay.
- Never put his personal numbers (weights, calories, steps) in this repository or in the app code, tests or example text. The site and the repository are public. Routine and PR defaults are fine.
- `FIREBASE_CONFIG` in `src/data.js` is the public web config of his Firebase project `shred-7ea96` (shared with his older Shred app). It is not a secret. His data is protected by the Firestore rules, which must limit `users/{uid}/...` to the signed-in owner.

## Feedback he writes in the app
- He writes notes in Settings > Feedback for Claude, or under an exercise ("Feedback on this exercise"). They are stored in the `fb` record.
- Claude cannot read his phone. He taps "Copy all for Claude" and pastes the text in the chat. Its first line carries `ref <number>`.
- After doing those notes, set `FB_DONE` in `src/data.js` to that number in the same release. On its next start the app removes every note up to that ref and tells him. Notes he wrote after copying stay.

## How the screens should feel (his words, Dec 8 and 9)
- As few boxes to fill as possible. If a box is on screen he feels he must fill it, so do not show optional ones.
- Nothing is stored while he types. Every entry has a Save button, and after Save it turns into a green tick with the saved value and a "Change" link.
- Say exactly what to put in each box and where the number comes from (scale, MyFitnessPal, Whoop).
- The Log asks for four things a day: morning weight, incline walk (yes or no), calories and protein, Whoop steps. No waist, fat or carbs.
- Today asks for one number per exercise at most (the weight, or the best hold for timed work). No reps per set, no note box.
- An exercise is done in two steps: tick the sets, then tap **Finish**. Finish locks the card (tap the green tick to unlock, it asks first). One tap on the grey tick finishes without ticking each set, because he does not always have the phone in hand.
- **Finish workout** at the bottom of the day closes the session: it stores how many exercises were finished and the names of the rest (`ses.c[dayId] = { t, n, m, skip }`), and the day turns read-only until he taps Reopen. An exercise with every set ticked counts as done even without Finish. The check-in text then says, per day: finished (with what was skipped), started but not closed, or missed.
- The rest timer runs between sets only. Nothing runs after the last set; he is walking to the next machine.
- Rest times: heavy first lifts 3:00, other big lifts 2:00 to 2:30, small single-joint moves 1:00 to 1:15. He finds 1:00 too short for big lifts, and does not want long rests everywhere.
- A wrong PR must be fixable from the exercise ("Change PR"). A second PR change on the same day replaces that day's history entry.
- Settings is a status line and a list of rows. Every tool opens in its own sheet and confirms what it saved.

## Tests
- `python3 test/run.py`: full walk through the app at iPhone size (needs Python Playwright and `/usr/bin/google-chrome`). The clock is fixed at Tue 8 Dec 2026, so it gives the same result on any day.
- `python3 test/sync.py`: sync rules against a stand-in for Firestore.
- Both tests load `test/site`, a copy of `dist/` with the Firebase config switched off (`test/testsite.py`). `run.py` also opens the real build once, only to check it reaches the sign-in form or fails softly.
- Neither test signs in to real Firebase or runs on a real iPhone. Say so when reporting.

## Writing for Fahad
- Plain, simple English. Short. Steps numbered. No jargon without a one-line explanation.
- He is not a developer. Never ask him to edit code or use a terminal.
