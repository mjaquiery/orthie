# Orthie

Letter and number tracing for a toddler on an iPad (landscape). Plain static site: no build step, no dependencies.

## How it plays
- Pick Letters, Numbers or Both. Each round has a random target (letters are upper or lower case at random).
- The target is spoken: letters as "Cue is for queen. Kwuh. Kwuh. Queen.", digits as "There are two planets. Two.". Tap the picture to hear it again.
- Left: a picture of something starting with the letter (several per letter) or that many sea creatures, planets or smiling number blocks.
- Right: trace on the pad, anywhere and at (reasonable) any size: the matcher searches for where and how big the letter was drawn. The celebration draws the perfect letter over the child's mark. Marks stay solid for 10s, then fade over 3s.
- After 10s without touching, a hollow outline of the target fades in (and stays). After 20s the strokes animate inside it.
- The picture gets livelier as the marks get closer to the shape. When close enough, the picture and the mark celebrate and the word (letter highlighted) or digit appears. The next round starts after 5s, or press ⏭. 🏠 returns to the menu.

## Code
- `js/glyphs.js` single-stroke skeletons for A-Z, a-z, 0-9. Stroke order and direction are ignored when scoring.
- `js/score.js` coverage (outline near ink) and precision (ink near outline), in glyph units, maximised over position and size (0.6x to 1.4x the guide). Thresholds at the top.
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
