// [word, emoji]. Emoji kept to Unicode 13 or older so older iPads render them.
export const WORDS = {
  a: [['ant', '🐜'], ['alligator', '🐊'], ['apple', '🍎']],
  b: [['bee', '🐝'], ['butterfly', '🦋'], ['bear', '🐻'], ['bat', '🦇']],
  c: [['crab', '🦀'], ['cat', '🐱'], ['cow', '🐮'], ['camel', '🐪']],
  d: [['dolphin', '🐬'], ['dog', '🐶'], ['duck', '🦆'], ['dragon', '🐉']],
  e: [['elephant', '🐘'], ['eagle', '🦅'], ['egg', '🥚']],
  f: [['fish', '🐟'], ['frog', '🐸'], ['fox', '🦊'], ['flamingo', '🦩']],
  g: [['goat', '🐐'], ['giraffe', '🦒'], ['gorilla', '🦍'], ['grapes', '🍇']],
  h: [['horse', '🐴'], ['hippo', '🦛'], ['hedgehog', '🦔'], ['hen', '🐔']],
  i: [['insect', '🐛'], ['ice', '🧊'], ['iguana', '🦎']],
  j: [['jet', '✈️'], ['jigsaw', '🧩'], ['juice', '🧃']],
  k: [['kangaroo', '🦘'], ['koala', '🐨'], ['kite', '🪁'], ['key', '🔑']],
  l: [['lion', '🦁'], ['ladybird', '🐞'], ['lobster', '🦞'], ['leaf', '🍃']],
  m: [['monkey', '🐒'], ['mouse', '🐭'], ['moon', '🌙'], ['mushroom', '🍄']],
  n: [['nut', '🥜'], ['nose', '👃']],
  o: [['octopus', '🐙'], ['owl', '🦉'], ['orange', '🍊'], ['otter', '🦦']],
  p: [['penguin', '🐧'], ['pig', '🐷'], ['panda', '🐼'], ['parrot', '🦜'], ['pufferfish', '🐡']],
  q: [['queen', '👸'], ['question', '❓']],
  r: [['rabbit', '🐰'], ['rocket', '🚀'], ['robot', '🤖'], ['rhino', '🦏']],
  s: [['seal', '🦭'], ['shark', '🦈'], ['snail', '🐌'], ['saturn', '🪐'], ['star', '⭐'], ['sun', '☀️']],
  t: [['turtle', '🐢'], ['tiger', '🐯'], ['tree', '🌳']],
  u: [['umbrella', '☂️'], ['unicorn', '🦄']],
  v: [['violin', '🎻'], ['volcano', '🌋'], ['van', '🚐']],
  w: [['whale', '🐳'], ['worm', '🪱'], ['wolf', '🐺'], ['watermelon', '🍉']],
  x: [['x-ray fish', '🐠'], ['xmas tree', '🎄']],
  y: [['yacht', '⛵'], ['yo-yo', '🪀'], ['yam', '🍠']],
  z: [['zebra', '🦓'], ['zombie', '🧟']],
};

// Spoken as: name, sound, name. Respelled for speech synthesis; tune here if a voice mangles one.
export const SOUNDS = {
  a: ['Ay', 'Ah'], b: ['Bee', 'Buh'], c: ['See', 'Kuh'], d: ['Dee', 'Duh'], e: ['Ee', 'Eh'],
  f: ['Eff', 'Ffff'], g: ['Jee', 'Guh'], h: ['Aitch', 'Huh'], i: ['Eye', 'Ih'], j: ['Jay', 'Juh'],
  k: ['Kay', 'Kuh'], l: ['El', 'Luh'], m: ['Em', 'Mmmm'], n: ['En', 'Nnnn'], o: ['Oh', 'Aw'],
  p: ['Pee', 'Puh'], q: ['Cue', 'Kwuh'], r: ['Ar', 'Rrrr'], s: ['Ess', 'Ssss'], t: ['Tee', 'Tuh'],
  u: ['You', 'Uh'], v: ['Vee', 'Vvvv'], w: ['Double you', 'Wuh'], x: ['Ex', 'Ks'], y: ['Why', 'Yuh'], z: ['Zed', 'Zzzz'],
};

export const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

// [emoji (null = a number block), singular, plural]. One theme is picked, then one entry from it.
export const COUNT_THEMES = [
  [['🐠', 'fish', 'fish'], ['🐙', 'octopus', 'octopuses'], ['🐢', 'turtle', 'turtles'], ['🦀', 'crab', 'crabs'], ['🐬', 'dolphin', 'dolphins'], ['🦈', 'shark', 'sharks'], ['🐡', 'pufferfish', 'pufferfish']],
  [['🪐', 'planet', 'planets'], ['🌍', 'planet', 'planets'], ['🌕', 'moon', 'moons'], ['⭐', 'star', 'stars']],
  [[null, 'number block', 'number blocks']],
];
export const BLOCK_COLOURS = ['#c9c9c9', '#e53935', '#fb8c00', '#43a047', '#1e88e5', '#fdd835', '#8e24aa', '#6d4c41', '#ec407a', '#00acc1'];
