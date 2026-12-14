// Emberfall — static game data: terrain, unit classes, and the five campaign maps.
// Everything here is original: names, places, and numbers were written for this game.
(function () {
  'use strict';
  var EF = window.EF = window.EF || {};

  // Terrain legend used by the map strings below.
  // cost = movement points to enter, def = damage soaked, avo = hit% the defender dodges,
  // heal = fraction of max HP restored at the start of the unit's turn.
  EF.TERRAIN = {
    '.': { name: 'Ashen Plain', cost: 1, def: 0, avo: 0, heal: 0, pass: true, blurb: 'Open ground. No cover.' },
    'R': { name: 'Old Road', cost: 1, def: 0, avo: -5, heal: 0, pass: true, blurb: 'Fast, but exposed: -5 avoid.' },
    'F': { name: 'Emberwood', cost: 2, def: 2, avo: 15, heal: 0, pass: true, blurb: '+2 DEF, +15 avoid. Costs 2 to enter.' },
    'H': { name: 'Highland', cost: 2, def: 1, avo: 10, heal: 0, pass: true, rangeBonus: 1, blurb: '+1 DEF, +10 avoid, +1 range for bows & spells.' },
    'T': { name: 'Watch Fort', cost: 1, def: 3, avo: 10, heal: 0.2, pass: true, blurb: '+3 DEF, +10 avoid, heals 20% each turn.' },
    'V': { name: 'Village', cost: 1, def: 1, avo: 10, heal: 0.15, pass: true, blurb: '+1 DEF, +10 avoid, heals 15% each turn.' },
    'B': { name: 'Stone Bridge', cost: 1, def: 0, avo: 0, heal: 0, pass: true, blurb: 'The only way across the river.' },
    'W': { name: 'River', cost: 99, def: 0, avo: 0, heal: 0, pass: false, blurb: 'Impassable. Find a bridge.' },
    'M': { name: 'Cinder Peak', cost: 99, def: 0, avo: 0, heal: 0, pass: false, blurb: 'Impassable rock.' },
    'S': { name: 'Salt Flat', cost: 2, def: 0, avo: 5, heal: 0, pass: true, blurb: 'Crusted salt. Costs 2, +5 avoid.' }
  };

  // Unit classes. minR/maxR are attack ranges in Manhattan tiles.
  // kind drives the drawn figure and the attack animation: blade, lance, bow, spell, heal, dagger.
  EF.CLASSES = {
    knight:  { label: 'Knight',   kind: 'blade',  hp: 34, atk: 13, def: 7, spd: 6,  mov: 4, minR: 1, maxR: 1, weapon: 'Oathblade',   coat: '#2e6f8e', trim: '#ffd24e', desc: 'Armoured wall. Soaks hits, holds bridges and forts.' },
    lancer:  { label: 'Lancer',   kind: 'lance',  hp: 28, atk: 12, def: 5, spd: 8,  mov: 6, minR: 1, maxR: 1, weapon: 'Ash Lance',   coat: '#3f7d4e', trim: '#e8f3d8', desc: 'Fastest legs in the banner. Strikes first, retreats never.' },
    archer:  { label: 'Archer',   kind: 'bow',    hp: 23, atk: 12, def: 3, spd: 9,  mov: 5, minR: 2, maxR: 3, weapon: 'Yew Longbow', coat: '#7a5a2e', trim: '#ffe9b8', desc: 'Range 2-3. Deadly from highlands, helpless up close.' },
    mage:    { label: 'Pyromancer', kind: 'spell', hp: 21, atk: 15, def: 2, spd: 7, mov: 4, minR: 1, maxR: 2, weapon: 'Ember Sigil', coat: '#6b3fa0', trim: '#ffb35c', desc: 'Range 1-2. Fire splashes onto enemies beside the target.' },
    cleric:  { label: 'Cleric',   kind: 'heal',   hp: 24, atk: 11, def: 3, spd: 8,  mov: 5, minR: 1, maxR: 2, weapon: 'Dawn Mace',   coat: '#e8e2d0', trim: '#d9a441', desc: 'Heals allies at range 1-2 instead of attacking.' },
    rogue:   { label: 'Rogue',    kind: 'dagger', hp: 25, atk: 11, def: 4, spd: 12, mov: 6, minR: 1, maxR: 1, weapon: 'Glass Knives', coat: '#3a3f52', trim: '#9fd8e8', desc: 'Acts first almost every round. Huge crit chance.' },
    raider:  { label: 'Raider',   kind: 'blade',  hp: 26, atk: 11, def: 4, spd: 7,  mov: 5, minR: 1, maxR: 1, weapon: 'Notched Axe', coat: '#8e3b2e', trim: '#2b2b2b', desc: 'Ashen Vale sellsword.' },
    brute:   { label: 'Brute',    kind: 'blade',  hp: 40, atk: 14, def: 6, spd: 4,  mov: 4, minR: 1, maxR: 1, weapon: 'Gate Maul',   coat: '#5e2a24', trim: '#c8c8c8', desc: 'Slow, enormous, and very hard to move.' },
    crossbow:{ label: 'Crossbow', kind: 'bow',    hp: 22, atk: 12, def: 3, spd: 6,  mov: 4, minR: 2, maxR: 3, weapon: 'Iron Arbalest', coat: '#74402a', trim: '#d8c9a3', desc: 'Range 2-3. Punishes anyone crossing open ground.' },
    hexer:   { label: 'Hexer',    kind: 'spell',  hp: 20, atk: 13, def: 2, spd: 8,  mov: 4, minR: 1, maxR: 2, weapon: 'Cinder Hex',  coat: '#4a2440', trim: '#ff7a59', desc: 'Range 1-2. Fire splashes, just like yours.' },
    shaman:  { label: 'Shaman',   kind: 'heal',   hp: 23, atk: 11, def: 3, spd: 7,  mov: 5, minR: 1, maxR: 2, weapon: 'Bone Rattle', coat: '#556b2f', trim: '#e8e2d0', desc: 'Keeps the enemy line standing. Kill it early.' },
    warlord: { label: 'Warlord',  kind: 'blade',  hp: 52, atk: 16, def: 8, spd: 7,  mov: 5, minR: 1, maxR: 1, weapon: 'Valebreaker', coat: '#7a1f1f', trim: '#ffd24e', desc: 'The banner-thief of the Ashen Vale.' }
  };

  // The player's named heroes. Levels and XP persist across the campaign.
  EF.HEROES = [
    { id: 'serah', name: 'Serah', cls: 'knight' },
    { id: 'bram',  name: 'Bram',  cls: 'lancer' },
    { id: 'wren',  name: 'Wren',  cls: 'archer' },
    { id: 'ilse',  name: 'Ilse',  cls: 'mage' },
    { id: 'noa',   name: 'Noa',   cls: 'cleric' },
    { id: 'fen',   name: 'Fen',   cls: 'rogue' }
  ];

  // Five hand-drawn maps, 12 x 9. Objective types: rout (kill all), boss (kill the marked
  // leader), seize (end a hero's turn on the glowing fort), survive (hold N rounds).
  EF.MAPS = [
    {
      name: 'I. The Ford at Emberwood',
      place: 'Emberwood Ford',
      objective: 'rout', par: 6,
      brief: 'Raiders hold the ford. Rout them all — use the woods for cover and put Wren on the highland.',
      grid: [
        'FF....H..FF.',
        'F..R...H..F.',
        '..RR..FF....',
        '.H.RR....W..',
        '...RR.BB.WF.',
        '.F..R..W.W..',
        '..F.RR.WW...',
        '....R.H..FF.',
        '.FF...H...F.'
      ],
      heroes: [ ['serah', 1, 4], ['bram', 1, 6], ['wren', 0, 3], ['ilse', 0, 5], ['noa', 1, 7] ],
      enemies: [
        ['raider', 'Raider', 8, 3], ['raider', 'Raider', 10, 5], ['crossbow', 'Crossbow', 10, 2],
        ['raider', 'Raider', 6, 6], ['hexer', 'Hexer', 10, 6]
      ]
    },
    {
      name: 'II. Salt and Cinders',
      place: 'The Salt Flats',
      objective: 'seize', par: 7, seizeAt: [10, 4],
      brief: 'Fen joins the banner. Seize the watch fort on the far shore — end any hero turn standing on it.',
      grid: [
        'MM..SS....FF',
        'M...SS.H..F.',
        '..F.SS...H..',
        '....SS.WW...',
        '.V..SS.BB.T.',
        '....SS.WW...',
        '..F.SS...H..',
        '.H..SS.H..F.',
        'MM..SS....FF'
      ],
      heroes: [ ['serah', 1, 4], ['bram', 2, 3], ['wren', 1, 2], ['ilse', 1, 6], ['noa', 2, 5], ['fen', 0, 4] ],
      enemies: [
        ['raider', 'Raider', 8, 2], ['raider', 'Raider', 8, 6], ['crossbow', 'Crossbow', 9, 1],
        ['brute', 'Brute', 9, 4], ['hexer', 'Hexer', 10, 7], ['raider', 'Raider', 7, 7]
      ]
    },
    {
      name: 'III. The Burning Orchard',
      place: 'Orchard of Ash',
      objective: 'rout', par: 7,
      brief: 'Hexers hide in the orchard rows and their shaman mends them. Burn the line out — splash damage is your friend.',
      grid: [
        'F.F.F..F.F.F',
        '.F.F.HF.F.F.',
        'F.F.F..F.F.F',
        '..R.RR.R....',
        'V.RR..RR..V.',
        '..R.RR.R....',
        'F.F.F..F.F.F',
        '.F.F.HF.F.F.',
        'F.F.F..F.F.F'
      ],
      heroes: [ ['serah', 1, 4], ['bram', 2, 3], ['wren', 0, 4], ['ilse', 1, 5], ['noa', 0, 3], ['fen', 2, 5] ],
      enemies: [
        ['hexer', 'Hexer', 8, 2], ['hexer', 'Hexer', 8, 6], ['shaman', 'Shaman', 10, 4],
        ['raider', 'Raider', 7, 4], ['raider', 'Raider', 9, 3], ['crossbow', 'Crossbow', 11, 4],
        ['brute', 'Brute', 9, 5]
      ]
    },
    {
      name: 'IV. Hold the Gatehouse',
      place: 'Gatehouse of Thorns',
      objective: 'survive', par: 6, surviveRounds: 6,
      brief: 'Hold the gatehouse for 6 rounds. The fort heals whoever stands on it — rotate your wounded through.',
      grid: [
        'MM...FF...MM',
        'M..H....H..M',
        '..F..TT..F..',
        '....F..F....',
        '.H...RR...H.',
        '....F..F....',
        '..F..TT..F..',
        'M..H....H..M',
        'MM...FF...MM'
      ],
      heroes: [ ['serah', 5, 4], ['bram', 4, 4], ['wren', 5, 3], ['ilse', 6, 5], ['noa', 6, 4], ['fen', 7, 4] ],
      enemies: [
        ['raider', 'Raider', 1, 1], ['raider', 'Raider', 10, 1], ['crossbow', 'Crossbow', 1, 7],
        ['hexer', 'Hexer', 10, 7], ['brute', 'Brute', 5, 0], ['brute', 'Brute', 6, 8],
        ['raider', 'Raider', 0, 4], ['raider', 'Raider', 11, 4]
      ]
    },
    {
      name: 'V. The Warlord of the Vale',
      place: 'Cinder Throne',
      objective: 'boss', par: 8,
      brief: 'Varg the Valebreaker waits on his cinder throne. Bring him down — his guard will not make it easy.',
      grid: [
        'M.F....H..FM',
        '.F..WW....F.',
        '..H.WW.H....',
        '....BB..F...',
        '.V..BB...T..',
        '....BB..F...',
        '..H.WW.H....',
        '.F..WW....F.',
        'M.F....H..FM'
      ],
      heroes: [ ['serah', 1, 4], ['bram', 2, 3], ['wren', 0, 3], ['ilse', 1, 5], ['noa', 0, 5], ['fen', 2, 5] ],
      enemies: [
        ['warlord', 'Varg, the Valebreaker', 10, 4], ['brute', 'Guard', 9, 3],
        ['brute', 'Guard', 9, 5], ['hexer', 'Hexer', 10, 2], ['shaman', 'Shaman', 11, 4],
        ['crossbow', 'Crossbow', 10, 6], ['raider', 'Raider', 8, 4]
      ]
    }
  ];

  EF.DIFFICULTIES = {
    story:  { label: 'Story',  enemyHp: 0.85, enemyAtk: -2, blurb: 'For the tale, not the scars.' },
    normal: { label: 'Normal', enemyHp: 1.0,  enemyAtk: 0,  blurb: 'The intended campaign.' },
    hard:   { label: 'Hard',   enemyHp: 1.18, enemyAtk: 2,  blurb: 'The Vale shows no mercy.' }
  };
})();
