// Emberfall — canvas art: painterly terrain tiles, hand-drawn unit figures per class,
// movement/attack highlights, path preview, particles, projectiles and damage numbers.
// No images: every pixel is drawn from code, so the game ships as a few text files.
(function () {
  'use strict';
  var EF = window.EF;
  var TILE = 70, OX = 20, OY = 5;
  EF.TILE = TILE; EF.BOARD_OX = OX; EF.BOARD_OY = OY;
  EF.tileCenter = function (x, y) { return { px: OX + x * TILE + TILE / 2, py: OY + y * TILE + TILE / 2 }; };

  function hash(x, y, salt) {
    var n = Math.sin(x * 127.1 + y * 311.7 + (salt || 0) * 74.7) * 43758.5453;
    return n - Math.floor(n);
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  EF.roundRect = rr;

  var GROUND = {
    '.': ['#8fae5c', '#7d9c4e'], 'R': ['#c2a878', '#b09668'], 'F': ['#5d8a4a', '#4c7740'],
    'H': ['#b3a06b', '#9c8a56'], 'T': ['#a8a29a', '#8f8a82'], 'V': ['#a9b06a', '#96a05a'],
    'B': ['#9a7d5a', '#86694a'], 'W': ['#3d7ea6', '#2f6a8f'], 'M': ['#7d7a80', '#65626b'],
    'S': ['#e3d9c2', '#d3c6a8']
  };

  function drawTile(ctx, state, x, y, t) {
    var ch = state.map.grid[y][x];
    var px = OX + x * TILE, py = OY + y * TILE;
    var cols = GROUND[ch] || GROUND['.'];
    var g = ctx.createLinearGradient(px, py, px + TILE, py + TILE);
    g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]);
    ctx.fillStyle = g;
    ctx.fillRect(px, py, TILE, TILE);
    // Deterministic speckle so ground never looks flat.
    for (var i = 0; i < 7; i++) {
      var sx = px + 6 + hash(x, y, i) * (TILE - 12);
      var sy = py + 6 + hash(y, x, i + 20) * (TILE - 12);
      ctx.fillStyle = hash(x, y, i + 40) > 0.5 ? 'rgba(255,255,240,0.10)' : 'rgba(30,40,20,0.10)';
      ctx.beginPath(); ctx.ellipse(sx, sy, 3 + hash(x, y, i + 60) * 5, 2 + hash(x, y, i + 80) * 3, 0, 0, 7); ctx.fill();
    }
    var cx = px + TILE / 2, cy = py + TILE / 2;
    if (ch === 'F') drawForest(ctx, px, py, x, y);
    else if (ch === 'H') drawHighland(ctx, px, py);
    else if (ch === 'W') drawWater(ctx, px, py, x, y, t);
    else if (ch === 'M') drawPeak(ctx, px, py, x, y);
    else if (ch === 'T') drawFort(ctx, px, py, state, x, y, t);
    else if (ch === 'V') drawVillage(ctx, px, py);
    else if (ch === 'B') drawBridge(ctx, px, py, state, x, y);
    else if (ch === 'R') drawRoad(ctx, px, py, state, x, y);
    else if (ch === 'S') drawSalt(ctx, px, py, x, y);
    else if (hash(x, y, 99) > 0.72) { // lone grass tuft / ember flower on plains
      ctx.strokeStyle = 'rgba(60,90,40,0.7)'; ctx.lineWidth = 2;
      for (var b = -1; b <= 1; b++) {
        ctx.beginPath(); ctx.moveTo(cx + b * 5, cy + 12);
        ctx.quadraticCurveTo(cx + b * 7, cy + 2, cx + b * 9, cy - 4); ctx.stroke();
      }
      ctx.fillStyle = '#ffb35c';
      ctx.beginPath(); ctx.arc(cx, cy - 6, 3, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(20,26,18,0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  }

  function drawForest(ctx, px, py, x, y) {
    var spots = [[20, 44, 1], [48, 40, 1.15], [34, 24, 0.85]];
    spots.forEach(function (s, i) {
      var tx = px + s[0] + (hash(x, y, i) - 0.5) * 6, ty = py + s[1], sc = s[2];
      ctx.fillStyle = 'rgba(20,40,20,0.35)';
      ctx.beginPath(); ctx.ellipse(tx, ty + 4, 14 * sc, 5 * sc, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#5a4030';
      ctx.fillRect(tx - 2.5 * sc, ty - 8 * sc, 5 * sc, 10 * sc);
      var greens = ['#2e5d33', '#38703d', '#45854a'];
      for (var layer = 0; layer < 3; layer++) {
        var w = (30 - layer * 7) * sc, top = ty - (16 + layer * 13) * sc;
        ctx.fillStyle = greens[layer];
        ctx.beginPath();
        ctx.moveTo(tx - w / 2, top + 16 * sc);
        ctx.lineTo(tx, top);
        ctx.lineTo(tx + w / 2, top + 16 * sc);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,179,92,0.85)';
      ctx.beginPath(); ctx.arc(tx + 6 * sc, ty - 20 * sc, 2.2, 0, 7); ctx.fill();
    });
  }
  function drawHighland(ctx, px, py) {
    ctx.strokeStyle = 'rgba(90,74,44,0.55)'; ctx.lineWidth = 2.5;
    [52, 38, 24].forEach(function (w, i) {
      ctx.beginPath();
      ctx.ellipse(px + 35, py + 44 - i * 3, w / 2, w / 4.4, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    });
    ctx.fillStyle = 'rgba(255,244,200,0.5)';
    ctx.beginPath(); ctx.ellipse(px + 35, py + 30, 13, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#8a7a52';
    [[18, 54], [52, 56], [58, 26]].forEach(function (r) {
      ctx.beginPath(); ctx.ellipse(px + r[0], py + r[1], 6, 4, 0.4, 0, 7); ctx.fill();
    });
  }
  function drawWater(ctx, px, py, x, y, t) {
    ctx.strokeStyle = 'rgba(220,245,255,0.55)'; ctx.lineWidth = 2;
    for (var i = 0; i < 3; i++) {
      var wy = py + 16 + i * 19;
      var off = Math.sin(t * 1.6 + x * 1.3 + y + i * 2.1) * 5;
      ctx.beginPath();
      ctx.moveTo(px + 8 + off, wy);
      ctx.quadraticCurveTo(px + 24 + off, wy - 5, px + 40 + off, wy);
      ctx.quadraticCurveTo(px + 52 + off, wy + 4, px + 62 + off, wy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath(); ctx.ellipse(px + 20 + hash(x, y, 3) * 28, py + 12 + hash(x, y, 4) * 44, 8, 2.5, 0, 0, 7); ctx.fill();
  }
  function drawPeak(ctx, px, py, x, y) {
    var j = (hash(x, y, 7) - 0.5) * 8;
    ctx.fillStyle = 'rgba(30,30,36,0.35)';
    ctx.beginPath(); ctx.ellipse(px + 35, py + 60, 30, 7, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#5b5862';
    ctx.beginPath(); ctx.moveTo(px + 4, py + 62); ctx.lineTo(px + 35 + j, py + 8); ctx.lineTo(px + 66, py + 62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#76727e';
    ctx.beginPath(); ctx.moveTo(px + 35 + j, py + 8); ctx.lineTo(px + 66, py + 62); ctx.lineTo(px + 40, py + 62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2f0ea';
    ctx.beginPath();
    ctx.moveTo(px + 26 + j, py + 22); ctx.lineTo(px + 35 + j, py + 8); ctx.lineTo(px + 44 + j, py + 22);
    ctx.lineTo(px + 38 + j, py + 18); ctx.lineTo(px + 35 + j, py + 24); ctx.lineTo(px + 31 + j, py + 18);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,122,89,0.75)';
    ctx.beginPath(); ctx.arc(px + 35 + j, py + 34, 2.6, 0, 7); ctx.fill();
  }
  function drawFort(ctx, px, py, state, x, y, t) {
    ctx.fillStyle = '#8d8880';
    rr(ctx, px + 8, py + 14, 54, 46, 4); ctx.fill();
    ctx.fillStyle = '#a39d94';
    rr(ctx, px + 8, py + 14, 54, 12, 4); ctx.fill();
    ctx.fillStyle = '#7c776f';
    for (var i = 0; i < 4; i++) ctx.fillRect(px + 11 + i * 14, py + 6, 9, 12);
    ctx.fillStyle = '#4a4238';
    rr(ctx, px + 28, py + 38, 14, 22, 6); ctx.fill();
    ctx.fillStyle = '#ffd24e';
    ctx.fillRect(px + 16, py + 32, 6, 8); ctx.fillRect(px + 48, py + 32, 6, 8);
    // Banner pole with a waving ember flag.
    ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px + 35, py + 16); ctx.lineTo(px + 35, py - 2); ctx.stroke();
    var wave = Math.sin(t * 4 + x) * 3;
    ctx.fillStyle = '#c94f30';
    ctx.beginPath();
    ctx.moveTo(px + 35, py - 2); ctx.lineTo(px + 52, py + 2 + wave); ctx.lineTo(px + 35, py + 9);
    ctx.closePath(); ctx.fill();
    var seize = state.map.seizeAt && state.map.seizeAt[0] === x && state.map.seizeAt[1] === y;
    if (seize) {
      ctx.strokeStyle = 'rgba(255,210,78,' + (0.65 + Math.sin(t * 5) * 0.3) + ')';
      ctx.lineWidth = 3.5;
      rr(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8); ctx.stroke();
    }
  }
  function drawVillage(ctx, px, py) {
    [[16, 30], [40, 22]].forEach(function (h) {
      ctx.fillStyle = '#e6dcc4'; ctx.fillRect(px + h[0], py + h[1] + 10, 22, 16);
      ctx.fillStyle = '#a8542e';
      ctx.beginPath();
      ctx.moveTo(px + h[0] - 3, py + h[1] + 12); ctx.lineTo(px + h[0] + 11, py + h[1] - 2);
      ctx.lineTo(px + h[0] + 25, py + h[1] + 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5a4030'; ctx.fillRect(px + h[0] + 8, py + h[1] + 17, 6, 9);
      ctx.fillStyle = '#ffd24e'; ctx.fillRect(px + h[0] + 3, py + h[1] + 15, 4, 4);
    });
  }
  function drawBridge(ctx, px, py, state, x, y) {
    ctx.fillStyle = '#7c5f3e';
    ctx.fillRect(px, py + 12, TILE, 46);
    ctx.fillStyle = '#96754c';
    for (var i = 0; i < 5; i++) ctx.fillRect(px + 3 + i * 14, py + 14, 10, 42);
    ctx.fillStyle = '#5f4630';
    ctx.fillRect(px, py + 10, TILE, 5); ctx.fillRect(px, py + 55, TILE, 5);
    ctx.fillStyle = '#4a3826';
    [6, 32, 58].forEach(function (bx) { ctx.fillRect(px + bx, py + 6, 5, 12); ctx.fillRect(px + bx, py + 52, 5, 12); });
  }
  function drawRoad(ctx, px, py, state, x, y) {
    ctx.strokeStyle = 'rgba(120,96,60,0.6)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(px + 35, py + 4); ctx.lineTo(px + 35, py + 66); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(90,72,44,0.35)';
    ctx.beginPath(); ctx.ellipse(px + 20, py + 20 + hash(x, y, 5) * 28, 5, 3, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(px + 50, py + 16 + hash(x, y, 6) * 34, 4, 2.6, 0, 0, 7); ctx.fill();
  }
  function drawSalt(ctx, px, py, x, y) {
    ctx.strokeStyle = 'rgba(160,148,120,0.65)'; ctx.lineWidth = 1.6;
    for (var i = 0; i < 3; i++) {
      var sx = px + 10 + hash(x, y, i + 11) * 44, sy = py + 12 + hash(x, y, i + 31) * 44;
      ctx.beginPath();
      ctx.moveTo(sx - 8, sy); ctx.lineTo(sx, sy - 5); ctx.lineTo(sx + 9, sy + 2); ctx.lineTo(sx + 2, sy + 7);
      ctx.closePath(); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(px + 18 + hash(x, y, 2) * 34, py + 16 + hash(x, y, 8) * 36, 2, 0, 7); ctx.fill();
  }

  // ---- Unit figures ---------------------------------------------------------
  // Drawn at (cx, cy) = tile centre. scale ~1; boss 1.18. facing: 1 right, -1 left.
  EF.drawUnitFigure = function (ctx, unit, cx, cy, opts) {
    opts = opts || {};
    var c = EF.CLASSES[unit.cls];
    var s = (unit.boss ? 1.16 : 1) * (opts.scale || 1);
    var bob = opts.bob || 0;
    var facing = opts.facing || (unit.side === 'player' ? 1 : -1);
    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.scale(facing * s, s);
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    // Shadow + side ring
    ctx.fillStyle = 'rgba(15,20,12,0.38)';
    ctx.beginPath(); ctx.ellipse(0, 24, 19, 6.5, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = unit.side === 'player' ? 'rgba(64,224,208,0.95)' : 'rgba(255,92,72,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 23, 20, 7.5, 0, 0, 7); ctx.stroke();
    // Cloak / coat body
    var coat = opts.flash ? '#ffffff' : c.coat;
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.moveTo(-13, 24);
    ctx.quadraticCurveTo(-15, 2, -8, -8);
    ctx.quadraticCurveTo(0, -13, 8, -8);
    ctx.quadraticCurveTo(15, 2, 13, 24);
    ctx.quadraticCurveTo(0, 19, -13, 24);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.moveTo(2, -11); ctx.quadraticCurveTo(15, 2, 13, 24); ctx.quadraticCurveTo(6, 21, 2, 22);
    ctx.closePath(); ctx.fill();
    // Belt + trim sash
    ctx.fillStyle = c.trim;
    ctx.fillRect(-10, 8, 20, 4);
    ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(9, 8); ctx.lineTo(5, 11); ctx.lineTo(-11, -4); ctx.closePath();
    ctx.globalAlpha *= 0.75; ctx.fill(); ctx.globalAlpha = opts.alpha !== undefined ? opts.alpha : 1;
    // Head
    ctx.fillStyle = opts.flash ? '#ffffff' : '#f0c8a0';
    ctx.beginPath(); ctx.arc(0, -19, 9.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#2b2b2b';
    ctx.beginPath(); ctx.arc(3.5, -19, 1.6, 0, 7); ctx.fill();
    drawHeadgear(ctx, unit, c, opts.flash);
    drawWeapon(ctx, unit, c, opts);
    ctx.restore();
  };

  function drawHeadgear(ctx, unit, c, flash) {
    var kind = c.kind;
    ctx.fillStyle = flash ? '#fff' : c.trim;
    if (unit.boss) { // crown
      ctx.fillStyle = flash ? '#fff' : '#ffd24e';
      ctx.beginPath();
      ctx.moveTo(-9, -25); ctx.lineTo(-9, -34); ctx.lineTo(-4, -28); ctx.lineTo(0, -36);
      ctx.lineTo(4, -28); ctx.lineTo(9, -34); ctx.lineTo(9, -25); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c94f30'; ctx.beginPath(); ctx.arc(0, -27, 2.4, 0, 7); ctx.fill();
      return;
    }
    if (kind === 'blade') { // helm with crest
      ctx.fillStyle = flash ? '#fff' : '#b8bcc4';
      ctx.beginPath(); ctx.arc(0, -20, 10.5, Math.PI, 0); ctx.fill();
      ctx.fillRect(-10.5, -21, 21, 3.5);
      ctx.fillStyle = flash ? '#fff' : (unit.side === 'player' ? '#40e0d0' : '#ff5c48');
      ctx.beginPath();
      ctx.moveTo(-2, -30); ctx.quadraticCurveTo(6, -38, 12, -30); ctx.quadraticCurveTo(4, -28, -2, -26);
      ctx.closePath(); ctx.fill();
    } else if (kind === 'lance') { // circlet + hair
      ctx.fillStyle = flash ? '#fff' : '#6b4a2a';
      ctx.beginPath(); ctx.arc(-1, -21, 10, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.fillStyle = flash ? '#fff' : c.trim;
      ctx.fillRect(-9, -25, 18, 3.4);
    } else if (kind === 'bow') { // hood
      ctx.fillStyle = flash ? '#fff' : c.coat;
      ctx.beginPath();
      ctx.moveTo(-11, -12); ctx.quadraticCurveTo(-12, -30, 0, -31);
      ctx.quadraticCurveTo(12, -30, 11, -12); ctx.quadraticCurveTo(6, -16, 0, -15);
      ctx.quadraticCurveTo(-6, -16, -11, -12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = flash ? '#fff' : '#f0c8a0';
      ctx.beginPath(); ctx.arc(1, -19, 7.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#2b2b2b'; ctx.beginPath(); ctx.arc(4, -19, 1.5, 0, 7); ctx.fill();
    } else if (kind === 'spell') { // tall pointed hat
      ctx.fillStyle = flash ? '#fff' : c.coat;
      ctx.beginPath();
      ctx.moveTo(-12, -24); ctx.quadraticCurveTo(-2, -46, 7, -48);
      ctx.quadraticCurveTo(4, -36, 11, -24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = flash ? '#fff' : c.trim;
      ctx.beginPath(); ctx.ellipse(0, -24, 13, 3.6, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(7, -48, 3, 0, 7); ctx.fill();
    } else if (kind === 'heal') { // circlet + veil
      ctx.fillStyle = flash ? '#fff' : 'rgba(255,250,235,0.9)';
      ctx.beginPath();
      ctx.moveTo(-10, -24); ctx.quadraticCurveTo(-13, -2, -10, 10); ctx.lineTo(-5, 8);
      ctx.quadraticCurveTo(-7, -8, -6, -20); ctx.closePath(); ctx.fill();
      ctx.fillStyle = flash ? '#fff' : '#ffd24e';
      ctx.fillRect(-9, -26, 18, 3.6);
      ctx.beginPath(); ctx.arc(0, -24, 2.6, 0, 7); ctx.fill();
    } else { // dagger: dark cowl + mask
      ctx.fillStyle = flash ? '#fff' : '#2e3242';
      ctx.beginPath();
      ctx.moveTo(-11, -13); ctx.quadraticCurveTo(-11, -30, 1, -30);
      ctx.quadraticCurveTo(12, -29, 11, -14); ctx.lineTo(4, -16); ctx.lineTo(-5, -15);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = flash ? '#fff' : '#9fd8e8';
      ctx.fillRect(-2, -15, 12, 4.5);
    }
  }

  function drawWeapon(ctx, unit, c, opts) {
    var lunge = opts.lunge || 0;
    ctx.save();
    ctx.translate(lunge * 10, -lunge * 3);
    ctx.rotate(-lunge * 0.5);
    if (c.kind === 'blade') {
      // Shield on the back arm
      ctx.fillStyle = unit.side === 'player' ? '#24586e' : '#6e2a20';
      ctx.beginPath();
      ctx.moveTo(-17, -6); ctx.lineTo(-7, -9); ctx.lineTo(-7, 8);
      ctx.quadraticCurveTo(-12, 15, -17, 8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = c.trim; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = c.trim; ctx.beginPath(); ctx.arc(-12, 0, 3, 0, 7); ctx.fill();
      // Sword
      ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(12, 6); ctx.lineTo(26, -14); ctx.stroke();
      ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(9, 2); ctx.lineTo(15, 9); ctx.stroke();
    } else if (c.kind === 'lance') {
      ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(8, 16); ctx.lineTo(24, -30); ctx.stroke();
      ctx.fillStyle = '#dfe6ee';
      ctx.beginPath(); ctx.moveTo(24, -38); ctx.lineTo(19, -26); ctx.lineTo(28, -24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.trim;
      ctx.beginPath(); ctx.moveTo(21, -24); ctx.lineTo(30, -20); ctx.lineTo(20, -16); ctx.closePath(); ctx.fill();
    } else if (c.kind === 'bow') {
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(14, -4, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4;
      var ex = 14 + Math.cos(1.25) * 17, ey = Math.sin(1.25) * 17;
      ctx.beginPath(); ctx.moveTo(ex, -4 - ey); ctx.lineTo(ex - 4, -4); ctx.lineTo(ex, -4 + ey); ctx.stroke();
      ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(2, -4); ctx.lineTo(26, -4); ctx.stroke();
    } else if (c.kind === 'spell') {
      ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(13, 18); ctx.lineTo(17, -22); ctx.stroke();
      var glow = 0.75 + Math.sin((opts.t || 0) * 5) * 0.25;
      ctx.fillStyle = 'rgba(255,140,60,' + glow + ')';
      ctx.beginPath(); ctx.arc(17, -27, 6.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffe9b8';
      ctx.beginPath(); ctx.arc(17, -27, 3, 0, 7); ctx.fill();
    } else if (c.kind === 'heal') {
      ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(12, 14); ctx.lineTo(18, -16); ctx.stroke();
      ctx.fillStyle = '#ffd24e';
      ctx.beginPath(); ctx.arc(18, -21, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff7dd';
      ctx.fillRect(16.4, -25.5, 3.2, 9); ctx.fillRect(13.5, -22.6, 9, 3.2);
    } else { // daggers
      ctx.strokeStyle = '#cfe8f2'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(11, 4); ctx.lineTo(22, -6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-11, 6); ctx.lineTo(-20, -2); ctx.stroke();
    }
    ctx.restore();
  }

  // HP bar + name plate + status pips above a unit.
  function drawUnitPlate(ctx, unit, cx, cy, isActive, t) {
    var w = 58, x = cx - w / 2, y = cy - 52;
    ctx.fillStyle = 'rgba(12,16,20,0.78)';
    rr(ctx, x, y, w, 17, 5); ctx.fill();
    ctx.strokeStyle = isActive ? '#ffd24e' : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = isActive ? 2 : 1;
    rr(ctx, x, y, w, 17, 5); ctx.stroke();
    var frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rr(ctx, x + 3, y + 10.5, w - 6, 4, 2); ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#5fd35f' : frac > 0.25 ? '#ffb35c' : '#ff5c48';
    if (frac > 0) { rr(ctx, x + 3, y + 10.5, (w - 6) * frac, 4, 2); ctx.fill(); }
    ctx.fillStyle = '#fff';
    ctx.font = '700 9px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    var label = unit.name.split(',')[0];
    if (label.length > 7) label = label.slice(0, 7);
    ctx.fillText(label, x + 4, y + 5.5);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffe9b8';
    ctx.fillText(unit.hp + '/' + unit.maxHp, x + w - 4, y + 5.5);
    if (isActive) {
      var bounce = Math.sin(t * 6) * 3;
      ctx.fillStyle = '#ffd24e';
      ctx.beginPath();
      ctx.moveTo(cx - 7, y - 12 + bounce); ctx.lineTo(cx + 7, y - 12 + bounce); ctx.lineTo(cx, y - 4 + bounce);
      ctx.closePath(); ctx.fill();
    }
    if (unit.boss) {
      ctx.fillStyle = '#ff5c48';
      ctx.font = '800 8px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('★ BOSS', cx, y - 8);
    }
  }

  // ---- Whole scene ------------------------------------------------------------
  // view: { t, cursor:{x,y}, moveTiles:{}, attackTiles:{}, healTiles:{}, danger:{},
  //         path:[], animPos:{id:{px,py,flash,lunge,alpha}}, floaters:[], particles:[],
  //         projectiles:[], shake }
  EF.drawScene = function (ctx, state, view) {
    var t = view.t || 0;
    ctx.save();
    if (view.shake) ctx.translate((Math.random() - 0.5) * view.shake, (Math.random() - 0.5) * view.shake);
    // Board frame + backdrop
    var bg = ctx.createLinearGradient(0, 0, 0, 640);
    bg.addColorStop(0, '#1c2a24'); bg.addColorStop(1, '#101a16');
    ctx.fillStyle = bg; ctx.fillRect(-20, -20, 920, 680);
    ctx.fillStyle = 'rgba(255,179,92,0.05)';
    for (var e = 0; e < 26; e++) {
      var ex = hash(e, 3, 1) * 880, ey = (hash(e, 5, 2) * 640 + t * (6 + hash(e, 7, 3) * 10)) % 640;
      ctx.beginPath(); ctx.arc(ex, 640 - ey, 1.6, 0, 7); ctx.fill();
    }
    for (var y = 0; y < EF.BOARD_H; y++) for (var x = 0; x < EF.BOARD_W; x++) drawTile(ctx, state, x, y, t);

    function highlight(set, fill, stroke, inset) {
      if (!set) return;
      Object.keys(set).forEach(function (k) {
        var p = k.split(','), hx = +p[0], hy = +p[1];
        ctx.fillStyle = fill;
        rr(ctx, OX + hx * TILE + inset, OY + hy * TILE + inset, TILE - inset * 2, TILE - inset * 2, 7);
        ctx.fill();
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
      });
    }
    highlight(view.danger, 'rgba(150,60,200,0.13)', 'rgba(190,110,255,0.45)', 2);
    highlight(view.rangeTiles, 'rgba(255,64,48,0.13)', null, 5);
    highlight(view.moveTiles, 'rgba(64,160,255,0.30)', 'rgba(140,210,255,0.9)', 3);
    highlight(view.attackTiles, 'rgba(255,64,48,0.36)', 'rgba(255,120,90,0.95)', 3);
    highlight(view.healTiles, 'rgba(80,230,140,0.32)', 'rgba(150,255,190,0.95)', 3);
    // Range ring label on attack tiles of the selected unit is drawn by main via view.rangeLabel
    if (view.path && view.path.length > 1) {
      ctx.strokeStyle = 'rgba(255,240,190,0.95)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.setLineDash([1, 10]);
      ctx.beginPath();
      view.path.forEach(function (p, i) {
        var c = EF.tileCenter(p.x, p.y);
        if (i === 0) ctx.moveTo(c.px, c.py); else ctx.lineTo(c.px, c.py);
      });
      ctx.stroke(); ctx.setLineDash([]);
      var end = EF.tileCenter(view.path[view.path.length - 1].x, view.path[view.path.length - 1].y);
      ctx.fillStyle = '#fff0be';
      ctx.beginPath(); ctx.arc(end.px, end.py, 6, 0, 7); ctx.fill();
    }
    // Cursor brackets
    if (view.cursor) {
      var cpx = OX + view.cursor.x * TILE, cpy = OY + view.cursor.y * TILE;
      ctx.strokeStyle = '#ffe9b8'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      var L = 15, m = 3;
      [[cpx + m, cpy + m, 1, 1], [cpx + TILE - m, cpy + m, -1, 1], [cpx + m, cpy + TILE - m, 1, -1], [cpx + TILE - m, cpy + TILE - m, -1, -1]]
        .forEach(function (corner) {
          ctx.beginPath();
          ctx.moveTo(corner[0] + corner[2] * L, corner[1]);
          ctx.lineTo(corner[0], corner[1]);
          ctx.lineTo(corner[0], corner[1] + corner[3] * L);
          ctx.stroke();
        });
    }
    // Units, back row first so front rows overlap naturally.
    var units = EF.living(state).slice().sort(function (a, b) { return a.y - b.y; });
    units.forEach(function (u) {
      var c = EF.tileCenter(u.x, u.y);
      var anim = (view.animPos && view.animPos[u.id]) || {};
      var px = anim.px !== undefined ? anim.px : c.px;
      var py = anim.py !== undefined ? anim.py : c.py + 4;
      var isActive = state.activeId === u.id && !state.over;
      var exhausted = u.acted && !isActive;
      if (isActive) {
        ctx.fillStyle = 'rgba(255,210,78,' + (0.16 + Math.sin(t * 5) * 0.07) + ')';
        rr(ctx, OX + u.x * TILE + 2, OY + u.y * TILE + 2, TILE - 4, TILE - 4, 9); ctx.fill();
      }
      EF.drawUnitFigure(ctx, u, px, py, {
        t: t, flash: anim.flash, lunge: anim.lunge || 0,
        alpha: anim.alpha !== undefined ? anim.alpha : (exhausted ? 0.55 : 1),
        bob: isActive ? Math.sin(t * 6) * 2.2 : Math.sin(t * 2 + u.x + u.y) * 0.8,
        facing: anim.facing
      });
      drawUnitPlate(ctx, u, px, py, isActive, t);
    });
    // Projectiles (arrows / firebolts)
    (view.projectiles || []).forEach(function (p) {
      var px = p.x1 + (p.x2 - p.x1) * p.k;
      var py = p.y1 + (p.y2 - p.y1) * p.k - Math.sin(p.k * Math.PI) * p.arc;
      if (p.kind === 'spell') {
        ctx.fillStyle = 'rgba(255,140,60,0.9)';
        ctx.beginPath(); ctx.arc(px, py, 8, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffe9b8';
        ctx.beginPath(); ctx.arc(px, py, 4, 0, 7); ctx.fill();
      } else {
        var ang = Math.atan2(p.y2 - p.y1, p.x2 - p.x1);
        ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
        ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(10, 0); ctx.stroke();
        ctx.fillStyle = '#dfe6ee';
        ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(8, -3.5); ctx.lineTo(8, 3.5); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    });
    // Particles
    (view.particles || []).forEach(function (p) {
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
    });
    ctx.globalAlpha = 1;
    // Floating combat text
    (view.floaters || []).forEach(function (f) {
      ctx.globalAlpha = Math.max(0, 1 - f.age / f.life);
      ctx.font = '800 ' + (f.big ? 30 : 21) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,10,14,0.85)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    });
    ctx.globalAlpha = 1;
    // Board frame
    ctx.strokeStyle = 'rgba(255,210,78,0.35)'; ctx.lineWidth = 2;
    rr(ctx, OX - 3, OY - 3, EF.BOARD_W * TILE + 6, EF.BOARD_H * TILE + 6, 10); ctx.stroke();
    ctx.restore();
  };
})();
