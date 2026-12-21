# Tami Okubote · portfolio

Scroll-driven 3D intro, a CV rebuilt live by a cursor swarm, and a 3D web of connected experiences.

    npm install
    npm run dev      # local dev server
    npm run build    # static site in dist/

Each section is its own page (`#about`, `#cv`, `#web`, `#calendar`, `#gestures`, `#contact`); `src/pages.js` swaps them behind a GSAP curtain, and the home page lists them under the intro.

Content lives in `src/data.js` (intro statements, web nodes and threads) and `public/cv.html` (the CV page).

## Hand control

"Hand control" in the header turns the camera on and lets the page be driven by hand. Video never leaves the browser.

| Gesture | How to do it | What happens |
|---|---|---|
| Pinch and hold | Touch thumb and index finger together and keep them there | A circle loads around the ring, then it clicks what the ring is on |
| Key tap | Hover a yellow fingertip dot over a key, dip one finger down or towards the camera, then lift | Types the estimated key once, without a pinch |
| Push out | Both open palms near your chest, then push them towards the camera | The web zooms out; an open light closes and the whole web comes back |
| Grab in | An open hand held out, then curled closed and pulled back, like "come here" | The web zooms in on the light nearest the ring |
| Point up | Index finger pointing up, other fingers curled; hold it or point again and again | The page scrolls up, once per point and again while held |
| Swipe down | Fingers pointing up, then flicked down | The page scrolls down |
| Pinch, hold and drag | | Over text: select it. Over the web: turn it |

Each gesture shows a subtitle naming it and what it did.

With hand control on, focus a text field to open the on-screen keyboard. Keep your fingers apart and tap one finger at a time on either hand. The camera estimates the key from the fingertip positions just before each tap, not physical contact. Pinch and hold still works if the camera misses a tap. Use Shift for a capital, 123 for symbols, the arrows to move the cursor, and Next to move between fields. Goal counts and planner dates use a number pad: the first digit replaces the current value, and dates are entered as YYYYMMDD. Hide or Escape dismisses the keyboard without switching off the camera.

`?handsdebug` starts it without a camera and exposes `window.__hands.feed(result)` for scripted checks.

The hand-control panel has a Small / Medium / Large choice for the size of the holographic hands (kept in `localStorage` as `tami-hand-size`). The same hologram is drawn over your real hands in the panel's camera preview.

The Gestures page shows each one as a looping hologram. The frames are in `src/tutorial-data.js`.

## Calendar

A folder for each month of the year, drawn as a 1950s business-magazine cover. Opening one shows that month as a dark contribution graph: each day is red when nothing was logged, then orange, yellow and deeper green the more was logged (days still to come are grey), with a list of the month's activity below it, a clothing-label style page per day listing what was done, and a summary label for each month that has ended. Entries are stored in the browser's `localStorage` (`tami-calendar-v1`), so they stay on the device they were typed on.

## Credits

`public/swarm.js` is [Swarm Rebuild](https://github.com/DhvanilPatel/swarm-cursors) by Dhvanil Patel (standalone build), a tribute to Swarm by [Joel Califa](https://joelcalifa.com). Neither project has a published licence; check with the authors before reusing that file.

Hand tracking: MediaPipe Hand Landmarker (Apache-2.0); the approach follows [chrisoh-zip/hand-tracking-model](https://github.com/chrisoh-zip/hand-tracking-model).
