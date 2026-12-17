/*
 * 群玉仙途 · 代数结构内核
 * 纯数据 + 纯函数，无 DOM 依赖。浏览器挂载到 QY.Structures，Node 可直接 require。
 */
(function (root, factory) {
  const api = factory();
  root.QY = root.QY || {};
  root.QY.Structures = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function cloneState(state) {
    return Array.isArray(state) ? state.slice() : state;
  }

  /* 顺时针旋转 k 格：位置 i 上的灵石移到位置 i+k。 */
  function rotateCW(state, k) {
    const n = state.length;
    const shift = mod(k, n);
    const out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = state[mod(i - shift, n)];
    return out;
  }

  /* 沿竖直中轴左右翻映。顶点编号：0 = 正上方，其后顺时针。 */
  function mirrorAcrossVertical(state) {
    const map = state.length === 3 ? [0, 2, 1] : [0, 3, 2, 1];
    return map.map(function (from) { return state[from]; });
  }

  function dihedralElements(n, generators) {
    const base = [];
    for (let i = 0; i < n; i++) base.push(i);
    const seen = new Set([base.join('')]);
    const queue = [base.slice()];
    for (let qi = 0; qi < queue.length; qi++) {
      const state = queue[qi];
      for (let gi = 0; gi < generators.length; gi++) {
        const next = generators[gi].apply(state);
        const key = next.join('');
        if (!seen.has(key)) {
          seen.add(key);
          queue.push(next);
        }
      }
    }
    return queue;
  }

  const z6Elements = [0, 1, 2, 3, 4, 5];
  const v4Elements = [0, 1, 2, 3];
  const f5Elements = [0, 1, 2, 3, 4];

  const d3Generators = [
    { apply: function (s) { return rotateCW(s, 1); } },
    { apply: function (s) { return mirrorAcrossVertical(s); } }
  ];
  const d4Generators = [
    { apply: function (s) { return rotateCW(s, 1); } },
    { apply: function (s) { return mirrorAcrossVertical(s); } }
  ];

  const d3Elements = dihedralElements(3, d3Generators);
  const d4Elements = dihedralElements(4, d4Generators);

  const structures = {
    z6: {
      id: 'z6',
      kind: 'cyclic-group',
      base: 0,
      elements: z6Elements,
      key: function (state) { return String(state); },
      fromKey: function (key) { return Number(key); },
      clone: cloneState,
      runes: {
        add1: { id: 'add1', apply: function (s) { return mod(s + 1, 6); } },
        add2: { id: 'add2', apply: function (s) { return mod(s + 2, 6); } },
        add3: { id: 'add3', apply: function (s) { return mod(s + 3, 6); } },
        add4: { id: 'add4', apply: function (s) { return mod(s + 4, 6); } }
      }
    },
    v4: {
      id: 'v4',
      kind: 'klein-group',
      base: 0,
      elements: v4Elements,
      key: function (state) { return String(state); },
      fromKey: function (key) { return Number(key); },
      clone: cloneState,
      runes: {
        low: { id: 'low', apply: function (s) { return (s ^ 1) & 3; } },
        high: { id: 'high', apply: function (s) { return (s ^ 2) & 3; } },
        both: { id: 'both', apply: function (s) { return (s ^ 3) & 3; } }
      }
    },
    d3: {
      id: 'd3',
      kind: 'dihedral-group',
      order: 3,
      base: [0, 1, 2],
      elements: d3Elements,
      key: function (state) { return state.join(''); },
      fromKey: function (key) { return key.split('').map(Number); },
      clone: cloneState,
      runes: {
        r1: { id: 'r1', apply: function (s) { return rotateCW(s, 1); } },
        r2: { id: 'r2', apply: function (s) { return rotateCW(s, 2); } },
        s: { id: 's', apply: mirrorAcrossVertical }
      }
    },
    d4: {
      id: 'd4',
      kind: 'dihedral-group',
      order: 4,
      base: [0, 1, 2, 3],
      elements: d4Elements,
      key: function (state) { return state.join(''); },
      fromKey: function (key) { return key.split('').map(Number); },
      clone: cloneState,
      runes: {
        q1: { id: 'q1', apply: function (s) { return rotateCW(s, 1); } },
        q2: { id: 'q2', apply: function (s) { return rotateCW(s, 2); } },
        q3: { id: 'q3', apply: function (s) { return rotateCW(s, 3); } },
        s: { id: 's', apply: mirrorAcrossVertical }
      }
    },
    f5: {
      id: 'f5',
      kind: 'finite-field',
      base: 0,
      elements: f5Elements,
      key: function (state) { return String(state); },
      fromKey: function (key) { return Number(key); },
      clone: cloneState,
      runes: {
        add1: { id: 'add1', apply: function (s) { return (s + 1) % 5; } },
        add2: { id: 'add2', apply: function (s) { return (s + 2) % 5; } },
        add3: { id: 'add3', apply: function (s) { return (s + 3) % 5; } },
        mul2: { id: 'mul2', apply: function (s) { return (s * 2) % 5; } },
        mul3: { id: 'mul3', apply: function (s) { return (s * 3) % 5; } },
        mul4: { id: 'mul4', apply: function (s) { return (s * 4) % 5; } }
      }
    }
  };

  function getStructure(structureId) {
    const s = structures[structureId];
    if (!s) throw new Error('Unknown structure: ' + structureId);
    return s;
  }

  function applyRune(structureId, state, runeId) {
    const s = getStructure(structureId);
    const rune = s.runes[runeId];
    if (!rune) throw new Error('Unknown rune "' + runeId + '" for ' + structureId);
    return rune.apply(state);
  }

  function equalState(structureId, a, b) {
    if (a === null || a === undefined || b === null || b === undefined) return false;
    return getStructure(structureId).key(a) === getStructure(structureId).key(b);
  }

  /*
   * 从 startState 出发，用手中每张灵印至多一次，能抵达的所有状态。
   * 返回 Map<key, state>。同时按 (状态, 已用牌掩码) 去重，避免漏掉
   * 「同一状态、不同剩余手牌」带来的后续可能。
   */
  function reachableFrom(structureId, startState, hand) {
    const s = getStructure(structureId);
    const start = s.clone(startState);
    const seen = new Map();
    const visited = new Set();
    seen.set(s.key(start), start);
    const stack = [{ state: start, mask: 0 }];
    visited.add(s.key(start) + '|0');
    while (stack.length) {
      const frame = stack.pop();
      for (let i = 0; i < hand.length; i++) {
        const bit = 1 << i;
        if (frame.mask & bit) continue;
        const next = applyRune(structureId, frame.state, hand[i]);
        const key = s.key(next);
        if (!seen.has(key)) seen.set(key, next);
        const nextMask = frame.mask | bit;
        const visitKey = key + '|' + nextMask;
        if (!visited.has(visitKey)) {
          visited.add(visitKey);
          stack.push({ state: next, mask: nextMask });
        }
      }
    }
    return seen;
  }

  function reachableStates(structureId, hand) {
    return reachableFrom(structureId, getStructure(structureId).base, hand);
  }

  function canReachFrom(structureId, startState, target, hand) {
    if (target === null || target === undefined) return false;
    const s = getStructure(structureId);
    return reachableFrom(structureId, startState, hand).has(s.key(target));
  }

  function canReach(structureId, target, hand) {
    return canReachFrom(structureId, getStructure(structureId).base, target, hand);
  }

  function nonBaseKeys(structureId) {
    const s = getStructure(structureId);
    const baseKey = s.key(s.base);
    return s.elements.map(s.key).filter(function (k) { return k !== baseKey; }).sort();
  }

  return {
    structures: structures,
    getStructure: getStructure,
    applyRune: applyRune,
    equalState: equalState,
    reachableFrom: reachableFrom,
    reachableStates: reachableStates,
    canReachFrom: canReachFrom,
    canReach: canReach,
    nonBaseKeys: nonBaseKeys,
    cloneState: cloneState,
    rotateCW: rotateCW,
    mirrorAcrossVertical: mirrorAcrossVertical,
    mod: mod
  };
});
