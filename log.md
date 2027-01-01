# Log

2026-12-02 - 0.5FTE:
- designed and built first playable Orthie: tracing pad with fading ink, guide outline and stroke animation, scoring, excited/celebrating pictures, speech and chime, menu, tests

2026-12-27:
- replaced the freehand tracing pad with a tap/drag pixel grid (20x30 letters, 8x12 digits); rough, to test the concept
- digits are now judged by a small handwriting model trained on MNIST; letters still use the template matcher

2026-12-30:
- finer 40x60 grid with a round brush, on-screen controls to try other sizes; judging now uses the finger's path, so it doesn't depend on either
