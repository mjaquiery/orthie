# Orthie

Pixel-drawing letters and numbers for a toddler on an iPad (landscape). Plain static site: no build step, no dependencies.

## How it plays
- Pick Letters, Numbers or Both. Each round has a random target (letters are upper or lower case at random).
- The target is spoken: letters as "Cue is for queen. Kwuh. Kwuh. Queen.", digits as "There are two planets. Two.". Tap the picture to hear it again.
- Left: a picture of something starting with the letter (several per letter) or that many sea creatures, planets or smiling number blocks.
- Right: a pixel grid, 40x60 with a brush 4 pixels wide. Tap or drag to turn pixels from white to black. They stay black; 🧽 wipes the grid. ⚙️ changes the grid and brush size (for trying things out; remembered on the device).
- The shape can be drawn anywhere and at (reasonable) any size: the matcher searches for where and how big it is. Filling the grid in doesn't count. The celebration draws a perfect pixel version over the child's.
- After 10s without touching, the target's pixels are faintly shown (and stay). After 20s they draw themselves in order.
- The picture gets livelier as the marks get closer to the shape. When close enough, the picture and the mark celebrate and the word (letter highlighted) or digit appears. The next round starts after 5s, or press ⏭. 🏠 returns to the menu.

## Code
- `js/glyphs.js` single-stroke skeletons for A-Z, a-z, 0-9. Stroke order and direction are ignored when scoring.
- `js/pixels.js` turns the finger's path into pixels: thick ones on the grid the child sees, and one-pixel-wide ones on a fixed coarse grid (20x30 letters, 8x12 digits) for judging. So the visible grid and brush never affect what is accepted.
- `js/recognise.js` decides whether a digit is right: a small neural network (30 KB, runs on the device) asked "could this be the target?". `MIN_PROB` and `MIN_SHARE` set how generous it is.
- `js/digit-model.js` its weights, made by `tools/train_digits.py` from MNIST. Retrain if the digit judging grid changes size.
- `js/score.js` the template matcher: decides letters, and drives the picture's excitement for both. Coverage (outline near ink) and precision (ink near outline), maximised over position and size (0.6x to 1.4x the guide). Thresholds at the top.
- `js/data.js` words/emoji per letter, spoken sounds, counting themes.
- `js/audio.js` browser speech synthesis plus a WebAudio chime.
- `js/main.js` rounds, canvas drawing, input.

```
npm test        # glyph/scoring tests (node --test)
npm start       # http://localhost:8080
```

## Deploy
GitHub Pages: Settings → Pages → Deploy from branch → `main` / root.

## Not yet verified
Checked in desktop Chromium only (mouse, not touch). Not tried on a real iPad: speech voices and how the letter sounds ("Ffff", "Kuh"...) are pronounced, audio unlock, finger-width tolerance. Sounds are respelled in `SOUNDS` in `js/data.js`; tune them there. Not installable offline (no service worker) and the icon is SVG only.
