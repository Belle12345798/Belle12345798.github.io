/*
 * 群玉仙途 · 视觉零件
 * 所有阵象、灵印与敌人法相都用内联 SVG 现场绘制，不依赖外部图片。
 */
(function (root, factory) {
  const api = factory();
  root.QY = root.QY || {};
  root.QY.Visuals = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TOKEN_STYLES = [
    { fill: '#e5684f', stroke: '#ffd4c4', ink: '#fff6e6', char: '朱' },
    { fill: '#73d2b8', stroke: '#d3fff2', ink: '#07251f', char: '青' },
    { fill: '#efc975', stroke: '#fff0c9', ink: '#2c1d06', char: '金' },
    { fill: '#c2a0ea', stroke: '#eedfff', ink: '#1c0e2e', char: '玄' }
  ];

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  function polar(cx, cy, r, angleRad) {
    return { x: cx + Math.cos(angleRad) * r, y: cy + Math.sin(angleRad) * r };
  }

  function pointsAttr(points) {
    return points.map(function (p) { return p.x.toFixed(2) + ',' + p.y.toFixed(2); }).join(' ');
  }

  function polygonPoints(cx, cy, r, sides, startAngleDeg) {
    const list = [];
    for (let i = 0; i < sides; i++) {
      list.push(polar(cx, cy, r, (startAngleDeg + i * 360 / sides) * Math.PI / 180));
    }
    return list;
  }

  /* =========================================================
   *  阵象标签与可视化
   * ========================================================= */

  const V4_NAMES = ['太阴', '少阳', '少阴', '太阳'];
  const D_POSITIONS = {
    d3: ['上', '右下', '左下'],
    d4: ['上', '右', '下', '左']
  };

  function stateLabel(realm, state) {
    switch (realm.structureId) {
      case 'z6':
        return '气数 ' + state;
      case 'f5':
        return '数值 ' + state;
      case 'v4': {
        const top = (state >> 1) & 1;
        const bottom = state & 1;
        return V4_NAMES[state] + ' · 上' + (top ? '阳' : '阴') + '下' + (bottom ? '阳' : '阴');
      }
      case 'd3':
      case 'd4': {
        const positions = D_POSITIONS[realm.structureId];
        return state.map(function (token, index) {
          return positions[index] + TOKEN_STYLES[token].char;
        }).join(' · ');
      }
      default:
        return String(state);
    }
  }

  function shortStateLabel(realm, state) {
    switch (realm.structureId) {
      case 'z6':
      case 'f5':
        return String(state);
      case 'v4':
        return V4_NAMES[state];
      case 'd3':
      case 'd4':
        return state.map(function (t) { return TOKEN_STYLES[t].char; }).join('·');
      default:
        return String(state);
    }
  }

  function dialSvg(realm, state, count, modLabel, mini) {
    const cx = 110;
    const cy = 110;
    const radius = 78;
    const points = [];
    let nodes = '';
    for (let i = 0; i < count; i++) {
      const p = polar(cx, cy, radius, (-90 + i * 360 / count) * Math.PI / 180);
      points.push(p);
      const active = i === state;
      nodes += '<circle class="dial-node' + (active ? ' is-active' : '') + '" cx="' + p.x.toFixed(2) + '" cy="' + p.y.toFixed(2) + '" r="' + (active ? 16 : 9) + '"/>';
      if (active) {
        nodes += '<circle class="dial-node-glow" cx="' + p.x.toFixed(2) + '" cy="' + p.y.toFixed(2) + '" r="25"/>';
      }
    }
    let ticks = '';
    if (!mini) {
      for (let i = 0; i < 24; i++) {
        const a = (i * 15) * Math.PI / 180;
        const outer = polar(cx, cy, 103, a);
        const inner = polar(cx, cy, i % 3 === 0 ? 96 : 99, a);
        ticks += '<line class="viz-tick" x1="' + inner.x.toFixed(2) + '" y1="' + inner.y.toFixed(2) + '" x2="' + outer.x.toFixed(2) + '" y2="' + outer.y.toFixed(2) + '"/>';
      }
    }
    return (
      '<svg class="viz-svg viz-dial' + (mini ? ' viz-mini' : '') + '" viewBox="0 0 220 220" style="--realm-accent:' + realm.accent + '" aria-hidden="true">' +
        '<circle class="viz-halo" cx="110" cy="110" r="104"/>' +
        '<circle class="viz-ring" cx="110" cy="110" r="93"/>' +
        ticks +
        '<polygon class="viz-poly" points="' + pointsAttr(points) + '"/>' +
        nodes +
        '<circle class="viz-inner" cx="110" cy="110" r="50"/>' +
        '<text class="viz-big-num" x="110" y="137" text-anchor="middle">' + state + '</text>' +
        (mini ? '' : '<text class="viz-small" x="110" y="173" text-anchor="middle">' + esc(modLabel) + '</text>') +
      '</svg>'
    );
  }

  function yaoBar(y, solid) {
    const h = 22;
    if (solid) {
      return '<rect class="yao-bar yao-yang" x="46" y="' + y + '" width="128" height="' + h + '" rx="7"/>' +
             '<rect class="yao-shine" x="52" y="' + (y + 3) + '" width="116" height="4" rx="2"/>';
    }
    return '<rect class="yao-bar yao-yin" x="46" y="' + y + '" width="55" height="' + h + '" rx="7"/>' +
           '<rect class="yao-bar yao-yin" x="119" y="' + y + '" width="55" height="' + h + '" rx="7"/>';
  }

  function yaoSvg(realm, state, mini) {
    const top = (state >> 1) & 1;
    const bottom = state & 1;
    return (
      '<svg class="viz-svg viz-yao' + (mini ? ' viz-mini' : '') + '" viewBox="0 0 220 200" style="--realm-accent:' + realm.accent + '" aria-hidden="true">' +
        '<circle class="viz-ring" cx="110" cy="100" r="89"/>' +
        '<path class="viz-arc" d="M 28 161 A 98 98 0 0 1 28 39"/>' +
        '<path class="viz-arc flip" d="M 192 39 A 98 98 0 0 1 192 161"/>' +
        yaoBar(59, top) +
        yaoBar(115, bottom) +
        (mini ? '' : '<text class="viz-yao-label" x="25" y="76">上</text><text class="viz-yao-label" x="25" y="132">初</text>') +
        '<circle class="viz-dot" cx="22" cy="100" r="2.5"/><circle class="viz-dot" cx="198" cy="100" r="2.5"/>' +
      '</svg>'
    );
  }

  function polySvg(realm, state, mini) {
    const order = realm.structureId === 'd3' ? 3 : 4;
    const c = 110;
    const radius = 68;
    const startDeg = -90;
    const points = polygonPoints(c, c, radius, order, startDeg);
    let tokens = '';
    for (let i = 0; i < order; i++) {
      const style = TOKEN_STYLES[state[i]];
      const p = points[i];
      tokens += '<g class="poly-token" transform="translate(' + p.x.toFixed(2) + ' ' + p.y.toFixed(2) + ')">' +
        '<circle class="token-halo" r="27"/>' +
        '<circle class="token-body" r="21" fill="' + style.fill + '" stroke="' + style.stroke + '"/>' +
        '<circle class="token-shine" cx="-6" cy="-7" r="6"/>' +
        (mini ? '' : '<text class="token-char" y="6.5" text-anchor="middle" fill="' + style.ink + '">' + style.char + '</text>') +
      '</g>';
    }
    return (
      '<svg class="viz-svg viz-poly viz-poly-' + order + (mini ? ' viz-mini' : '') + '" viewBox="0 0 220 220" style="--realm-accent:' + realm.accent + '" aria-hidden="true">' +
        '<circle class="viz-halo" cx="110" cy="110" r="104"/>' +
        '<circle class="viz-ring" cx="110" cy="110" r="93"/>' +
        '<circle class="viz-ring dashed" cx="110" cy="110" r="80"/>' +
        '<polygon class="viz-poly" points="' + pointsAttr(points) + '"/>' +
        '<line class="viz-axis" x1="110" y1="18" x2="110" y2="202"/>' +
        tokens +
      '</svg>'
    );
  }

  function renderStateViz(realm, state, options) {
    const mini = !!(options && options.mini);
    switch (realm.structureId) {
      case 'z6':
        return dialSvg(realm, state, 6, 'mod 6', mini);
      case 'f5':
        return dialSvg(realm, state, 5, '𝔽₅', mini);
      case 'v4':
        return yaoSvg(realm, state, mini);
      case 'd3':
      case 'd4':
        return polySvg(realm, state, mini);
      default:
        return '';
    }
  }

  function runeSigil(realm, runeId) {
    const meta = realm.runeMeta[runeId];
    if (!meta) return '';
    const g = esc(meta.glyph);
    const wide = g.length > 2 || /[\u3400-\u9fff]{2,}/.test(g);
    let extra = '';
    if (realm.structureId === 'v4' && runeId === 'low') {
      extra = '<span class="sigil-bit">下爻</span>';
    } else if (realm.structureId === 'v4' && runeId === 'high') {
      extra = '<span class="sigil-bit">上爻</span>';
    }
    return '<span class="rune-glyph' + (wide ? ' is-wide' : '') + '">' + g + extra + '</span>';
  }

  /* =========================================================
   *  敌人法相
   * ========================================================= */

  function enemySigilSvg(realm, encounter) {
    const c = 110;
    const motif = realm.motif;
    let frame = '';
    let pts;

    if (motif === 'four') {
      pts = polygonPoints(c, c, 77, 4, -135);
      frame = '<polygon class="sigil-frame" points="' + pointsAttr(pts) + '"/>';
    } else {
      const sides = motif === 'tri' ? 3 : motif === 'square' || motif === 'hex' ? 4 : motif === 'penta' ? 5 : 6;
      const start = motif === 'hex' ? -90 : -90;
      pts = polygonPoints(c, c, 80, sides, start);
      frame = '<polygon class="sigil-frame" points="' + pointsAttr(pts) + '"/>';
    }
    let motifNodes = '';
    pts.forEach(function (p) {
      motifNodes += '<circle class="sigil-motif-node" cx="' + p.x.toFixed(2) + '" cy="' + p.y.toFixed(2) + '" r="3.8"/>';
    });

    let ticks = '';
    for (let i = 0; i < 36; i++) {
      const a = (i * 10) * Math.PI / 180;
      const major = i % 3 === 0;
      const p1 = polar(c, c, major ? 94 : 98, a);
      const p2 = polar(c, c, 103, a);
      ticks += '<line class="sigil-tick' + (major ? ' major' : '') + '" x1="' + p1.x.toFixed(2) + '" y1="' + p1.y.toFixed(2) + '" x2="' + p2.x.toFixed(2) + '" y2="' + p2.y.toFixed(2) + '"/>';
    }

    let orbitDots = '';
    for (let i = 0; i < 8; i++) {
      const p = polar(c, c, 88, (i * 45 - 90) * Math.PI / 180);
      orbitDots += '<circle class="sigil-orbit-dot" cx="' + p.x.toFixed(2) + '" cy="' + p.y.toFixed(2) + '" r="' + (i % 2 === 0 ? 2.8 : 1.8) + '"/>';
    }

    return (
      '<svg class="enemy-sigil-svg" viewBox="0 0 220 220" style="--enemy-accent:' + realm.accent + ';--enemy-accent-rgb:' + realm.accentRgb + '" aria-hidden="true">' +
        '<circle class="sigil-glow" cx="110" cy="110" r="106"/>' +
        '<g class="sigil-rotor">' +
          '<circle class="sigil-ring outer" cx="110" cy="110" r="107"/>' +
          '<circle class="sigil-ring dashed" cx="110" cy="110" r="91"/>' +
          ticks +
          orbitDots +
        '</g>' +
        '<g class="sigil-motif">' + frame + motifNodes + '</g>' +
        '<circle class="sigil-medallion" cx="110" cy="110" r="58"/>' +
        '<circle class="sigil-medallion-ring" cx="110" cy="110" r="52"/>' +
        '<text class="sigil-char" x="110" y="136" text-anchor="middle">' + esc(encounter.sigil) + '</text>' +
        '<path class="sigil-bracket tl" d="M 15 44 L 15 20 L 39 20"/>' +
        '<path class="sigil-bracket tr" d="M 181 20 L 205 20 L 205 44"/>' +
        '<path class="sigil-bracket bl" d="M 15 176 L 15 200 L 39 200"/>' +
        '<path class="sigil-bracket br" d="M 181 200 L 205 200 L 205 176"/>' +
      '</svg>'
    );
  }

  /* =========================================================
   *  标题页：浑天演算仪
   * ========================================================= */

  function renderHeroArt() {
    const c = 280;
    let ticks = '';
    for (let i = 0; i < 72; i++) {
      const a = (i * 5 - 90) * Math.PI / 180;
      const major = i % 6 === 0;
      const p1 = polar(c, c, major ? 246 : 252, a);
      const p2 = polar(c, c, 258, a);
      ticks += '<line class="hero-tick' + (major ? ' major' : '') + '" x1="' + p1.x.toFixed(1) + '" y1="' + p1.y.toFixed(1) + '" x2="' + p2.x.toFixed(1) + '" y2="' + p2.y.toFixed(1) + '"/>';
    }

    let trigrams = '';
    for (let i = 0; i < 8; i++) {
      let bars = '';
      for (let k = 0; k < 3; k++) {
        const solid = ((i >> (2 - k)) & 1) === 1;
        const y = -11 + k * 11;
        if (solid) {
          bars += '<rect x="-18" y="' + (y - 2) + '" width="36" height="4" rx="2"/>';
        } else {
          bars += '<rect x="-18" y="' + (y - 2) + '" width="15" height="4" rx="2"/><rect x="3" y="' + (y - 2) + '" width="15" height="4" rx="2"/>';
        }
      }
      trigrams += '<g class="hero-trigram" transform="rotate(' + (i * 45) + ' 280 280) translate(280 46)">' + bars + '</g>';
    }

    const tri = polygonPoints(c, c, 132, 3, -90);
    const square = polygonPoints(c, c, 126, 4, -45);
    const pent = polygonPoints(c, c, 110, 5, -90);

    const symbolLabels = [
      { x: 280, y: 94, text: 'ℤ₆' },
      { x: 434, y: 168, text: 'V₄' },
      { x: 382, y: 386, text: 'D₃' },
      { x: 174, y: 392, text: 'D₄' },
      { x: 124, y: 172, text: '𝔽₅' }
    ];
    let symbols = '';
    symbolLabels.forEach(function (s) {
      symbols += '<text class="hero-symbol" x="' + s.x + '" y="' + s.y + '" text-anchor="middle">' + s.text + '</text>';
    });

    let triNodes = '', squareNodes = '', pentNodes = '';
    tri.forEach(function (p, i) {
      triNodes += '<circle class="hero-poly-node tri" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="8" data-token="' + i + '"/><circle class="hero-poly-node-core" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3.5"/>';
    });
    square.forEach(function (p, i) {
      squareNodes += '<circle class="hero-poly-node sq" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="6"/><circle class="hero-poly-node-core" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="2.5"/>';
    });
    pent.forEach(function (p) {
      pentNodes += '<circle class="hero-pent-node" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3"/>';
    });

    const svg = (
      '<svg class="hero-svg" viewBox="0 0 560 560" aria-hidden="true">' +
        '<defs>' +
          '<radialGradient id="heroCore" cx="42%" cy="36%" r="72%">' +
            '<stop offset="0%" stop-color="#255650"/><stop offset="55%" stop-color="#0f2f2d"/><stop offset="100%" stop-color="#071817"/>' +
          '</radialGradient>' +
          '<radialGradient id="heroHalo" cx="50%" cy="50%" r="50%">' +
            '<stop offset="55%" stop-color="rgba(229,195,123,0)"/><stop offset="100%" stop-color="rgba(229,195,123,.16)"/>' +
          '</radialGradient>' +
          '<linearGradient id="heroLine" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0%" stop-color="#f4e2b7"/><stop offset="100%" stop-color="#9f8353"/>' +
          '</linearGradient>' +
        '</defs>' +
        '<circle cx="280" cy="280" r="266" class="hero-halo-disc"/>' +
        '<g class="hero-orbit-outer">' +
          '<circle cx="280" cy="280" r="260" class="hero-circle thin"/>' +
          '<circle cx="280" cy="280" r="244" class="hero-circle dashed"/>' +
          ticks +
          trigrams +
        '</g>' +
        '<g class="hero-orbit-mid">' +
          '<circle cx="280" cy="280" r="214" class="hero-circle faint"/>' +
          symbols +
        '</g>' +
        '<g class="hero-orbit-poly-a">' +
          '<polygon points="' + pointsAttr(tri) + '" class="hero-triangle"/>' +
          triNodes +
        '</g>' +
        '<g class="hero-orbit-poly-b">' +
          '<polygon points="' + pointsAttr(square) + '" class="hero-square"/>' +
          squareNodes +
        '</g>' +
        '<g class="hero-orbit-poly-c">' +
          '<polygon points="' + pointsAttr(pent) + '" class="hero-pentagon"/>' +
          pentNodes +
        '</g>' +
        '<circle cx="280" cy="280" r="142" class="hero-core-halo"/>' +
        '<circle cx="280" cy="280" r="115" class="hero-core-halo inner"/>' +
        '<circle cx="280" cy="280" r="92" fill="url(#heroCore)" class="hero-core"/>' +
        '<circle cx="280" cy="280" r="84" class="hero-core-line"/>' +
        '<circle cx="280" cy="280" r="77" class="hero-core-line faint"/>' +
        '<text x="280" y="318" text-anchor="middle" class="hero-core-char">道</text>' +
        '<path d="M 280 185 L 280 211 M 280 349 L 280 375 M 185 280 L 211 280 M 349 280 L 375 280" class="hero-core-ticks"/>' +
      '</svg>'
    );

    const cards = (
      '<div class="hero-cards" aria-hidden="true">' +
        '<div class="hero-card hero-card-a tone-jade"><span class="hero-card-key">壹</span><span class="hero-card-glyph">+1</span><span class="hero-card-name">聚气</span></div>' +
        '<div class="hero-card hero-card-b tone-red"><span class="hero-card-key">贰</span><span class="hero-card-glyph">↻</span><span class="hero-card-name">顺旋</span></div>' +
        '<div class="hero-card hero-card-c tone-violet"><span class="hero-card-key">叁</span><span class="hero-card-glyph">×2</span><span class="hero-card-name">倍二</span></div>' +
      '</div>'
    );

    return '<div class="hero-orbit">' + svg + cards + '</div>' +
           '<div class="hero-caption"><span>五重天阶</span><i></i><span>ℤ₆ · V₄ · D₃ · D₄ · 𝔽₅</span></div>';
  }

  /* =========================================================
   *  背景粒子（星尘与流萤）
   * ========================================================= */

  function initBackground(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduceQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let reduced = !!(reduceQuery && reduceQuery.matches);
    let W = 0, H = 0, DPR = 1;
    let stars = [];
    let motes = [];
    let raf = null;
    let lastTime = 0;
    let nextShoot = 4000;
    let shoot = null;

    function rand(min, max) { return min + Math.random() * (max - min); }

    function build() {
      stars = [];
      motes = [];
      const area = W * H;
      const starCount = Math.max(34, Math.min(130, Math.round(area / 17000)));
      const moteCount = Math.max(10, Math.min(30, Math.round(area / 62000)));
      for (let i = 0; i < starCount; i++) {
        stars.push({
          x: Math.random() * W, y: Math.random() * H * 0.82,
          r: rand(0.4, 1.5), base: rand(0.2, 0.72),
          phase: rand(0, Math.PI * 2), speed: rand(0.25, 1.0),
          warm: Math.random() > 0.72
        });
      }
      for (let i = 0; i < moteCount; i++) {
        motes.push({
          x: Math.random() * W, y: Math.random() * H,
          r: rand(1.0, 2.7), vy: rand(4, 13), vx: rand(-4, 6),
          phase: rand(0, Math.PI * 2), speed: rand(0.3, 0.9),
          warm: Math.random() > 0.45
        });
      }
    }

    function resize() {
      DPR = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.max(1, Math.round(W * DPR));
      canvas.height = Math.max(1, Math.round(H * DPR));
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      build();
      if (reduced) draw(0, 0);
    }

    function draw(time, dt) {
      ctx.clearRect(0, 0, W, H);
      const screen = document.body ? document.body.dataset.screen : 'title';
      const ending = screen === 'ending';
      const dim = screen === 'game' ? 0.68 : 1;

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const tw = 0.55 + 0.45 * Math.sin(time * 0.0007 * s.speed + s.phase);
        ctx.globalAlpha = Math.max(0, s.base * tw * dim);
        ctx.fillStyle = ending ? '#ffe6ad' : (s.warm ? '#f5dfb0' : '#cdeee5');
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      for (let j = 0; j < motes.length; j++) {
        const m = motes[j];
        if (dt > 0) {
          m.y -= m.vy * dt;
          m.x += m.vx * dt;
          if (m.y < -20) { m.y = H + 15; m.x = Math.random() * W; }
          if (m.x < -20) m.x = W + 15;
          if (m.x > W + 20) m.x = -15;
        }
        const glow = 0.34 + 0.28 * Math.sin(time * 0.001 * m.speed + m.phase);
        ctx.globalAlpha = Math.max(0, glow * (screen === 'game' ? 0.7 : 1));
        ctx.fillStyle = ending ? '#ffe4a6' : (m.warm ? '#efd59f' : '#a7e7d3');
        ctx.shadowBlur = 10;
        ctx.shadowColor = ending ? 'rgba(255,222,150,.85)' : (m.warm ? 'rgba(239,213,159,.8)' : 'rgba(167,231,211,.8)');
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;

      if (!reduced && screen !== 'game') {
        if (!shoot && time > nextShoot) {
          shoot = { x: rand(W * 0.35, W * 0.92), y: rand(40, H * 0.26), life: 0, max: 760, dx: -rand(230, 360), dy: rand(90, 140) };
          nextShoot = time + rand(6500, 12000);
        }
        if (shoot) {
          const p = shoot.life / shoot.max;
          const x = shoot.x + shoot.dx * p;
          const y = shoot.y + shoot.dy * p;
          const tail = 0.13;
          const grd = ctx.createLinearGradient(x, y, x - shoot.dx * tail, y - shoot.dy * tail);
          grd.addColorStop(0, 'rgba(255,239,196,' + (0.75 * (1 - p)) + ')');
          grd.addColorStop(1, 'rgba(255,239,196,0)');
          ctx.strokeStyle = grd;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - shoot.dx * tail, y - shoot.dy * tail);
          ctx.stroke();
          shoot.life += dt * 1000;
          if (shoot.life >= shoot.max) shoot = null;
        }
      }
    }

    function frame(ts) {
      if (document.hidden) { raf = null; lastTime = 0; return; }
      if (lastTime === 0) lastTime = ts;
      let dt = Math.min(0.05, (ts - lastTime) / 1000);
      lastTime = ts;
      draw(ts, dt);
      raf = window.requestAnimationFrame(frame);
    }

    function start() {
      if (reduced) {
        if (raf) window.cancelAnimationFrame(raf);
        raf = null;
        draw(0, 0);
        return;
      }
      if (!raf) {
        lastTime = 0;
        nextShoot = 3500;
        raf = window.requestAnimationFrame(frame);
      }
    }

    function onVisibility() {
      if (!document.hidden && !reduced && !raf) {
        lastTime = 0;
        raf = window.requestAnimationFrame(frame);
      }
    }

    let resizeTimer = null;
    window.addEventListener('resize', function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { resize(); start(); }, 120);
    });
    document.addEventListener('visibilitychange', onVisibility);

    if (reduceQuery) {
      const onChange = function (e) { reduced = e.matches; start(); };
      if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', onChange);
      else if (reduceQuery.addListener) reduceQuery.addListener(onChange);
    }

    resize();
    start();
  }

  return {
    esc: esc,
    stateLabel: stateLabel,
    shortStateLabel: shortStateLabel,
    renderStateViz: renderStateViz,
    runeSigil: runeSigil,
    enemySigilSvg: enemySigilSvg,
    renderHeroArt: renderHeroArt,
    initBackground: initBackground,
    TOKEN_STYLES: TOKEN_STYLES
  };
});
