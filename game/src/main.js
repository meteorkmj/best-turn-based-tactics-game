// Emberfall — game shell: input (mouse + keyboard), turn flow, enemy AI pacing,
// animations, HUD panels, campaign progress, and deterministic screenshot scenes.
(function () {
  'use strict';
  var EF = window.EF;
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var SHOT = params.get('shot');
  var SEED = parseInt(params.get('seed') || '20261214', 10);

  // ---------- campaign progress (localStorage, with a safe fallback) ----------
  var progress = { unlocked: 1, stars: {}, difficulty: 'normal', roster: {} };
  try {
    var saved = JSON.parse(localStorage.getItem('emberfall-v1') || 'null');
    if (saved && !SHOT) progress = Object.assign(progress, saved);
  } catch (e) { /* private mode: play session-only */ }
  function saveProgress() {
    if (SHOT) return;
    try { localStorage.setItem('emberfall-v1', JSON.stringify(progress)); } catch (e) { /* ignore */ }
  }

  // ---------- battle state ----------
  var state = null;
  var stage = 'move';           // move | act | forecast
  var busy = false;             // animation / enemy turn in progress
  var forecastTarget = null;
  var forecastFromStage = 'move';
  var cursor = { x: 1, y: 4 };
  var hoverUnit = null;
  var dangerOn = false;
  var logLines = [];
  var view = { t: 0, cursor: cursor, moveTiles: {}, attackTiles: {}, healTiles: {}, danger: null,
               path: null, animPos: {}, floaters: [], particles: [], projectiles: [], shake: 0 };
  var canvas = $('board'), ctx = canvas.getContext('2d');

  function active() { return state ? EF.activeUnit(state) : null; }
  function isPlayerTurn() {
    var u = active();
    return !!(u && u.side === 'player' && !state.over && !busy);
  }
  function objectiveText(map) {
    if (map.objective === 'rout') return 'Rout all enemies (' + EF.living(state, 'enemy').length + ' left)';
    if (map.objective === 'boss') return 'Defeat Varg, the Valebreaker';
    if (map.objective === 'seize') return 'Seize the glowing fort';
    return 'Survive ' + map.surviveRounds + ' rounds (round ' + state.round + ')';
  }

  function startMap(mapIdx) {
    state = EF.newBattle(mapIdx, progress.difficulty, progress.roster, SEED + mapIdx * 131);
    stage = 'move'; busy = false; forecastTarget = null; dangerOn = false;
    logLines = [];
    var u = active();
    if (u) cursor = { x: u.x, y: u.y };
    view.cursor = cursor; view.floaters = []; view.particles = []; view.projectiles = []; view.animPos = {};
    hideAllOverlays();
    addLog('<span class="gold">' + state.map.name + '</span> — ' + state.map.brief);
    refreshAll();
    banner(state.map.place.toUpperCase(), state.map.brief, 2100);
    EF.sfx('banner');
    maybeEnemyTurn();
  }

  // ---------- highlights ----------
  function refreshHighlights() {
    view.moveTiles = {}; view.attackTiles = {}; view.healTiles = {}; view.rangeTiles = {}; view.path = null;
    view.danger = dangerOn ? EF.threatTiles(state, 'enemy') : null;
    var u = active();
    if (!u || u.side !== 'player' || state.over || busy) return;
    var healing = EF.CLASSES[u.cls].kind === 'heal';
    if (stage === 'move' || (stage === 'forecast' && forecastFromStage === 'move')) {
      var reach = EF.reachable(state, u);
      Object.keys(reach).forEach(function (k) { view.moveTiles[k] = true; });
      // Attack/heal range reachable after moving, drawn beyond the blue move tiles.
      Object.keys(reach).forEach(function (k) {
        var cell = reach[k];
        var maxR = EF.maxRangeFrom(state, u, cell.x, cell.y);
        for (var dx = -maxR; dx <= maxR; dx++) for (var dy = -maxR; dy <= maxR; dy++) {
          var d = Math.abs(dx) + Math.abs(dy);
          if (d < u.minR || d > maxR) continue;
          var tx = cell.x + dx, ty = cell.y + dy;
          if (!EF.inBoard(tx, ty) || view.moveTiles[EF.key(tx, ty)]) continue;
          var occ = EF.unitAt(state, tx, ty);
          if (healing) { if (occ && occ.side === u.side) view.healTiles[EF.key(tx, ty)] = true; else view.rangeTiles[EF.key(tx, ty)] = true; }
          else if (occ && occ.side !== u.side) view.attackTiles[EF.key(tx, ty)] = true;
          else view.rangeTiles[EF.key(tx, ty)] = true;
        }
      });
      var cellAtCursor = reach[EF.key(cursor.x, cursor.y)];
      if (cellAtCursor && cellAtCursor.path.length > 1) view.path = cellAtCursor.path;
    } else {
      // After moving: exact ring from the current tile.
      var maxR2 = EF.maxRangeFrom(state, u, u.x, u.y);
      for (var dx2 = -maxR2; dx2 <= maxR2; dx2++) for (var dy2 = -maxR2; dy2 <= maxR2; dy2++) {
        var d2 = Math.abs(dx2) + Math.abs(dy2);
        if (d2 < u.minR || d2 > maxR2) continue;
        var tx2 = u.x + dx2, ty2 = u.y + dy2;
        if (!EF.inBoard(tx2, ty2)) continue;
        if (healing) view.healTiles[EF.key(tx2, ty2)] = true;
        else view.attackTiles[EF.key(tx2, ty2)] = true;
      }
      view.moveTiles[EF.key(u.x, u.y)] = true;
    }
  }

  // ---------- HUD ----------
  function refreshAll() {
    if (!state) return;
    $('maptitle').textContent = state.map.name;
    $('objective').textContent = objectiveText(state.map);
    $('roundnum').textContent = state.round;
    $('btn-danger').classList.toggle('on', dangerOn);
    refreshOrderBar();
    refreshUnitCard(hoverUnit || active());
    refreshForecast();
    refreshTerrain(cursor.x, cursor.y);
    refreshPrompt();
    $('btn-wait').disabled = !isPlayerTurn();
    $('btn-undo').disabled = !(isPlayerTurn() && active() && active().movedFrom && stage !== 'move');
    refreshHighlights();
  }

  function refreshOrderBar() {
    var order = EF.turnOrder(state);
    var html = '';
    order.slice(0, 8).forEach(function (u, i) {
      var c = EF.CLASSES[u.cls];
      var frac = Math.max(0, Math.round(u.hp / u.maxHp * 100));
      if (i > 0) html += '<span class="arrow">›</span>';
      html += '<div class="chip ' + u.side + (i === 0 ? ' active' : '') + '">' +
        '<div class="dot" style="background:' + c.coat + '">' + u.name.charAt(0) + '</div>' +
        '<div><div class="nm">' + u.name.split(',')[0] + (u.boss ? ' ★' : '') + '</div>' +
        '<div class="sub">' + c.label + ' · SPD ' + u.spd + '</div>' +
        '<div class="hpbar"><i style="width:' + frac + '%;background:' + (frac > 50 ? '#5fd35f' : frac > 25 ? '#ffb35c' : '#ff5c48') + '"></i></div></div></div>';
    });
    if (order.length > 8) html += '<span class="arrow">› +' + (order.length - 8) + '</span>';
    $('order').innerHTML = html;
  }

  function refreshUnitCard(u) {
    if (!u) return;
    var c = EF.CLASSES[u.cls];
    $('unitcardlab').textContent = u === active() ? 'ACTIVE UNIT' : (u.side === 'player' ? 'HERO' : 'ENEMY');
    $('unitname').textContent = u.name;
    $('unitclass').textContent = c.label + ' · Lv ' + u.level + ' · ' + c.weapon + (u.boss ? ' · ★ BOSS' : '');
    $('unitdesc').textContent = c.desc;
    var range = u.minR === u.maxR ? String(u.minR) : u.minR + '–' + u.maxR;
    var terr = EF.terrainAt(state, u.x, u.y);
    $('unitstats').innerHTML =
      stat('HP', u.hp + '<small>/' + u.maxHp + '</small>') + stat('ATK', u.atk) + stat('DEF', u.def + (terr.def ? '<small>+' + terr.def + '</small>' : '')) +
      stat('SPD', u.spd) + stat('MOVE', u.mov) + stat('RANGE', range);
    var pctx = $('portrait').getContext('2d');
    pctx.clearRect(0, 0, 128, 128);
    EF.drawUnitFigure(pctx, u, 64, 78, { scale: 1.55, t: view.t });
    if (u.side === 'player') {
      $('xpwrap').style.display = 'flex';
      $('xplab').textContent = 'XP';
      $('xpbar').firstElementChild.style.width = u.xp + '%';
      $('xpnum').textContent = u.xp + ' / 100';
    } else {
      $('xpwrap').style.display = 'none';
    }
  }
  function stat(label, value) { return '<div class="stat">' + label + '<b>' + value + '</b></div>'; }

  function refreshTerrain(x, y) {
    if (!EF.inBoard(x, y)) return;
    var t = EF.terrainAt(state, x, y);
    var occ = EF.unitAt(state, x, y);
    $('terraininfo').innerHTML = '<b>' + t.name + '</b> — ' + t.blurb +
      (occ ? '<br>Occupied by <b>' + occ.name + '</b> (' + EF.CLASSES[occ.cls].label + ', HP ' + occ.hp + '/' + occ.maxHp + ').' : '');
  }

  function refreshForecast() {
    var panel = $('forecast');
    var u = active();
    if (stage !== 'forecast' || !forecastTarget || !u) { panel.classList.remove('show'); $('side').classList.remove('forecasting'); return; }
    panel.classList.add('show'); $('side').classList.add('forecasting');
    var healing = EF.CLASSES[u.cls].kind === 'heal';
    $('forecastlab').textContent = healing ? 'HEALING FORECAST' : 'COMBAT FORECAST';
    $('fc-left').innerHTML = u.name + '<small>' + EF.CLASSES[u.cls].label + ' · HP ' + u.hp + '/' + u.maxHp + '</small>';
    $('fc-right').innerHTML = forecastTarget.name + '<small>' + EF.CLASSES[forecastTarget.cls].label + ' · HP ' + forecastTarget.hp + '/' + forecastTarget.maxHp + '</small>';
    $('btn-confirm').innerHTML = (healing ? 'Heal!' : 'Strike!') + '<span class="key">Enter</span>';
    var rows = '';
    if (healing) {
      var amount = Math.min(forecastTarget.maxHp - forecastTarget.hp, EF.healAmount(u));
      rows += frow('Restores', '<span class="good">+' + amount + ' HP</span>');
      rows += frow('Result', forecastTarget.hp + ' → ' + (forecastTarget.hp + amount) + ' HP');
    } else {
      var f = EF.forecast(state, u, forecastTarget, u.x, u.y);
      rows += frow('Damage', f.dmg + (f.kills ? ' <span class="good">— lethal!</span>' : ''));
      rows += frow('Hit chance', f.hit + '%');
      rows += frow('Crit chance', f.crit + '% <small>(×1.6 dmg)</small>');
      rows += frow('Target HP after', Math.max(0, forecastTarget.hp - f.dmg) + ' / ' + forecastTarget.maxHp);
      if (f.splash.length) {
        rows += frow('Splash fire', f.splash.map(function (s) { return s.unit.name.split(',')[0] + ' −' + s.dmg; }).join(', '));
      }
      if (f.counter) {
        rows += frow('Counterattack', '<span class="bad">' + f.counter.dmg + ' dmg · ' + f.counter.hit + '% hit</span>');
      } else {
        rows += frow('Counterattack', '<span class="good">none — out of their range</span>');
      }
    }
    $('fc-rows').innerHTML = rows;
  }
  function frow(label, value) { return '<div class="frow"><span>' + label + '</span><b>' + value + '</b></div>'; }

  function refreshPrompt() {
    var u = active();
    var big, small;
    if (state.over) { big = state.over === 'victory' ? 'Victory!' : 'Defeat.'; small = 'The battle is decided.'; }
    else if (busy || (u && u.side === 'enemy')) { big = u ? u.name + ' is acting…' : '…'; small = 'Enemy turn — watch the turn order bar.'; }
    else if (stage === 'forecast') { big = 'Confirm the ' + (EF.CLASSES[u.cls].kind === 'heal' ? 'heal' : 'attack') + '?'; small = 'Enter to strike · Esc to reconsider.'; }
    else if (stage === 'act') {
      var targets = EF.targetsFrom(state, u, u.x, u.y);
      big = u.name + ' — choose a target' + (targets.length ? '' : ' (none in range)');
      small = 'Red tiles are attack range · Space to wait · U to undo the move.';
    } else {
      big = u.name + ' to move — ' + EF.CLASSES[u.cls].label + ', MOV ' + u.mov + ', range ' + (u.minR === u.maxR ? u.minR : u.minR + '–' + u.maxR);
      small = 'Blue = movement · red = attack range after moving · click a foe in range to strike now.';
    }
    $('prompt').innerHTML = big + '<small>' + small + '</small>';
  }

  function addLog(html) {
    logLines.unshift('<div>' + html + '</div>');
    logLines = logLines.slice(0, 30);
    $('log').innerHTML = logLines.join('');
  }
  var bannerTimer = null;
  function banner(big, small, ms) {
    $('bannerbig').textContent = big;
    $('bannersmall').textContent = small || '';
    $('banner').classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { $('banner').classList.remove('show'); }, ms || 1500);
  }

  // ---------- effects ----------
  function floater(x, y, text, color, big) {
    var c = EF.tileCenter(x, y);
    view.floaters.push({ x: c.px, y: c.py - 44, text: text, color: color, big: !!big, age: 0, life: 1.25 });
  }
  function burst(x, y, color, n, speed) {
    var c = EF.tileCenter(x, y);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = (0.3 + Math.random() * 0.7) * (speed || 90);
      view.particles.push({ x: c.px, y: c.py - 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 55,
        size: 2 + Math.random() * 3.5, color: color, age: 0, life: 0.55 + Math.random() * 0.5 });
    }
  }
  function wait(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }
  function tween(ms, fn) {
    return new Promise(function (res) {
      var t0 = performance.now();
      function step(now) {
        var k = Math.min(1, (now - t0) / ms);
        fn(k);
        if (k < 1) requestAnimationFrame(step); else res();
      }
      requestAnimationFrame(step);
    });
  }

  async function animateMove(unit, path) {
    if (!path || path.length < 2) return;
    EF.sfx('move');
    for (var i = 1; i < path.length; i++) {
      var from = EF.tileCenter(path[i - 1].x, path[i - 1].y);
      var to = EF.tileCenter(path[i].x, path[i].y);
      var facing = path[i].x > path[i - 1].x ? 1 : path[i].x < path[i - 1].x ? -1 : undefined;
      EF.sfx('step');
      await tween(115, function (k) {
        view.animPos[unit.id] = { px: from.px + (to.px - from.px) * k,
          py: from.py + 4 + (to.py - from.py) * k - Math.sin(k * Math.PI) * 7, facing: facing };
      });
    }
    delete view.animPos[unit.id];
  }

  // Play resolved events as animation. HP/alive were snapshot-restored by the caller,
  // so each event applies its change exactly when it is shown.
  async function playEvents(events, actor) {
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      if (e.type === 'hit' || e.type === 'miss') {
        var kind = EF.CLASSES[e.from.cls].kind;
        var a = EF.tileCenter(e.from.x, e.from.y), b = EF.tileCenter(e.to.x, e.to.y);
        if ((kind === 'bow' || kind === 'spell') && !e.splash) {
          EF.sfx(kind === 'bow' ? 'bow' : 'spell');
          var proj = { x1: a.px, y1: a.py - 14, x2: b.px, y2: b.py - 10, k: 0, kind: kind, arc: kind === 'bow' ? 46 : 18 };
          view.projectiles.push(proj);
          await tween(300, function (k) { proj.k = k; });
          view.projectiles = view.projectiles.filter(function (p) { return p !== proj; });
        } else if (!e.splash) {
          EF.sfx('sword');
          var dir = e.to.x >= e.from.x ? 1 : -1;
          await tween(210, function (k) {
            view.animPos[e.from.id] = { lunge: Math.sin(k * Math.PI), facing: dir };
          });
          delete view.animPos[e.from.id];
        }
        if (e.type === 'miss') {
          EF.sfx('miss');
          floater(e.to.x, e.to.y, 'MISS', '#cfe0d2');
          addLog(e.from.name + ' attacks ' + e.to.name + ' — <b>miss!</b>');
        } else {
          e.to.hp = Math.max(0, e.to.hp - e.dmg);
          EF.sfx(e.crit ? 'crit' : 'hit');
          view.shake = e.crit ? 9 : 5;
          view.animPos[e.to.id] = { flash: true };
          burst(e.to.x, e.to.y, kind === 'spell' ? '#ff9a4d' : '#ffd24e', e.crit ? 26 : 15);
          floater(e.to.x, e.to.y, (e.crit ? 'CRIT ' : '') + '−' + e.dmg, e.crit ? '#ffd24e' : '#ff9a85', e.crit);
          addLog(e.from.name + (e.splash ? ' splash-burns ' : e.counter ? ' counterattacks ' : ' hits ') + e.to.name +
            ' for <span class="' + (e.to.side === 'player' ? 'bad' : 'good') + '">' + e.dmg + '</span>' + (e.crit ? ' <span class="gold">CRIT!</span>' : ''));
          await wait(330);
          delete view.animPos[e.to.id];
          view.shake = 0;
        }
        refreshAll();
      } else if (e.type === 'heal') {
        EF.sfx('heal');
        e.to.hp = Math.min(e.to.maxHp, e.to.hp + e.amount);
        burst(e.to.x, e.to.y, '#7fe8a8', 20, 55);
        floater(e.to.x, e.to.y, '+' + e.amount, '#7fe8a8', true);
        addLog(e.from.name + ' heals ' + e.to.name + ' for <span class="good">+' + e.amount + ' HP</span>.');
        await wait(420); refreshAll();
      } else if (e.type === 'death') {
        EF.sfx('death');
        burst(e.unit.x, e.unit.y, e.unit.side === 'player' ? '#40e0d0' : '#ff8a70', 30, 110);
        floater(e.unit.x, e.unit.y, 'FALLEN', e.unit.side === 'player' ? '#ff5c48' : '#ffd24e', true);
        addLog('<span class="' + (e.unit.side === 'player' ? 'bad' : 'good') + '">' + e.unit.name + ' has fallen!</span>');
        var deadId = e.unit.id;
        await tween(450, function (k) { view.animPos[deadId] = { alpha: 1 - k }; });
        e.unit.alive = false;
        delete view.animPos[deadId];
        refreshAll();
      } else if (e.type === 'terrainHeal') {
        e.unit.hp = Math.min(e.unit.maxHp, e.unit.hp + e.amount);
        floater(e.unit.x, e.unit.y, '+' + e.amount, '#7fe8a8');
        addLog(e.unit.name + ' rests on the ' + e.terrain + ' (<span class="good">+' + e.amount + ' HP</span>).');
        refreshAll();
      } else if (e.type === 'levelUp') {
        EF.sfx('levelup');
        burst(e.unit.x, e.unit.y, '#ffd24e', 34, 80);
        floater(e.unit.x, e.unit.y, 'LEVEL UP!', '#ffd24e', true);
        addLog('<span class="gold">' + e.unit.name + ' reached level ' + e.unit.level + '!</span>');
        await wait(520); refreshAll();
      } else if (e.type === 'round') {
        EF.sfx('banner');
        banner('ROUND ' + e.round, objectiveText(state.map), 1300);
        addLog('<span class="gold">— Round ' + e.round + ' —</span>');
        await wait(650);
      } else if (e.type === 'over') {
        await wait(350);
      }
    }
  }

  function snapshotUnits() {
    var snap = {};
    state.units.forEach(function (u) { snap[u.id] = { hp: u.hp, alive: u.alive }; });
    return snap;
  }
  function restoreUnits(snap) {
    state.units.forEach(function (u) { u.hp = snap[u.id].hp; u.alive = snap[u.id].alive; });
  }

  // Resolve + animate an action, then hand over to whoever is next.
  async function performAction(actor, target) {
    busy = true; stage = 'move'; forecastTarget = null;
    refreshAll();
    var snap = snapshotUnits();
    var events = target ? EF.resolveAction(state, actor, target) : EF.endTurn(state, actor);
    restoreUnits(snap);
    await playEvents(events, actor);
    busy = false;
    afterTurn();
  }

  function afterTurn() {
    var u = active();
    if (u) cursor = { x: u.x, y: u.y };
    view.cursor = cursor;
    stage = 'move'; forecastTarget = null;
    refreshAll();
    if (state.over) { showResult(); return; }
    maybeEnemyTurn();
  }

  async function maybeEnemyTurn() {
    var u = active();
    if (!u || u.side !== 'enemy' || state.over || busy) return;
    busy = true;
    refreshAll();
    await wait(SHOT ? 10 : 480);
    var plan = EF.planEnemyTurn(state, u);
    var dest = plan.path[plan.path.length - 1];
    if (dest.x !== u.x || dest.y !== u.y) {
      await animateMove(u, plan.path);
      u.x = dest.x; u.y = dest.y;
    }
    refreshAll();
    if (plan.target && plan.target.alive) {
      var healing = EF.CLASSES[u.cls].kind === 'heal';
      if (!healing) {
        var f = EF.forecast(state, u, plan.target, u.x, u.y);
        addLog(u.name + ' targets ' + plan.target.name + ' (' + f.dmg + ' dmg, ' + f.hit + '% hit).');
      }
      await wait(260);
      busy = false;
      await performAction(u, plan.target);
    } else {
      busy = false;
      await performAction(u, null);
    }
  }

  // ---------- player input ----------
  async function clickTile(x, y) {
    if (!isPlayerTurn()) return;
    EF.audioUnlock();
    cursor = { x: x, y: y }; view.cursor = cursor;
    var u = active();
    var clicked = EF.unitAt(state, x, y);
    var healing = EF.CLASSES[u.cls].kind === 'heal';

    if (stage === 'forecast') {
      if (clicked && forecastTarget && clicked.id === forecastTarget.id) { confirmForecast(); return; }
      stage = forecastFromStage; forecastTarget = null; refreshAll(); return;
    }
    // Clicking a valid target from the current tile opens the forecast.
    if (clicked && clicked.id !== u.id) {
      var targets = EF.targetsFrom(state, u, u.x, u.y);
      if (targets.some(function (t) { return t.id === clicked.id; })) {
        forecastTarget = clicked; forecastFromStage = stage; stage = 'forecast';
        EF.sfx('select'); refreshAll(); return;
      }
      hoverUnit = clicked; EF.sfx('cursor'); refreshAll(); return;
    }
    if (stage === 'move') {
      var reach = EF.reachable(state, u);
      var cell = reach[EF.key(x, y)];
      if (cell && (x !== u.x || y !== u.y)) {
        busy = true; refreshAll();
        u.movedFrom = { x: u.x, y: u.y };
        await animateMove(u, cell.path);
        u.x = x; u.y = y;
        busy = false; stage = 'act';
        var terr = EF.terrainAt(state, x, y);
        addLog(u.name + ' moves to ' + terr.name + (terr.def ? ' (+' + terr.def + ' DEF)' : '') + '.');
        refreshAll();
        return;
      }
      if (x === u.x && y === u.y) { stage = 'act'; EF.sfx('select'); refreshAll(); return; }
      EF.sfx('denied');
    }
  }

  function confirmForecast() {
    if (stage !== 'forecast' || !forecastTarget || busy) return;
    var u = active(), target = forecastTarget;
    forecastTarget = null;
    performAction(u, target);
  }
  function waitTurn() {
    if (!isPlayerTurn() || stage === 'forecast') return;
    var u = active();
    addLog(u.name + ' waits.');
    performAction(u, null);
  }
  function undoMove() {
    var u = active();
    if (!isPlayerTurn() || !u.movedFrom || stage === 'move') return;
    u.x = u.movedFrom.x; u.y = u.movedFrom.y; u.movedFrom = null;
    cursor = { x: u.x, y: u.y }; view.cursor = cursor;
    stage = 'move'; forecastTarget = null;
    EF.sfx('cursor'); refreshAll();
  }

  function tileFromEvent(ev) {
    var rect = canvas.getBoundingClientRect();
    var px = (ev.clientX - rect.left) * (canvas.width / rect.width);
    var py = (ev.clientY - rect.top) * (canvas.height / rect.height);
    var x = Math.floor((px - EF.BOARD_OX) / EF.TILE);
    var y = Math.floor((py - EF.BOARD_OY) / EF.TILE);
    return EF.inBoard(x, y) ? { x: x, y: y } : null;
  }
  canvas.addEventListener('mousemove', function (ev) {
    var t = tileFromEvent(ev);
    if (!t) return;
    if (t.x !== cursor.x || t.y !== cursor.y) {
      cursor = t; view.cursor = cursor;
      hoverUnit = EF.unitAt(state, t.x, t.y);
      refreshAll();
    }
  });
  canvas.addEventListener('click', function (ev) {
    var t = tileFromEvent(ev);
    if (t) clickTile(t.x, t.y);
  });
  canvas.addEventListener('contextmenu', function (ev) {
    ev.preventDefault();
    if (stage === 'forecast') { stage = forecastFromStage; forecastTarget = null; refreshAll(); }
    else undoMove();
  });

  document.addEventListener('keydown', function (ev) {
    var k = ev.key.toLowerCase();
    if (k === 'h') { toggleOverlay('help'); return; }
    if (k === 'm') { toggleSound(); return; }
    if (anyOverlayOpen()) {
      if (k === 'escape' || k === 'enter') hideAllOverlays();
      return;
    }
    EF.audioUnlock();
    var moved = true;
    if (k === 'arrowleft' || k === 'a') cursor.x = Math.max(0, cursor.x - 1);
    else if (k === 'arrowright' || k === 'd') cursor.x = Math.min(EF.BOARD_W - 1, cursor.x + 1);
    else if (k === 'arrowup' || k === 'w') cursor.y = Math.max(0, cursor.y - 1);
    else if (k === 'arrowdown' || k === 's') cursor.y = Math.min(EF.BOARD_H - 1, cursor.y + 1);
    else moved = false;
    if (moved) {
      ev.preventDefault();
      view.cursor = cursor;
      hoverUnit = EF.unitAt(state, cursor.x, cursor.y);
      EF.sfx('cursor');
      refreshAll();
      return;
    }
    if (k === 'enter') {
      ev.preventDefault();
      if (stage === 'forecast') confirmForecast();
      else clickTile(cursor.x, cursor.y);
    } else if (k === ' ') { ev.preventDefault(); waitTurn(); }
    else if (k === 'escape') {
      if (stage === 'forecast') { stage = forecastFromStage; forecastTarget = null; refreshAll(); }
      else undoMove();
    } else if (k === 'u') undoMove();
    else if (k === 'g') toggleDanger();
  });
  function toggleDanger() {
    dangerOn = !dangerOn;
    EF.sfx('select');
    addLog(dangerOn ? 'Danger zone shown — purple tiles are threatened by the enemy.' : 'Danger zone hidden.');
    refreshAll();
  }
  function toggleSound() {
    EF.audioUnlock();
    var muted = EF.audioToggle();
    $('btn-sound').innerHTML = (muted ? 'Muted' : 'Sound') + '<span class="key">M</span>';
  }

  $('btn-wait').addEventListener('click', waitTurn);
  $('btn-undo').addEventListener('click', undoMove);
  $('btn-confirm').addEventListener('click', confirmForecast);
  $('btn-cancel').addEventListener('click', function () {
    stage = forecastFromStage; forecastTarget = null; refreshAll();
  });
  $('btn-restart').addEventListener('click', function () { if (!busy) startMap(state.mapIdx); });
  $('btn-danger').addEventListener('click', toggleDanger);
  $('btn-sound').addEventListener('click', toggleSound);
  $('btn-help').addEventListener('click', function () { showOverlay('help'); });
  $('btn-title-help').addEventListener('click', function () { showOverlay('help'); });
  $('btn-help-close').addEventListener('click', hideAllOverlays);
  $('btn-campaign').addEventListener('click', function () { buildCampaign(); showOverlay('campaign'); });
  $('btn-title-campaign').addEventListener('click', function () { buildCampaign(); showOverlay('campaign'); });
  $('btn-campaign-close').addEventListener('click', hideAllOverlays);
  $('btn-start').addEventListener('click', function () {
    EF.audioUnlock();
    var next = Math.min(progress.unlocked, EF.MAPS.length) - 1;
    startMap(next);
  });
  $('btn-next').addEventListener('click', function () {
    startMap(Math.min(state.mapIdx + 1, EF.MAPS.length - 1));
  });
  $('btn-replay').addEventListener('click', function () { startMap(state.mapIdx); });
  $('btn-result-campaign').addEventListener('click', function () { buildCampaign(); showOverlay('campaign'); });

  // ---------- overlays ----------
  function showOverlay(id) { hideAllOverlays(); $(id).classList.add('show'); }
  function hideAllOverlays() {
    ['title', 'campaign', 'help', 'result'].forEach(function (id) { $(id).classList.remove('show'); });
  }
  function toggleOverlay(id) {
    if ($(id).classList.contains('show')) hideAllOverlays(); else showOverlay(id);
  }
  function anyOverlayOpen() {
    return ['title', 'campaign', 'help', 'result'].some(function (id) { return $(id).classList.contains('show'); });
  }

  function buildTitle() {
    var row = $('diffrow');
    row.innerHTML = '';
    Object.keys(EF.DIFFICULTIES).forEach(function (key) {
      var d = EF.DIFFICULTIES[key];
      var btn = document.createElement('button');
      btn.className = 'diff' + (progress.difficulty === key ? ' sel' : '');
      btn.innerHTML = '<b>' + d.label + '</b><small>' + d.blurb + '</small>';
      btn.addEventListener('click', function () {
        progress.difficulty = key; saveProgress(); buildTitle(); EF.sfx('select');
      });
      row.appendChild(btn);
    });
    $('titleroster').innerHTML = rosterHtml();
  }
  function rosterHtml() {
    return EF.HEROES.map(function (h) {
      var saved = progress.roster[h.id] || { level: 1, xp: 0 };
      return '<div class="hero">' + h.name + ' · Lv ' + saved.level +
        '<small>' + EF.CLASSES[h.cls].label + ' — ' + EF.CLASSES[h.cls].weapon + '</small></div>';
    }).join('');
  }
  function starsHtml(n) {
    var s = '';
    for (var i = 1; i <= 3; i++) s += i <= n ? '★' : '<span class="off">★</span>';
    return s;
  }
  function buildCampaign() {
    var list = $('maplist');
    list.innerHTML = '';
    EF.MAPS.forEach(function (map, i) {
      var btn = document.createElement('button');
      btn.className = 'mapcard';
      btn.disabled = i >= progress.unlocked;
      var obj = { rout: 'Rout the enemy', boss: 'Slay the boss', seize: 'Seize the fort', survive: 'Survive ' + map.surviveRounds + ' rounds' }[map.objective];
      btn.innerHTML = '<div class="num">' + ['I', 'II', 'III', 'IV', 'V'][i] + '</div>' +
        '<div class="info"><b>' + map.name + '</b><small>' + obj + ' · par ' + map.par + ' rounds · ' +
        map.enemies.length + ' enemies — ' + map.brief + '</small></div>' +
        '<div class="stars">' + starsHtml(progress.stars[i] || 0) + '</div>';
      btn.addEventListener('click', function () { EF.audioUnlock(); startMap(i); });
      list.appendChild(btn);
    });
    $('campaignroster').innerHTML = rosterHtml();
  }

  function showResult() {
    var victory = state.over === 'victory';
    // Persist hero levels either way — the campaign remembers.
    state.units.forEach(function (u) {
      if (u.side === 'player') progress.roster[u.id] = { level: u.level, xp: u.xp };
    });
    var stars = EF.starRating(state);
    if (victory) {
      progress.stars[state.mapIdx] = Math.max(progress.stars[state.mapIdx] || 0, stars);
      progress.unlocked = Math.max(progress.unlocked, Math.min(EF.MAPS.length, state.mapIdx + 2));
    }
    saveProgress();
    EF.sfx(victory ? 'victory' : 'defeat');
    $('resulttitle').textContent = victory ? '⚔ VICTORY' : 'THE BANNER FALLS';
    $('resultsub').textContent = state.map.name.toUpperCase() + ' · ' + progress.difficulty.toUpperCase();
    $('resultstars').innerHTML = starsHtml(stars);
    $('resultstats').innerHTML =
      stat('ROUNDS', state.round + '<small> / par ' + state.map.par + '</small>') +
      stat('ENEMIES FELLED', state.stats.kills) +
      stat('HEROES LOST', state.stats.losses) +
      stat('DAMAGE DEALT', state.stats.damageDealt) +
      stat('HEALING', state.stats.healingDone);
    $('resulttext').textContent = victory
      ? (state.mapIdx === EF.MAPS.length - 1
          ? 'Varg is broken and the ember banner flies over the vale again. The campaign is yours, commander — replay any map on Hard to chase three stars.'
          : 'The field is yours. Heroes keep their levels — onward, commander.')
      : 'Your heroes are carried from the field, levels intact. Study the turn order, use the terrain, and try again.';
    $('btn-next').style.display = victory && state.mapIdx < EF.MAPS.length - 1 ? '' : 'none';
    setTimeout(function () { showOverlay('result'); }, SHOT ? 10 : 900);
  }

  // ---------- render loop ----------
  var lastNow = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    view.t += SHOT ? dt * 0.25 : dt;
    view.floaters.forEach(function (f) { f.age += dt; f.y -= dt * 34; });
    view.floaters = view.floaters.filter(function (f) { return f.age < f.life; });
    view.particles.forEach(function (p) {
      p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 190 * dt;
    });
    view.particles = view.particles.filter(function (p) { return p.age < p.life; });
    if (state) EF.drawScene(ctx, state, view);
    requestAnimationFrame(frame);
  }

  function fitStage() {
    var scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
    $('stage').style.transform = 'scale(' + Math.min(1, scale) + ')';
  }
  window.addEventListener('resize', fitStage);

  // ---------- deterministic screenshot scenes ----------
  function place(id, x, y, hp) {
    var u = EF.unitById(state, id);
    if (u) { u.x = x; u.y = y; if (hp !== undefined) u.hp = hp; }
    return u;
  }
  function setOrder(activeId, restIds) {
    state.activeId = activeId;
    state.queue = restIds.filter(function (id) { return id !== activeId; });
    var u = active();
    cursor = { x: u.x, y: u.y }; view.cursor = cursor;
    stage = 'move'; busy = false;
  }
  function setupShot(name) {
    progress.difficulty = 'normal';
    if (name === 'battle') {
      progress.roster = { serah: { level: 2, xp: 40 }, bram: { level: 2, xp: 15 }, wren: { level: 3, xp: 62 }, ilse: { level: 2, xp: 30 }, noa: { level: 2, xp: 48 } };
      startMap(0);
      state.round = 3;
      place('serah', 5, 4, 27); place('bram', 6, 5, 22); place('wren', 7, 1, 23);
      place('ilse', 4, 6, 18); place('noa', 4, 4, 24);
      place('foe0', 8, 3, 19); place('foe1', 10, 5, 27); place('foe2', 10, 2, 22);
      place('foe3', 6, 6, 14); place('foe4', 10, 6, 20);
      setOrder('wren', ['wren', 'foe4', 'bram', 'noa', 'foe0', 'ilse', 'serah', 'foe2', 'foe1', 'foe3']);
      forecastTarget = EF.unitById(state, 'foe0'); forecastFromStage = 'move'; stage = 'forecast';
      cursor = { x: 8, y: 3 }; view.cursor = cursor;
      addLog('Wren takes the highland — <span class="gold">+1 range</span> from up here.');
      addLog('Bram hits Raider for <span class="good">8</span>.');
      addLog('<span class="gold">— Round 3 —</span>');
    } else if (name === 'mage') {
      progress.roster = { serah: { level: 4, xp: 20 }, bram: { level: 3, xp: 55 }, wren: { level: 4, xp: 10 }, ilse: { level: 5, xp: 71 }, noa: { level: 3, xp: 33 }, fen: { level: 4, xp: 44 } };
      startMap(2);
      state.round = 4;
      place('serah', 5, 4, 31); place('bram', 6, 3, 25); place('wren', 4, 4, 20);
      place('ilse', 6, 4, 24); place('noa', 5, 5, 27); place('fen', 7, 5, 18);
      place('foe0', 8, 4, 16); place('foe1', 8, 6, 20); place('foe2', 9, 4, 23);
      place('foe3', 8, 3, 21); place('foe4', 9, 3, 12); place('foe5', 11, 4, 22); place('foe6', 9, 5, 38);
      setOrder('ilse', ['ilse', 'fen', 'wren', 'foe0', 'noa', 'bram', 'foe3', 'serah', 'foe2', 'foe4', 'foe6']);
      active().movedFrom = { x: 5, y: 4 };
      stage = 'forecast'; forecastFromStage = 'act';
      forecastTarget = EF.unitById(state, 'foe0');
      cursor = { x: 8, y: 4 }; view.cursor = cursor;
      addLog('Ilse channels the Ember Sigil — splash fire will catch the neighbours.');
      addLog('Fen crits Raider for <span class="good">14</span> <span class="gold">CRIT!</span>');
    } else if (name === 'campaign') {
      progress.unlocked = 4;
      progress.stars = { 0: 3, 1: 2, 2: 3 };
      progress.roster = { serah: { level: 4, xp: 20 }, bram: { level: 3, xp: 55 }, wren: { level: 4, xp: 10 }, ilse: { level: 4, xp: 71 }, noa: { level: 3, xp: 33 }, fen: { level: 3, xp: 44 } };
      startMap(1);
      buildCampaign();
      showOverlay('campaign');
    } else if (name === 'boss') {
      progress.roster = { serah: { level: 6, xp: 30 }, bram: { level: 5, xp: 60 }, wren: { level: 6, xp: 12 }, ilse: { level: 6, xp: 45 }, noa: { level: 5, xp: 80 }, fen: { level: 6, xp: 25 } };
      startMap(4);
      state.round = 5;
      place('serah', 6, 4, 38); place('bram', 6, 3, 29); place('wren', 5, 2, 26);
      place('ilse', 5, 5, 22); place('noa', 4, 4, 30); place('fen', 7, 4, 31);
      place('foe0', 10, 4, 44); place('foe1', 9, 3, 42); place('foe2', 9, 5, 35);
      place('foe3', 10, 2, 20); place('foe4', 11, 4, 23); place('foe5', 10, 6, 22); place('foe6', 8, 4, 19);
      setOrder('fen', ['fen', 'wren', 'foe3', 'bram', 'noa', 'foe0', 'ilse', 'serah', 'foe6', 'foe1', 'foe2', 'foe4', 'foe5']);
      dangerOn = true;
      cursor = { x: 8, y: 4 }; view.cursor = cursor;
      addLog('<span class="bad">Varg, the Valebreaker</span> holds the cinder throne.');
      addLog('Danger zone shown — purple tiles are threatened.');
      addLog('<span class="gold">— Round 5 —</span>');
    }
    $('banner').classList.remove('show');
    clearTimeout(bannerTimer);
    refreshAll();
    window.__EF_READY = true;
  }

  // ---------- boot ----------
  buildTitle();
  fitStage();
  if (SHOT) {
    setupShot(SHOT);
  } else {
    startMap(0);
    showOverlay('title');
  }
  requestAnimationFrame(frame);

  // Small handle for automated play-testing (same code paths as mouse/keyboard).
  window.EFGame = {
    get state() { return state; },
    get stage() { return stage; },
    get busy() { return busy; },
    clickTile: clickTile,
    confirmForecast: confirmForecast,
    waitTurn: waitTurn,
    undoMove: undoMove,
    startMap: startMap,
    active: active
  };
})();
