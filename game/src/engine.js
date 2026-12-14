// Emberfall — battle engine: turn order, movement, combat maths, enemy AI, win/lose.
// Pure logic, no DOM: the same functions drive the UI, the AI, and the forecasts.
(function () {
  'use strict';
  var EF = window.EF;
  var W = 12, H = 9;
  EF.BOARD_W = W; EF.BOARD_H = H;
  EF.key = function (x, y) { return x + ',' + y; };
  EF.inBoard = function (x, y) { return x >= 0 && y >= 0 && x < W && y < H; };
  EF.manhattan = function (ax, ay, bx, by) { return Math.abs(ax - bx) + Math.abs(ay - by); };

  // Small seeded RNG so a battle can be replayed and screenshots stay deterministic.
  EF.makeRng = function (seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  };

  function heroById(id) {
    for (var i = 0; i < EF.HEROES.length; i++) if (EF.HEROES[i].id === id) return EF.HEROES[i];
    return null;
  }

  // Build a fresh battle from a campaign map. roster = { heroId: {level, xp} }.
  EF.newBattle = function (mapIdx, difficulty, roster, seed) {
    var map = EF.MAPS[mapIdx];
    var diff = EF.DIFFICULTIES[difficulty] || EF.DIFFICULTIES.normal;
    var state = {
      mapIdx: mapIdx, map: map, difficulty: difficulty, round: 1,
      units: [], queue: [], activeId: null, over: null, log: [],
      rng: EF.makeRng(seed || (1234567 + mapIdx * 7919)),
      stats: { kills: 0, losses: 0, damageDealt: 0, healingDone: 0 }
    };
    map.heroes.forEach(function (h) {
      var hero = heroById(h[0]);
      var saved = (roster && roster[h[0]]) || { level: 1, xp: 0 };
      state.units.push(makeUnit(state, 'player', hero.cls, hero.name, h[1], h[2], saved.level, saved.xp, h[0]));
    });
    map.enemies.forEach(function (e, i) {
      var u = makeUnit(state, 'enemy', e[0], e[1], e[2], e[3], 1 + Math.floor(mapIdx / 2), 0, 'foe' + i);
      u.maxHp = Math.round(u.maxHp * diff.enemyHp); u.hp = u.maxHp;
      u.atk = Math.max(1, u.atk + diff.enemyAtk);
      if (e[0] === 'warlord' || (map.objective === 'boss' && i === 0)) u.boss = true;
      state.units.push(u);
    });
    startRound(state);
    return state;
  };

  function makeUnit(state, side, cls, name, x, y, level, xp, id) {
    var c = EF.CLASSES[cls];
    var bonus = level - 1;
    var u = {
      id: id, side: side, cls: cls, name: name, x: x, y: y,
      level: level, xp: xp || 0,
      maxHp: c.hp + bonus * 3, atk: c.atk + bonus, def: c.def + Math.floor(bonus / 2),
      spd: c.spd + Math.floor(bonus / 2), mov: c.mov, minR: c.minR, maxR: c.maxR,
      alive: true, boss: false, acted: false, movedFrom: null
    };
    u.hp = u.maxHp;
    return u;
  }

  EF.unitById = function (state, id) {
    for (var i = 0; i < state.units.length; i++) if (state.units[i].id === id) return state.units[i];
    return null;
  };
  EF.unitAt = function (state, x, y) {
    for (var i = 0; i < state.units.length; i++) {
      var u = state.units[i];
      if (u.alive && u.x === x && u.y === y) return u;
    }
    return null;
  };
  EF.terrainAt = function (state, x, y) {
    return EF.TERRAIN[state.map.grid[y][x]] || EF.TERRAIN['.'];
  };
  EF.living = function (state, side) {
    return state.units.filter(function (u) { return u.alive && (!side || u.side === side); });
  };

  // Turn order: fastest first; ties go to the player, then to roster order.
  // The queue holds the rest of this round; the UI shows active + queue as the order bar.
  function sortQueue(state) {
    state.queue = EF.living(state).slice().sort(function (a, b) {
      if (b.spd !== a.spd) return b.spd - a.spd;
      if (a.side !== b.side) return a.side === 'player' ? -1 : 1;
      return state.units.indexOf(a) - state.units.indexOf(b);
    }).map(function (u) { return u.id; });
  }
  function startRound(state) {
    state.units.forEach(function (u) { u.acted = false; u.movedFrom = null; });
    sortQueue(state);
    advance(state);
  }
  // Move to the next living unit; returns events (healing, new round, battle end).
  EF.advance = function (state) { return advance(state); };
  function advance(state) {
    var events = [];
    while (state.queue.length) {
      var id = state.queue.shift();
      var u = EF.unitById(state, id);
      if (!u || !u.alive) continue;
      state.activeId = id;
      var t = EF.terrainAt(state, u.x, u.y);
      if (t.heal > 0 && u.hp < u.maxHp) {
        var healed = Math.min(u.maxHp - u.hp, Math.ceil(u.maxHp * t.heal));
        u.hp += healed;
        events.push({ type: 'terrainHeal', unit: u, amount: healed, terrain: t.name });
      }
      return events;
    }
    // Round finished.
    if (state.map.objective === 'survive' && state.round >= state.map.surviveRounds) {
      state.over = 'victory'; state.activeId = null;
      events.push({ type: 'over', result: 'victory', reason: 'You held the gatehouse.' });
      return events;
    }
    state.round += 1;
    events.push({ type: 'round', round: state.round });
    startRound(state);
    return events;
  }
  EF.activeUnit = function (state) { return EF.unitById(state, state.activeId); };
  // Active unit first, then everyone still to act this round — for the order bar.
  EF.turnOrder = function (state) {
    var ids = [];
    if (state.activeId) ids.push(state.activeId);
    state.queue.forEach(function (id) {
      var u = EF.unitById(state, id);
      if (u && u.alive) ids.push(id);
    });
    return ids.map(function (id) { return EF.unitById(state, id); });
  };

  // Dijkstra over terrain costs. Enemies block passage; allies can be passed, not shared.
  EF.reachable = function (state, unit) {
    var best = {};
    var startKey = EF.key(unit.x, unit.y);
    best[startKey] = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
    var frontier = [best[startKey]];
    while (frontier.length) {
      frontier.sort(function (a, b) { return a.cost - b.cost; });
      var cur = frontier.shift();
      if (best[EF.key(cur.x, cur.y)].cost < cur.cost) continue;
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var d = 0; d < 4; d++) {
        var nx = cur.x + dirs[d][0], ny = cur.y + dirs[d][1];
        if (!EF.inBoard(nx, ny)) continue;
        var t = EF.terrainAt(state, nx, ny);
        if (!t.pass) continue;
        var occ = EF.unitAt(state, nx, ny);
        if (occ && occ.side !== unit.side) continue;
        var cost = cur.cost + t.cost;
        if (cost > unit.mov) continue;
        var k = EF.key(nx, ny);
        if (!best[k] || cost < best[k].cost) {
          best[k] = { x: nx, y: ny, cost: cost, path: cur.path.concat([{ x: nx, y: ny }]) };
          frontier.push(best[k]);
        }
      }
    }
    // Cannot end on an ally's tile (own start tile is fine).
    Object.keys(best).forEach(function (k) {
      var cell = best[k];
      var occ = EF.unitAt(state, cell.x, cell.y);
      if (occ && occ.id !== unit.id) delete best[k];
    });
    return best;
  };

  // Effective max range from a tile (highlands extend bows and spells).
  EF.maxRangeFrom = function (state, unit, x, y) {
    var t = EF.terrainAt(state, x, y);
    return unit.maxR + (unit.maxR > 1 && t.rangeBonus ? t.rangeBonus : 0);
  };
  EF.inRange = function (state, unit, fromX, fromY, tx, ty) {
    var d = EF.manhattan(fromX, fromY, tx, ty);
    return d >= unit.minR && d <= EF.maxRangeFrom(state, unit, fromX, fromY);
  };
  // Units this unit could attack (or heal, for clerics/shamans) standing on (x, y).
  EF.targetsFrom = function (state, unit, x, y) {
    var healing = EF.CLASSES[unit.cls].kind === 'heal';
    return EF.living(state).filter(function (other) {
      if (other.id === unit.id) return false;
      if (healing) return other.side === unit.side && other.hp < other.maxHp && EF.inRange(state, unit, x, y, other.x, other.y);
      return other.side !== unit.side && EF.inRange(state, unit, x, y, other.x, other.y);
    });
  };
  // Every tile a side threatens next turn (for the danger-zone overlay).
  EF.threatTiles = function (state, side) {
    var set = {};
    EF.living(state, side).forEach(function (u) {
      if (EF.CLASSES[u.cls].kind === 'heal') return;
      var reach = EF.reachable(state, u);
      Object.keys(reach).forEach(function (k) {
        var cell = reach[k];
        var maxR = EF.maxRangeFrom(state, u, cell.x, cell.y);
        for (var dx = -maxR; dx <= maxR; dx++) {
          for (var dy = -maxR; dy <= maxR; dy++) {
            var d = Math.abs(dx) + Math.abs(dy);
            if (d < u.minR || d > maxR) continue;
            var tx = cell.x + dx, ty = cell.y + dy;
            if (EF.inBoard(tx, ty)) set[EF.key(tx, ty)] = true;
          }
        }
      });
    });
    return set;
  };

  // Combat forecast: exactly what the panel shows, exactly what resolveAttack rolls.
  EF.forecast = function (state, attacker, defender, fromX, fromY) {
    var defTerrain = EF.terrainAt(state, defender.x, defender.y);
    var atkTerrain = EF.terrainAt(state, fromX, fromY);
    var dmg = Math.max(1, attacker.atk - (defender.def + defTerrain.def));
    var hit = 92 - defTerrain.avo + (attacker.spd - defender.spd) * 2 + (atkTerrain.rangeBonus && attacker.maxR > 1 ? 5 : 0);
    hit = Math.max(55, Math.min(100, hit));
    var crit = Math.max(0, Math.min(45, 6 + (attacker.spd - defender.spd) * 3));
    var counter = null;
    if (EF.CLASSES[defender.cls].kind !== 'heal' && EF.inRange(state, defender, defender.x, defender.y, fromX, fromY)) {
      var cDmg = Math.max(1, defender.atk - (attacker.def + atkTerrain.def));
      var cHit = Math.max(55, Math.min(100, 92 - atkTerrain.avo + (defender.spd - attacker.spd) * 2));
      counter = { dmg: cDmg, hit: cHit, crit: Math.max(0, Math.min(45, 6 + (defender.spd - attacker.spd) * 3)) };
    }
    var splash = [];
    if (EF.CLASSES[attacker.cls].kind === 'spell') {
      splash = EF.living(state, defender.side).filter(function (o) {
        return o.id !== defender.id && EF.manhattan(o.x, o.y, defender.x, defender.y) === 1;
      }).map(function (o) { return { unit: o, dmg: Math.max(1, Math.ceil(dmg / 2)) }; });
    }
    return { dmg: dmg, hit: hit, crit: crit, counter: counter, splash: splash, kills: dmg >= defender.hp };
  };
  EF.healAmount = function (healer) { return 10 + Math.floor(healer.atk / 2); };

  function gainXp(state, unit, amount, events) {
    if (unit.side !== 'player' || !unit.alive) return;
    unit.xp += amount;
    while (unit.xp >= 100) {
      unit.xp -= 100; unit.level += 1;
      unit.maxHp += 3; unit.hp = Math.min(unit.maxHp, unit.hp + 3);
      unit.atk += 1;
      if (unit.level % 2 === 0) unit.def += 1; else unit.spd += 1;
      events.push({ type: 'levelUp', unit: unit });
    }
  }

  // Resolve an attack (or heal). Returns a list of animation-ready events.
  EF.resolveAction = function (state, attacker, target) {
    var events = [];
    if (EF.CLASSES[attacker.cls].kind === 'heal') {
      var amount = Math.min(target.maxHp - target.hp, EF.healAmount(attacker));
      target.hp += amount;
      if (attacker.side === 'player') state.stats.healingDone += amount;
      events.push({ type: 'heal', from: attacker, to: target, amount: amount });
      gainXp(state, attacker, 16, events);
      return finishAction(state, attacker, events);
    }
    var f = EF.forecast(state, attacker, target, attacker.x, attacker.y);
    strike(state, attacker, target, f.dmg, f.hit, f.crit, events, false);
    f.splash.forEach(function (s) {
      if (s.unit.alive) strike(state, attacker, s.unit, s.dmg, 100, 0, events, true);
    });
    if (target.alive && f.counter) {
      strike(state, target, attacker, f.counter.dmg, f.counter.hit, f.counter.crit, events, false, true);
    }
    gainXp(state, attacker, events.some(function (e) { return e.type === 'death' && e.unit.side !== attacker.side; }) ? 34 : 13, events);
    return finishAction(state, attacker, events);
  };

  function strike(state, attacker, defender, dmg, hit, crit, events, isSplash, isCounter) {
    var roll = state.rng() * 100;
    if (roll >= hit) {
      events.push({ type: 'miss', from: attacker, to: defender, splash: !!isSplash, counter: !!isCounter });
      return;
    }
    var isCrit = state.rng() * 100 < crit;
    var dealt = isCrit ? Math.ceil(dmg * 1.6) : dmg;
    defender.hp = Math.max(0, defender.hp - dealt);
    if (attacker.side === 'player') state.stats.damageDealt += dealt;
    events.push({ type: 'hit', from: attacker, to: defender, dmg: dealt, crit: isCrit, splash: !!isSplash, counter: !!isCounter });
    if (defender.hp <= 0 && defender.alive) {
      defender.alive = false;
      if (defender.side === 'enemy') state.stats.kills += 1; else state.stats.losses += 1;
      events.push({ type: 'death', unit: defender, by: attacker });
    }
  }

  function finishAction(state, unit, events) {
    unit.acted = true;
    var end = checkEnd(state);
    if (end) { events.push(end); return events; }
    return events.concat(advance(state));
  }
  // Ending a turn without attacking (Wait). Also checks the seize objective.
  EF.endTurn = function (state, unit) {
    var events = [{ type: 'wait', unit: unit }];
    return finishAction(state, unit, events);
  };

  function checkEnd(state) {
    if (state.over) return null;
    var players = EF.living(state, 'player');
    var enemies = EF.living(state, 'enemy');
    if (!players.length) {
      state.over = 'defeat'; state.activeId = null;
      return { type: 'over', result: 'defeat', reason: 'The banner has fallen.' };
    }
    var obj = state.map.objective;
    // Routing the field always ends the battle, whatever the stated objective:
    // otherwise a seize/survive map could soft-lock with nobody left to fight.
    if (!enemies.length) {
      state.over = 'victory'; state.activeId = null;
      return { type: 'over', result: 'victory', reason: 'The field is yours.' };
    }
    if (obj === 'boss' && !enemies.some(function (u) { return u.boss; })) {
      state.over = 'victory'; state.activeId = null;
      return { type: 'over', result: 'victory', reason: 'The Valebreaker has fallen.' };
    }
    if (obj === 'seize' && state.map.seizeAt) {
      var sx = state.map.seizeAt[0], sy = state.map.seizeAt[1];
      var holder = EF.unitAt(state, sx, sy);
      if (holder && holder.side === 'player' && holder.acted) {
        state.over = 'victory'; state.activeId = null;
        return { type: 'over', result: 'victory', reason: holder.name + ' seized the fort.' };
      }
    }
    return null;
  }
  EF.checkEnd = checkEnd;

  // ---- Enemy AI -------------------------------------------------------------
  // Scores every reachable tile × every target from it: expected damage, kills,
  // target value, terrain cover, and how exposed the tile is to the heroes.
  // Healers mend the most wounded ally; units with no shot advance on the nearest hero.
  EF.planEnemyTurn = function (state, unit) {
    var reach = EF.reachable(state, unit);
    var cells = Object.keys(reach).map(function (k) { return reach[k]; });
    var healing = EF.CLASSES[unit.cls].kind === 'heal';
    var best = null;
    cells.forEach(function (cell) {
      var terrain = EF.terrainAt(state, cell.x, cell.y);
      var cover = terrain.def * 2.2 + terrain.avo * 0.06;
      var targets = EF.targetsFrom(state, unit, cell.x, cell.y);
      targets.forEach(function (target) {
        var score;
        if (healing) {
          var amount = Math.min(target.maxHp - target.hp, EF.healAmount(unit));
          score = amount * 2.4 + (target.boss ? 30 : 0) + cover;
        } else {
          var f = EF.forecast(state, unit, target, cell.x, cell.y);
          var expected = f.dmg * (f.hit / 100) * (1 + f.crit / 160);
          score = expected * 3 + cover;
          if (f.dmg >= target.hp) score += 55;                    // secure the kill
          score += (1 - target.hp / target.maxHp) * 14;            // finish the wounded
          if (EF.CLASSES[target.cls].kind === 'heal') score += 10; // hunt their cleric
          if (EF.CLASSES[target.cls].kind === 'spell') score += 7;
          f.splash.forEach(function (s) { score += s.dmg * 1.6; });
          if (f.counter) score -= f.counter.dmg * (f.counter.hit / 100) * 1.7;
          if (f.counter && f.counter.dmg >= unit.hp) score -= 40;  // do not suicide
        }
        // Exposure: heroes who could hit this tile next round.
        EF.living(state, 'player').forEach(function (hero) {
          if (EF.CLASSES[hero.cls].kind === 'heal') return;
          if (EF.manhattan(hero.x, hero.y, cell.x, cell.y) <= hero.mov + EF.maxRangeFrom(state, hero, hero.x, hero.y)) {
            score -= Math.max(1, hero.atk - unit.def) * 0.55;
          }
        });
        score -= cell.cost * 0.15;
        if (!best || score > best.score) best = { score: score, cell: cell, target: target };
      });
    });
    if (best && best.score > -12) return { path: best.cell.path, target: best.target };
    // No worthwhile shot: advance toward the nearest hero (or wounded ally for healers),
    // preferring cover on the way. Bosses hold their ground until heroes come close.
    var goal = null, goalDist = 1e9;
    var pool = healing
      ? EF.living(state, unit.side).filter(function (u) { return u.hp < u.maxHp; })
      : EF.living(state, 'player');
    if (!pool.length) pool = EF.living(state, 'player');
    pool.forEach(function (u) {
      var d = EF.manhattan(unit.x, unit.y, u.x, u.y);
      if (d < goalDist) { goalDist = d; goal = u; }
    });
    if (unit.boss && goalDist > unit.mov + 3) return { path: [{ x: unit.x, y: unit.y }], target: null };
    var bestCell = null, bestScore = -1e9;
    cells.forEach(function (cell) {
      var d = goal ? EF.manhattan(cell.x, cell.y, goal.x, goal.y) : 0;
      var t = EF.terrainAt(state, cell.x, cell.y);
      var s = -d * 4 + t.def * 2 + t.avo * 0.05 - cell.cost * 0.1;
      if (s > bestScore) { bestScore = s; bestCell = cell; }
    });
    return { path: bestCell ? bestCell.path : [{ x: unit.x, y: unit.y }], target: null };
  };

  // Star rating for the results screen: victory, speed vs par, and no losses.
  EF.starRating = function (state) {
    if (state.over !== 'victory') return 0;
    var stars = 1;
    if (state.round <= state.map.par) stars += 1;
    if (state.stats.losses === 0) stars += 1;
    return stars;
  };
})();
