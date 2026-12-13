// Ashen Grid — static game data: terrain, unit classes and the three chapters.
// Everything original: names, classes, maps and flavour written for this game.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 72;

export const TERRAIN = {
  '.': { name: 'Ash plain', cost: 1, def: 0, avoid: 0, color: '#3a415f', dark: '#323a55' },
  'r': { name: 'Old road', cost: 1, def: 0, avoid: 0, color: '#6b5a43', dark: '#5d4e39' },
  'f': { name: 'Emberwood', cost: 2, def: 2, avoid: 20, color: '#2c4a38', dark: '#24402f' },
  'h': { name: 'High crag', cost: 2, def: 2, avoid: 15, color: '#5d5468', dark: '#4f475c', high: true },
  'w': { name: 'Black water', cost: 99, def: 0, avoid: 0, color: '#1d3a5c', dark: '#17304e', blocked: true },
  'F': { name: 'Lantern fort', cost: 1, def: 3, avoid: 25, color: '#7a6238', dark: '#68532e', heal: 6 },
  'b': { name: 'Bridge', cost: 1, def: 0, avoid: 0, color: '#7d6748', dark: '#6c583d' },
  'x': { name: 'Cinder vent', cost: 2, def: 0, avoid: 0, color: '#4a2c28', dark: '#3e2421', burn: 4 },
};

export const CLASSES = {
  lanternKnight: {
    label: 'Lantern Knight', face: '🛡️', move: 5, range: [1, 1], hp: 34, atk: 11, def: 7,
    skl: 8, spd: 6, weapon: 'Dawnbrand', magic: false, color: '#4da3ff', cloak: '#2e5ea8',
    blurb: 'Front line. Holds a bridge alone and dares the ash to cross.',
    abilities: [
      { id: 'cleave', name: 'Cleave', desc: 'Hit target + adjacent foes', cd: 3 },
      { id: 'bulwark', name: 'Bulwark', desc: '+5 DEF until next turn', cd: 3 },
    ],
  },
  reedArcher: {
    label: 'Reed Archer', face: '🏹', move: 5, range: [2, 3], hp: 24, atk: 10, def: 4,
    skl: 11, spd: 9, weapon: 'Heron bow', magic: false, color: '#7ee08a', cloak: '#2f6b3a',
    blurb: 'Shoots over water and walls. Deadly from a crag, fragile up close.',
    abilities: [
      { id: 'volley', name: 'Rain Volley', desc: 'Strike a 3×3 area at range', cd: 4 },
      { id: 'pin', name: 'Pinning Shot', desc: 'Damage + halve enemy move', cd: 3 },
    ],
  },
  cinderMage: {
    label: 'Cinder Mage', face: '🔥', move: 4, range: [1, 2], hp: 22, atk: 13, def: 3,
    skl: 9, spd: 7, weapon: 'Ember tome', magic: true, color: '#ff9a4d', cloak: '#8c3d1d',
    blurb: 'Magic ignores armour. One fireball can end a clustered push.',
    abilities: [
      { id: 'fireball', name: 'Fireball', desc: 'Splash damage around target', cd: 3 },
      { id: 'blink', name: 'Ember Blink', desc: 'Teleport up to 4 tiles', cd: 4 },
    ],
  },
  tideCleric: {
    label: 'Tide Cleric', face: '💧', move: 5, range: [1, 2], hp: 25, atk: 8, def: 5,
    skl: 8, spd: 8, weapon: 'Tide bell', magic: true, color: '#39d0c4', cloak: '#1d6b66',
    blurb: 'Heals allies and rings the bell that scatters ash-wraiths.',
    abilities: [
      { id: 'mend', name: 'Mend', desc: 'Heal an ally for 14 HP', cd: 0 },
      { id: 'sanctuary', name: 'Sanctuary', desc: 'Heal all allies in 2 tiles', cd: 4 },
    ],
  },
  veilScout: {
    label: 'Veil Scout', face: '🗡️', move: 7, range: [1, 1], hp: 26, atk: 10, def: 4,
    skl: 12, spd: 12, weapon: 'Glass knife', magic: false, color: '#cdbfff', cloak: '#4a3d7a',
    blurb: 'Fastest feet on the grid. Strikes from behind for double damage.',
    abilities: [
      { id: 'backstab', name: 'Backstab', desc: '×2 damage from behind/side', cd: 2 },
      { id: 'smoke', name: 'Smoke Veil', desc: '+40 avoid until next turn', cd: 3 },
    ],
  },
  ashBrute: {
    label: 'Ash Brute', face: '👹', move: 4, range: [1, 1], hp: 38, atk: 13, def: 6,
    skl: 6, spd: 4, weapon: 'Cinder maul', magic: false, color: '#ff5d5d', cloak: '#6e2424',
    blurb: 'Slow, enormous, and very angry about the lanterns.',
    abilities: [{ id: 'cleave', name: 'Cleave', desc: 'Hit target + adjacent foes', cd: 3 }],
  },
  ashArcher: {
    label: 'Ash Archer', face: '🎯', move: 5, range: [2, 3], hp: 23, atk: 10, def: 3,
    skl: 10, spd: 8, weapon: 'Char bow', magic: false, color: '#ff8a6b', cloak: '#74301f',
    blurb: 'Picks off clerics first. Keep your healers behind the knight.',
    abilities: [{ id: 'pin', name: 'Pinning Shot', desc: 'Damage + halve enemy move', cd: 3 }],
  },
  ashShaman: {
    label: 'Ash Shaman', face: '🌋', move: 4, range: [1, 2], hp: 24, atk: 12, def: 4,
    skl: 8, spd: 6, weapon: 'Vent staff', magic: true, color: '#ffb04d', cloak: '#7a4a14',
    blurb: 'Calls fire out of the vents. Magic ignores your armour.',
    abilities: [{ id: 'fireball', name: 'Fireball', desc: 'Splash damage around target', cd: 3 }],
  },
  cinderWolf: {
    label: 'Cinder Wolf', face: '🐺', move: 7, range: [1, 1], hp: 24, atk: 11, def: 3,
    skl: 10, spd: 11, weapon: 'Ember fangs', magic: false, color: '#ff7a9c', cloak: '#6e2438',
    blurb: 'Runs the flank in one turn. Do not leave Mira alone.',
    abilities: [{ id: 'backstab', name: 'Backstab', desc: '×2 damage from behind/side', cd: 2 }],
  },
  ashWarden: {
    label: 'The Ash Warden', face: '👑', move: 4, range: [1, 2], hp: 58, atk: 15, def: 9,
    skl: 10, spd: 7, weapon: 'Warden’s brand', magic: true, color: '#ffd24d', cloak: '#5c1414',
    blurb: 'He snuffed the first lantern. Tonight the grid takes it back.',
    abilities: [
      { id: 'fireball', name: 'Fireball', desc: 'Splash damage around target', cd: 3 },
      { id: 'cleave', name: 'Cleave', desc: 'Hit target + adjacent foes', cd: 3 },
    ],
  },
};

function u(cls, name, side, x, y, extra = {}) {
  return { cls, name, side, x, y, ...extra };
}

export const CHAPTERS = [
  {
    title: 'Chapter I — The Drowned Causeway',
    objective: 'Defeat every Ashen raider. Keep Mira the cleric alive.',
    intro: 'Raiders have cut the causeway and the village lanterns are going out one by one. ' +
      'Hold the bridge, use the Emberwood for cover, and show the forecast before every strike — ' +
      'a shot you preview is a shot that lands.',
    map: [
      '..ff....ff..',
      '.f..ww....f.',
      '....ww..h...',
      '.h..ww......',
      '..rrbbbrr.F.',
      '....ww...f..',
      '.f..ww..ff..',
      '....ww....h.',
      '..f....f....',
    ],
    units: [
      u('lanternKnight', 'Bram', 'ally', 1, 4),
      u('reedArcher', 'Sella', 'ally', 1, 3),
      u('cinderMage', 'Odo', 'ally', 0, 5),
      u('tideCleric', 'Mira', 'ally', 1, 5, { lord: true }),
      u('veilScout', 'Wren', 'ally', 2, 6),
      u('ashBrute', 'Ghor', 'enemy', 8, 4),
      u('ashArcher', 'Vex', 'enemy', 10, 3),
      u('cinderWolf', 'Emberfang', 'enemy', 9, 6),
      u('ashShaman', 'Sut', 'enemy', 10, 5),
      u('ashBrute', 'Malk', 'enemy', 9, 2),
      u('cinderWolf', 'Ashpaw', 'enemy', 11, 7),
    ],
  },
  {
    title: 'Chapter II — Emberwood Ambush',
    objective: 'Survive the ambush: rout the pack. Forest grants +2 DEF, +20 avoid.',
    intro: 'The Emberwood burns without flame and the wolves know every path. ' +
      'Fight from the trees, keep the formation tight, and let Sella shoot over the river bend.',
    map: [
      'fff..ww..fff',
      'ff...ww...ff',
      '.f.h.ww.f...',
      '....fbb.f.h.',
      '..ff....ff..',
      '.h..fxxf....',
      '....fxxf.ff.',
      'ff...ww...f.',
      'fff..ww..Ff.',
    ],
    units: [
      u('lanternKnight', 'Bram', 'ally', 1, 4),
      u('reedArcher', 'Sella', 'ally', 0, 3),
      u('cinderMage', 'Odo', 'ally', 1, 5),
      u('tideCleric', 'Mira', 'ally', 0, 4, { lord: true }),
      u('veilScout', 'Wren', 'ally', 2, 3),
      u('cinderWolf', 'Emberfang', 'enemy', 9, 1),
      u('cinderWolf', 'Ashpaw', 'enemy', 10, 7),
      u('ashArcher', 'Vex', 'enemy', 10, 3),
      u('ashShaman', 'Sut', 'enemy', 9, 5),
      u('ashBrute', 'Ghor', 'enemy', 8, 4),
      u('ashBrute', 'Malk', 'enemy', 11, 4),
      u('ashArcher', 'Rook', 'enemy', 11, 2),
    ],
  },
  {
    title: 'Chapter III — The Warden’s Grid',
    objective: 'Defeat the Ash Warden. The fort heals 6 HP; vents burn for 4.',
    intro: 'At the top of the grid the Warden waits beside the last unlit lantern. ' +
      'Every ability you saved is for this. Blink Odo in, pin the wolves, and light it.',
    map: [
      '..h..FF..h..',
      '.f...rr...f.',
      '....frrf....',
      '.xx..rr..xx.',
      '..f..rr..f..',
      '.h...rr...h.',
      '....frrf....',
      '.f...rr...f.',
      '..h..rr..h..',
    ],
    units: [
      u('lanternKnight', 'Bram', 'ally', 5, 8),
      u('reedArcher', 'Sella', 'ally', 4, 7),
      u('cinderMage', 'Odo', 'ally', 6, 8),
      u('tideCleric', 'Mira', 'ally', 6, 7, { lord: true }),
      u('veilScout', 'Wren', 'ally', 7, 8),
      u('ashWarden', 'Ash Warden', 'enemy', 5, 1, { boss: true }),
      u('ashBrute', 'Ghor', 'enemy', 4, 2),
      u('ashBrute', 'Malk', 'enemy', 7, 2),
      u('ashShaman', 'Sut', 'enemy', 3, 3),
      u('ashArcher', 'Vex', 'enemy', 8, 3),
      u('cinderWolf', 'Emberfang', 'enemy', 2, 5),
      u('cinderWolf', 'Ashpaw', 'enemy', 9, 5),
    ],
  },
];

export const UPGRADES = [
  { id: 'hp', name: 'Lantern Oil', desc: 'Whole party +6 max HP and healed' },
  { id: 'atk', name: 'Sharpened Dawn', desc: 'Whole party +2 ATK' },
  { id: 'move', name: 'Reed Sandals', desc: 'Whole party +1 MOV' },
];
