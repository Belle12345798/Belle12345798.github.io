/*
 * 群玉仙途 · 规则引擎
 * 所有函数都直接修改传入的 run（便于自动存档），并返回事件数组給界面层做动效。
 * 纯逻辑，无 DOM 依赖，可在 Node 中测试与模拟。
 */
(function (root, factory) {
  let deps;
  if (typeof module === 'object' && module.exports) {
    deps = { S: require('./structures.js'), C: require('./content.js') };
  } else {
    deps = { S: root.QY.Structures, C: root.QY.Content };
  }
  const api = factory(deps.S, deps.C);
  root.QY = root.QY || {};
  root.QY.Engine = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (S, C) {
  'use strict';

  const ENGINE_VERSION = 1;
  const TOTAL_BATTLES = C.realms.length * 2;

  /* ---------- seeded RNG (Mulberry32) ---------- */

  function hashSeed(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function rngNext(run) {
    let t = run.rng = (run.rng + 0x6d2b79f5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function shuffle(run, array) {
    const out = array.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rngNext(run) * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function generateSeed() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let seed = '';
    let values = null;
    try {
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        values = new Uint32Array(6);
        crypto.getRandomValues(values);
      }
    } catch (err) { /* fall through to Math.random */ }
    for (let i = 0; i < 6; i++) {
      const v = values ? values[i] : Math.floor(Math.random() * 0xffffffff);
      seed += chars[v % chars.length];
    }
    return seed;
  }

  /* ---------- lookup helpers ---------- */

  function getBoon(id) {
    for (let i = 0; i < C.boons.length; i++) if (C.boons[i].id === id) return C.boons[i];
    return null;
  }

  function hasBoon(run, id) {
    return run.boons.indexOf(id) !== -1;
  }

  function handSize(run) {
    return C.HAND_SIZE + (hasBoon(run, 'juling') ? 1 : 0);
  }

  function realmOf(run) {
    return C.realms[run.realmIndex];
  }

  function encounterOf(run) {
    const realm = realmOf(run);
    return realm ? realm.encounters[run.encounterIndex] : null;
  }

  function battleNumber(run) {
    return run.realmIndex * 2 + run.encounterIndex + 1;
  }

  function tipFor(run) {
    // 确定性的小提示，不消耗 run 的随机数。
    const n = (run.realmIndex * 2 + run.encounterIndex + run.stats.proofs) % C.tips.length;
    return C.tips[n];
  }

  /* ---------- run lifecycle ---------- */

  function createRun(seed, now) {
    const stamp = typeof now === 'number' ? now : Date.now();
    const cleanSeed = String(seed || generateSeed()).trim().slice(0, 24) || generateSeed();
    const run = {
      v: ENGINE_VERSION,
      id: cleanSeed + ':' + stamp,
      seed: cleanSeed,
      rng: hashSeed(cleanSeed),
      startedAt: stamp,
      realmIndex: 0,
      encounterIndex: 0,
      hp: C.START_HP,
      maxHp: C.START_HP,
      boons: [],
      stage: 'ascend',
      battle: null,
      rewardChoices: null,
      ending: null,
      stats: {
        turns: 0,
        proofs: 0,
        maxCombo: 0,
        damageDealt: 0,
        damageTaken: 0,
        cardsUsed: 0,
        battlesWon: 0,
        battlesFought: 0,
        shieldsGained: 0
      }
    };
    return run;
  }

  function isValidRun(run) {
    if (!run || typeof run !== 'object') return false;
    if (run.v !== ENGINE_VERSION) return false;
    if (!Number.isInteger(run.realmIndex) || run.realmIndex < 0 || run.realmIndex >= C.realms.length) return false;
    const realm = C.realms[run.realmIndex];
    if (!Number.isInteger(run.encounterIndex) || run.encounterIndex < 0 || run.encounterIndex >= realm.encounters.length) return false;
    if (typeof run.hp !== 'number' || typeof run.maxHp !== 'number' || !isFinite(run.hp) || !isFinite(run.maxHp)) return false;
    if (!Array.isArray(run.boons) || !run.stats || typeof run.rng !== 'number' || typeof run.seed !== 'string') return false;
    const stages = ['ascend', 'battle', 'reward', 'ending', 'defeat'];
    if (stages.indexOf(run.stage) === -1) return false;
    if (run.stage === 'battle') {
      const b = run.battle;
      if (!b || typeof b !== 'object' || !Array.isArray(b.hand) || !Array.isArray(b.deck) || !Array.isArray(b.discard)) return false;
      if (b.structureId !== realm.structureId || !S.structures[b.structureId]) return false;
      if (b.enemyId !== realm.encounters[run.encounterIndex].id) return false;
      if (!Number.isFinite(b.enemyHp) || !Number.isFinite(b.enemyMaxHp)) return false;
      if (!(Number.isFinite(b.current) || Array.isArray(b.current))) return false;
      if (b.target === null || b.target === undefined) return false;
      if (b.status !== 'playing') return false;
      if (!Array.isArray(b.attempt) || !Array.isArray(b.undo) || !Array.isArray(b.lastTargets)) return false;
    }
    if (run.stage === 'reward' && (!Array.isArray(run.rewardChoices) || !run.rewardChoices.length)) return false;
    if (run.stage === 'ending' && (!run.ending || typeof run.ending.score !== 'number')) return false;
    return true;
  }

  /* ---------- card piles & targets ---------- */

  function drawOne(run, battle) {
    if (!battle.deck.length) {
      if (!battle.discard.length) return null;
      battle.deck = shuffle(run, battle.discard);
      battle.discard = [];
    }
    const id = battle.deck.pop();
    battle.hand.push(id);
    return id;
  }

  function drawUpTo(run, battle, count) {
    const drawn = [];
    while (battle.hand.length < count) {
      const id = drawOne(run, battle);
      if (id === null) break;
      drawn.push(id);
    }
    return drawn;
  }

  function chooseTarget(run, battle) {
    const s = S.getStructure(battle.structureId);
    const baseKey = s.key(s.base);
    const reach = S.reachableStates(battle.structureId, battle.hand);
    let keys = Array.from(reach.keys()).filter(function (k) { return k !== baseKey; }).sort();
    if (!keys.length) keys = S.nonBaseKeys(battle.structureId);
    const prev = battle.lastTargets.length ? battle.lastTargets[battle.lastTargets.length - 1] : null;
    let pool = keys.filter(function (k) { return k !== prev; });
    if (!pool.length) pool = keys;
    const index = Math.min(pool.length - 1, Math.floor(rngNext(run) * pool.length));
    const key = pool[index];
    battle.lastTargets.push(key);
    if (battle.lastTargets.length > 6) battle.lastTargets.shift();
    battle.target = s.fromKey(key);
    return battle.target;
  }

  function startBattle(run) {
    const realm = realmOf(run);
    const enc = encounterOf(run);
    const s = S.getStructure(realm.structureId);
    const battle = {
      structureId: realm.structureId,
      enemyId: enc.id,
      enemyHp: enc.hp,
      enemyMaxHp: enc.hp,
      deck: shuffle(run, realm.deck),
      hand: [],
      discard: [],
      current: s.clone(s.base),
      target: null,
      turn: 1,
      countdown: enc.interval,
      combo: 0,
      shield: hasBoon(run, 'powang') ? 8 : 0,
      lastTargets: [],
      attempt: [],
      undo: [],
      status: 'playing',
      healAfter: 0
    };
    run.battle = battle;
    run.rewardChoices = null;
    run.stage = 'battle';
    run.stats.battlesFought += 1;
    drawUpTo(run, battle, handSize(run));
    chooseTarget(run, battle);
    return [{ type: 'battleStart', battleNumber: battleNumber(run), enemyId: enc.id }];
  }

  function enterRealm(run) {
    if (!run || run.stage !== 'ascend') return [];
    return startBattle(run);
  }

  /* ---------- player actions ---------- */

  function canAct(run) {
    return !!(run && run.stage === 'battle' && run.battle && run.battle.status === 'playing');
  }

  function heal(run, amount) {
    const before = run.hp;
    run.hp = Math.min(run.maxHp, run.hp + Math.max(0, amount));
    return run.hp - before;
  }

  function snapshot(battle, s) {
    return {
      hand: battle.hand.slice(),
      deck: battle.deck.slice(),
      discard: battle.discard.slice(),
      attempt: battle.attempt.slice(),
      current: s.clone(battle.current),
      target: s.clone(battle.target)
    };
  }

  function restoreSnapshot(battle, snap, s) {
    battle.hand = snap.hand.slice();
    battle.deck = snap.deck.slice();
    battle.discard = snap.discard.slice();
    battle.attempt = snap.attempt.slice();
    battle.current = s.clone(snap.current);
    battle.target = s.clone(snap.target);
  }

  function playCard(run, handIndex) {
    if (!canAct(run)) return [];
    const battle = run.battle;
    if (!Number.isInteger(handIndex) || handIndex < 0 || handIndex >= battle.hand.length) return [];
    const s = S.getStructure(battle.structureId);
    battle.undo.push(snapshot(battle, s));
    const runeId = battle.hand.splice(handIndex, 1)[0];
    battle.attempt.push(runeId);
    battle.discard.push(runeId);
    battle.current = S.applyRune(battle.structureId, battle.current, runeId);
    const events = [{ type: 'play', runeId: runeId, handIndex: handIndex, current: s.clone(battle.current) }];
    if (S.equalState(battle.structureId, battle.current, battle.target)) {
      const hitEvents = resolveHit(run, battle);
      for (let i = 0; i < hitEvents.length; i++) events.push(hitEvents[i]);
    }
    return events;
  }

  function undo(run) {
    if (!canAct(run)) return [];
    const battle = run.battle;
    if (!battle.undo.length) return [];
    const s = S.getStructure(battle.structureId);
    const snap = battle.undo.pop();
    restoreSnapshot(battle, snap, s);
    return [{ type: 'undo', current: s.clone(battle.current), handCount: battle.hand.length }];
  }

  function resolveHit(run, battle) {
    const events = [];
    const s = S.getStructure(battle.structureId);
    const proof = battle.attempt.slice();
    const proofLen = proof.length;
    const comboBefore = battle.combo;
    const notes = [];
    let damage = C.BASE_DAMAGE + comboBefore;

    if (hasBoon(run, 'hunyuan')) { damage += 1; notes.push('混元一气 +1'); }
    if (hasBoon(run, 'taiji') && comboBefore === 0) { damage += 1; notes.push('太极心法 +1'); }
    if (hasBoon(run, 'lianzhu') && comboBefore >= 2) { damage += 1; notes.push('连珠诀 +1'); }
    if (hasBoon(run, 'yijian') && proofLen === 1) { damage += 2; notes.push('一剑开天 +2'); }

    let healed = 0;
    if (hasBoon(run, 'sancai') && proofLen >= 3) {
      damage += 1;
      notes.push('三才归元 +1');
      healed = heal(run, 2);
      if (healed > 0) notes.push('道心 +' + healed);
    }

    battle.enemyHp = Math.max(0, battle.enemyHp - damage);
    run.stats.proofs += 1;
    run.stats.cardsUsed += proofLen;
    run.stats.damageDealt += damage;
    run.stats.maxCombo = Math.max(run.stats.maxCombo, comboBefore + 1);
    battle.combo = comboBefore + 1;

    events.push({
      type: 'hit', damage: damage, baseDamage: C.BASE_DAMAGE, combo: battle.combo,
      proof: proof, proofLength: proofLen, notes: notes, enemyHp: battle.enemyHp, healed: healed
    });

    battle.attempt = [];
    battle.undo = [];
    battle.current = s.clone(s.base);

    if (battle.enemyHp <= 0) {
      const victoryEvents = finishVictory(run, battle);
      for (let i = 0; i < victoryEvents.length; i++) events.push(victoryEvents[i]);
      return events;
    }

    // 无极印：每回合首次证道，回收本次最后打出的一张灵印。
    // 必须在明心诀抽牌之前处理，避免弃牌堆被洗回牌库后找不到那张牌。
    if (hasBoon(run, 'wuji') && comboBefore === 0) {
      const returned = battle.discard.pop();
      if (returned) {
        battle.hand.push(returned);
        events.push({ type: 'runeReturned', runeId: returned, via: 'wuji' });
      }
    }

    // 明心诀：本回合前两次证道后各抽一张。
    if (hasBoon(run, 'mingxin') && battle.combo <= 2) {
      const drawn = drawOne(run, battle);
      if (drawn) events.push({ type: 'draw', runeId: drawn, via: 'mingxin' });
    }

    battle.target = chooseTarget(run, battle);
    events.push({ type: 'target', target: s.clone(battle.target) });
    return events;
  }

  function finishVictory(run, battle) {
    const events = [];
    battle.status = 'won';
    battle.undo = [];
    battle.attempt = [];
    run.stats.battlesWon += 1;
    run.stats.turns += battle.turn;
    events.push({ type: 'victory' });

    const isBoss = run.encounterIndex === 1;
    const isFinal = run.realmIndex === C.realms.length - 1 && isBoss;

    if (isFinal) {
      battle.healAfter = 0;
      run.rewardChoices = null;
      run.stage = 'ending';
      run.ending = buildEnding(run);
      events.push({ type: 'ending', ending: run.ending });
      return events;
    }

    const baseHeal = isBoss ? C.HEAL_BOSS : C.HEAL_NORMAL;
    const healAmount = baseHeal + (hasBoon(run, 'jubao') ? 4 : 0);
    const healed = heal(run, healAmount);
    battle.healAfter = healed;
    if (healed > 0) events.push({ type: 'heal', amount: healed, source: 'victory' });

    run.rewardChoices = pickBoons(run);
    run.stage = 'reward';
    events.push({ type: 'reward', choices: run.rewardChoices.slice() });
    return events;
  }

  function pickBoons(run) {
    const available = C.boons
      .filter(function (b) { return b.pool && run.boons.indexOf(b.id) === -1; })
      .map(function (b) { return b.id; });
    const picked = shuffle(run, available).slice(0, C.BOON_POOL_SIZE);
    while (picked.length < C.BOON_POOL_SIZE) picked.push('xisui');
    return picked;
  }

  function claimBoon(run, boonId) {
    if (!run || run.stage !== 'reward' || !Array.isArray(run.rewardChoices)) return [];
    if (run.rewardChoices.indexOf(boonId) === -1) return [];
    const boon = getBoon(boonId);
    if (!boon) return [];

    const events = [];
    run.boons.push(boonId);
    events.push({ type: 'boon', boonId: boonId });

    if (boonId === 'changsheng' || boonId === 'xisui') {
      const add = boonId === 'changsheng' ? 8 : 6;
      run.maxHp += add;
      const healed = heal(run, add);
      events.push({ type: 'heal', amount: healed, source: boonId, maxHp: run.maxHp });
    }

    run.rewardChoices = null;
    const wasBoss = run.encounterIndex === 1;

    if (wasBoss) {
      run.battle = null;
      if (run.realmIndex < C.realms.length - 1) {
        run.realmIndex += 1;
        run.encounterIndex = 0;
        run.stage = 'ascend';
        events.push({ type: 'ascend', realmIndex: run.realmIndex });
      } else {
        run.stage = 'ending';
        run.ending = buildEnding(run);
        events.push({ type: 'ending', ending: run.ending });
      }
    } else {
      run.encounterIndex = 1;
      const startEvents = startBattle(run);
      for (let i = 0; i < startEvents.length; i++) events.push(startEvents[i]);
    }
    return events;
  }

  function endTurn(run) {
    if (!canAct(run)) return [];
    const battle = run.battle;
    const enc = encounterOf(run);
    const s = S.getStructure(battle.structureId);
    const events = [];

    if (hasBoon(run, 'huichun')) {
      const healed = heal(run, 2);
      if (healed > 0) events.push({ type: 'heal', amount: healed, source: 'huichun' });
    }

    if (hasBoon(run, 'xukong') && battle.hand.length > 0) {
      const before = battle.shield;
      const gain = Math.min(4, battle.hand.length * 2);
      battle.shield = Math.min(C.SHIELD_CAP, battle.shield + gain);
      const added = battle.shield - before;
      if (added > 0) {
        run.stats.shieldsGained += added;
        events.push({ type: 'shield', amount: added, total: battle.shield, source: 'xukong' });
      }
    }

    const unused = battle.hand.length;
    if (battle.hand.length) {
      for (let i = 0; i < battle.hand.length; i++) battle.discard.push(battle.hand[i]);
      battle.hand = [];
    }
    battle.attempt = [];
    battle.undo = [];
    battle.current = s.clone(s.base);
    battle.combo = 0;

    battle.countdown -= 1;
    events.push({ type: 'turnEnd', countdown: battle.countdown, unused: unused });

    if (battle.countdown <= 0) {
      const raw = enc.attack;
      let damage = raw;
      const notes = [];
      if (hasBoon(run, 'jingang')) {
        damage = Math.max(1, damage - 2);
        notes.push('金刚不坏 −2');
      }
      let absorbed = 0;
      if (battle.shield > 0) {
        absorbed = Math.min(battle.shield, damage);
        battle.shield -= absorbed;
        damage -= absorbed;
      }
      let hpLost = 0;
      if (damage > 0) {
        hpLost = Math.min(run.hp, damage);
        run.hp -= hpLost;
        run.stats.damageTaken += hpLost;
      }
      events.push({
        type: 'enemyAttack', name: enc.attackName, raw: raw, damage: damage,
        absorbed: absorbed, hpLost: hpLost, notes: notes, hp: run.hp,
        shield: battle.shield
      });
      battle.countdown = enc.interval;

      if (run.hp <= 0) {
        battle.status = 'lost';
        battle.undo = [];
        run.stats.turns += battle.turn;
        run.stage = 'defeat';
        events.push({ type: 'defeat' });
        return events;
      }
    }

    battle.turn += 1;
    battle.combo = 0;
    drawUpTo(run, battle, handSize(run));

    if (!S.canReach(battle.structureId, battle.target, battle.hand)) {
      chooseTarget(run, battle);
      events.push({ type: 'target', target: s.clone(battle.target), reason: 'turnStart' });
    }

    events.push({ type: 'turnStart', turn: battle.turn, countdown: battle.countdown });
    return events;
  }

  function canStillReach(run) {
    if (!canAct(run)) return false;
    const b = run.battle;
    return S.canReachFrom(b.structureId, b.current, b.target, b.hand);
  }

  /*
   * 「求签」用的最短推演路径：从当前阵象出发，用手中灵印（每张至多用一次）
   * 抵达破绽的最短灵印序列。找不到时返回 null；已经相等时返回 []。
   */
  function hintPath(run) {
    if (!canAct(run)) return null;
    const battle = run.battle;
    const s = S.getStructure(battle.structureId);
    const targetKey = s.key(battle.target);
    if (s.key(battle.current) === targetKey) return [];

    const types = [];
    const startCounts = {};
    for (let i = 0; i < battle.hand.length; i++) {
      const id = battle.hand[i];
      if (!(id in startCounts)) { startCounts[id] = 0; types.push(id); }
      startCounts[id] += 1;
    }
    function sig(counts) {
      let out = '';
      for (let i = 0; i < types.length; i++) out += counts[types[i]] + ',';
      return out;
    }
    const queue = [{ state: battle.current, counts: startCounts, path: [] }];
    const seen = new Set([s.key(battle.current) + '#' + sig(startCounts)]);
    for (let qi = 0; qi < queue.length; qi++) {
      const cur = queue[qi];
      for (let ti = 0; ti < types.length; ti++) {
        const type = types[ti];
        if (!cur.counts[type]) continue;
        const nextState = S.applyRune(battle.structureId, cur.state, type);
        const nextCounts = Object.assign({}, cur.counts);
        nextCounts[type] -= 1;
        const nextPath = cur.path.concat(type);
        const nextKey = s.key(nextState);
        if (nextKey === targetKey) return nextPath;
        const visitKey = nextKey + '#' + sig(nextCounts);
        if (seen.has(visitKey)) continue;
        seen.add(visitKey);
        queue.push({ state: nextState, counts: nextCounts, path: nextPath });
      }
    }
    return null;
  }

  /* ---------- ending & score ---------- */

  function computeScore(run) {
    return (
      run.hp * 4 +
      run.stats.maxCombo * 12 +
      run.stats.battlesWon * 10 +
      run.boons.length * 6 +
      run.stats.proofs * 2
    );
  }

  function buildEnding(run) {
    const ratio = run.maxHp > 0 ? run.hp / run.maxHp : 0;
    let picked = C.ending.grades[C.ending.grades.length - 1];
    for (let i = 0; i < C.ending.grades.length; i++) {
      if (ratio >= C.ending.grades[i].minRatio) { picked = C.ending.grades[i]; break; }
    }
    return {
      title: picked.title,
      seal: picked.seal,
      line: picked.line,
      score: computeScore(run),
      hpRatio: ratio
    };
  }

  return {
    ENGINE_VERSION: ENGINE_VERSION,
    TOTAL_BATTLES: TOTAL_BATTLES,
    hashSeed: hashSeed,
    generateSeed: generateSeed,
    getBoon: getBoon,
    hasBoon: hasBoon,
    handSize: handSize,
    realmOf: realmOf,
    encounterOf: encounterOf,
    battleNumber: battleNumber,
    tipFor: tipFor,
    createRun: createRun,
    isValidRun: isValidRun,
    enterRealm: enterRealm,
    playCard: playCard,
    undo: undo,
    endTurn: endTurn,
    claimBoon: claimBoon,
    canStillReach: canStillReach,
    hintPath: hintPath,
    computeScore: computeScore,
    buildEnding: buildEnding
  };
});
