/*
 * 群玉仙途 · 界面与流程
 * 经典脚本（无构建步骤），负责标题页、战斗界面、弹窗、存档、音效与动效。
 */
(function () {
  'use strict';

  const E = window.QY.Engine;
  const S = window.QY.Structures;
  const C = window.QY.Content;
  const V = window.QY.Visuals;
  const A = window.QY.Audio;
  const esc = V.esc;

  const SAVE_KEY = 'qunyu.save.v1';
  const META_KEY = 'qunyu.meta.v1';
  const SOUND_KEY = 'qunyu.sound.v1';
  const MODAL_FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  const state = {
    screen: 'title',
    run: null,
    meta: { runs: 0, ascensions: 0, bestRealm: 0, bestScore: 0, lastTitle: '' },
    modal: null,
    lastFocus: null,
    eventText: '',
    overlayTimer: null,
    recordedRunId: null,
    sound: true,
    launchSeed: null,
    storageWarned: false
  };

  let titleScreen, gameScreen, endingScreen;
  let titleActions, titleMeta, titleArt;
  let gameTopbar, hudRow, arena, handZone, endingContent, modalRoot, fxRoot, toastRoot;

  /* ======================================================================
   *  小工具
   * ====================================================================== */

  function $(selector, root) { return (root || document).querySelector(selector); }
  function $all(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function setText(node, text) { if (node) node.textContent = text; }

  function readLS(key) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? null : JSON.parse(raw);
    } catch (err) { return null; }
  }

  function writeLS(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) { return false; }
  }

  function removeLS(key) {
    try { window.localStorage.removeItem(key); } catch (err) { /* ignore */ }
  }

  function loadMeta() {
    const m = readLS(META_KEY);
    const out = { runs: 0, ascensions: 0, bestRealm: 0, bestScore: 0, lastTitle: '' };
    if (m && typeof m === 'object') {
      out.runs = Number.isFinite(m.runs) ? Math.max(0, Math.floor(m.runs)) : 0;
      out.ascensions = Number.isFinite(m.ascensions) ? Math.max(0, Math.floor(m.ascensions)) : 0;
      out.bestRealm = Number.isFinite(m.bestRealm) ? clamp(Math.floor(m.bestRealm), 0, C.realms.length - 1) : 0;
      out.bestScore = Number.isFinite(m.bestScore) ? Math.max(0, Math.floor(m.bestScore)) : 0;
      out.lastTitle = typeof m.lastTitle === 'string' ? m.lastTitle : '';
    }
    return out;
  }

  function saveMeta() { writeLS(META_KEY, state.meta); }

  function loadSavedRun() {
    const wrapper = readLS(SAVE_KEY);
    if (!wrapper || wrapper.v !== 1 || !E.isValidRun(wrapper.run)) return null;
    if (wrapper.run.stage === 'ending' || wrapper.run.stage === 'defeat') return null;
    return wrapper.run;
  }

  function persistRun() {
    const run = state.run;
    if (!run) return;
    if (run.stage === 'ending' || run.stage === 'defeat') {
      recordTerminal(run);
      return;
    }
    const ok = writeLS(SAVE_KEY, { v: 1, savedAt: Date.now(), run: run });
    if (!ok && !state.storageWarned) {
      state.storageWarned = true;
      toast('当前浏览器未允许本地存档，本局仍可继续游玩。');
    }
  }

  function recordTerminal(run) {
    if (state.recordedRunId === run.id) return;
    state.recordedRunId = run.id;
    state.meta.runs += 1;
    if (run.stage === 'ending') {
      state.meta.ascensions += 1;
      const ending = run.ending || E.buildEnding(run);
      state.meta.bestScore = Math.max(state.meta.bestScore, ending.score);
      state.meta.lastTitle = ending.title;
    }
    state.meta.bestRealm = Math.max(state.meta.bestRealm, run.realmIndex);
    saveMeta();
    removeLS(SAVE_KEY);
  }

  function toast(message, duration) {
    if (!toastRoot) return;
    while (toastRoot.children.length >= 3) toastRoot.removeChild(toastRoot.firstElementChild);
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    toastRoot.appendChild(el);
    window.setTimeout(function () {
      el.classList.add('is-out');
      window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320);
    }, duration || 2200);
  }

  function sealForBoon(boon, extraClass) {
    if (!boon) return '';
    return '<span class="boon-seal ' + (extraClass || '') + ' tone-' + boon.tone + '" aria-hidden="true">' + esc(boon.glyph) + '</span>';
  }

  function describeSave(run) {
    if (!run) return '';
    const realm = E.realmOf(run);
    if (run.stage === 'ascend') return realm.rank + ' · ' + realm.realm;
    if (run.stage === 'reward') return '战后择道 · ' + realm.rank + ' · ' + realm.realm;
    if (run.stage === 'battle' && run.battle) return realm.rank + ' · ' + realm.realm + ' · 第 ' + E.battleNumber(run) + ' / ' + E.TOTAL_BATTLES + ' 战 · 回合 ' + run.battle.turn;
    return realm.rank + ' · ' + realm.realm;
  }

  function runeName(realm, runeId) {
    const meta = realm.runeMeta[runeId];
    return meta ? meta.name : runeId;
  }

  /* 第一战的新手操作引导，显示在 HUD 中段的「尚在悟道」位置。 */
  function coachInfo(run) {
    if (!run || run.stage !== 'battle' || !run.battle || run.battle.status !== 'playing') return null;
    if (run.realmIndex !== 0 || run.encounterIndex !== 0) return null;
    const b = run.battle;
    if (run.stats.proofs === 0 && b.attempt.length === 0) {
      return {
        step: '壹',
        target: 'target',
        long: '看破绽：让「当前」变得和「破绽」一样，再点一张手牌。',
        short: '看破绽 → 点一张手牌'
      };
    }
    if (run.stats.proofs === 0) {
      return {
        step: '贰',
        target: 'current',
        long: '落印中：相等就证道；不相等就再点手牌，或按「撤回 U」重新来。',
        short: '看当前变化 · 按 U 可撤回'
      };
    }
    if (b.combo > 0) {
      return {
        step: '叁',
        target: '',
        long: '连证中！每再证一次，下一击基础伤害 +1；尽量连完，再按「结束回合 E」。',
        short: '连证中！再证伤害更高'
      };
    }
    return {
      step: '叁',
      target: 'target',
      long: '新回合：手牌补满了。继续让「当前」等于「破绽」；劫数归零敌人会出手。',
      short: '新回合：继续让当前 = 破绽'
    };
  }

  /* ======================================================================
   *  屏幕与标题页
   * ====================================================================== */

  function applyScreen(name) {
    state.screen = name;
    document.body.dataset.screen = name;
    titleScreen.classList.toggle('hidden', name !== 'title');
    gameScreen.classList.toggle('hidden', name !== 'game');
    endingScreen.classList.toggle('hidden', name !== 'ending');
  }

  function renderScreen() {
    applyScreen(state.screen);
    if (state.screen === 'title') renderTitle();
    else if (state.screen === 'game') renderGame();
    else if (state.screen === 'ending') renderEnding();
  }

  function renderTitle() {
    const saved = loadSavedRun();
    titleArt.innerHTML = V.renderHeroArt();
    const actions = [];
    if (saved) {
      actions.push('<button type="button" class="btn btn-primary btn-lg" data-action="continueRun" data-autofocus>续写仙途<span aria-hidden="true">→</span></button>');
      actions.push('<button type="button" class="btn btn-secondary btn-lg" data-action="newRun">重入轮回</button>');
      actions.push('<button type="button" class="btn btn-ghost btn-lg" data-action="codex" data-tab="guide">翻开道典</button>');
    } else {
      actions.push('<button type="button" class="btn btn-primary btn-lg" data-action="newRun" data-autofocus>踏入仙途<span aria-hidden="true">→</span></button>');
      actions.push('<button type="button" class="btn btn-ghost btn-lg" data-action="codex" data-tab="guide">翻开道典</button>');
    }
    titleActions.className = 'title-actions' + (saved ? ' has-save' : '');
    titleActions.innerHTML = actions.join('');

    const metaParts = [];
    if (saved) metaParts.push('<span>未竟仙途：<strong>' + esc(describeSave(saved)) + '</strong></span>');
    if (state.meta.runs > 0) {
      let record = '往昔：已飞升 <strong>' + state.meta.ascensions + '</strong> 次';
      if (state.meta.ascensions > 0) record += ' · 最高 <strong>' + esc(C.realms[state.meta.bestRealm].realm) + '</strong>';
      else record += ' · 曾至 <strong>' + esc(C.realms[state.meta.bestRealm].realm) + '</strong>';
      if (state.meta.bestScore > 0) record += ' · 最佳道果评分 <strong>' + state.meta.bestScore + '</strong>';
      metaParts.push('<span>' + record + '</span>');
    } else if (!saved) {
      metaParts.push('<span>山门初启，尚无仙途记录。</span>');
    }
    titleMeta.innerHTML = metaParts.join('<span class="sep" aria-hidden="true">·</span>');
  }

  function startNewRun(seed) {
    clearOverlayTimer();
    if (state.modal) closeModal({ restoreFocus: false });
    let chosenSeed = seed;
    if (!chosenSeed) {
      if (state.launchSeed) {
        chosenSeed = state.launchSeed;
        state.launchSeed = null;
      } else {
        chosenSeed = E.generateSeed();
      }
    }
    const run = E.createRun(chosenSeed);
    state.run = run;
    state.recordedRunId = null;
    state.eventText = defaultEventText(run);
    state.screen = 'game';
    renderScreen();
    window.scrollTo(0, 0);
    persistRun();
    openRealmIntro();
  }

  function continueSavedRun() {
    const saved = loadSavedRun();
    if (!saved) {
      toast('没有找到可以续写的仙途。');
      renderTitle();
      return;
    }
    enterGameFromRun(saved);
  }

  function enterGameFromRun(run) {
    clearOverlayTimer();
    state.run = run;
    state.recordedRunId = null;
    state.eventText = defaultEventText(run);
    state.screen = 'game';
    renderScreen();
    window.scrollTo(0, 0);
    if (run.stage === 'reward') openRewardModal();
    else if (run.stage === 'ascend') openRealmIntro();
    else if (run.stage === 'battle') {
      if (run.battle && run.battle.status !== 'playing') scheduleStagePresentation(0);
    } else if (run.stage === 'ending') showEndingScreen();
    else if (run.stage === 'defeat') openDefeatModal();
  }

  function returnToTitle() {
    clearOverlayTimer();
    if (state.modal) closeModal({ restoreFocus: false });
    state.run = null;
    state.eventText = '';
    state.screen = 'title';
    renderScreen();
    window.scrollTo(0, 0);
  }

  function requestNewRun() {
    const saved = state.run && state.run.stage !== 'ending' && state.run.stage !== 'defeat' ? state.run : loadSavedRun();
    if (saved) {
      openConfirmRestart(saved);
    } else {
      startNewRun();
    }
  }

  /* ======================================================================
   *  游戏界面渲染
   * ====================================================================== */

  function renderGame() {
    const run = state.run;
    if (!run) return;
    const realm = E.realmOf(run);
    gameScreen.style.setProperty('--realm-accent', realm.accent);
    gameScreen.style.setProperty('--realm-accent-rgb', realm.accentRgb);
    gameTopbar.innerHTML = renderTopbarHtml(run);
    hudRow.innerHTML = renderHudHtml(run);

    if (run.battle) {
      arena.hidden = false;
      arena.className = 'arena';
      arena.innerHTML = renderArenaHtml(run);
      handZone.hidden = false;
      handZone.innerHTML = renderHandHtml(run);
    } else {
      arena.hidden = false;
      arena.className = 'arena is-placeholder';
      arena.innerHTML = '<section class="altar panel"><span class="mini-label">天阶</span><p class="placeholder-text">云海翻涌，新的境界正在展开……</p></section>';
      handZone.hidden = true;
      handZone.innerHTML = '';
    }
  }

  function refreshGame() {
    if (state.screen === 'game') renderGame();
  }

  function renderTopbarHtml(run) {
    const steps = C.realms.map(function (realm, index) {
      const stateClass = index < run.realmIndex ? ' is-done' : index === run.realmIndex ? ' is-current' : '';
      const current = index === run.realmIndex ? ' aria-current="step"' : '';
      return '<li class="realm-step' + stateClass + '"' + current + '>' +
        '<span class="step-dot" aria-hidden="true">' + (index < run.realmIndex ? '✓' : (index + 1)) + '</span>' +
        '<span class="step-copy"><small>' + esc(realm.rank) + '</small><b>' + esc(realm.realm) + '</b></span>' +
        '</li>';
    }).join('');

    const soundLabel = state.sound ? '音' : '静';
    const soundTitle = state.sound ? '关闭音效 (M)' : '开启音效 (M)';
    return (
      '<div class="brand-mini" aria-hidden="true"><span class="brand-mini-seal">群</span><span class="brand-mini-text">群玉仙途</span></div>' +
      '<nav class="realm-track" aria-label="天阶进度"><ol class="realm-steps">' + steps + '</ol></nav>' +
      '<div class="top-actions">' +
        '<button type="button" class="round-btn" data-action="codex" data-tab="' + (run.battle ? E.realmOf(run).structureId : 'guide') + '" aria-label="打开道典" title="道典 (D)">典</button>' +
        '<button type="button" class="round-btn' + (state.sound ? '' : ' is-muted') + '" data-action="toggleSound" aria-label="' + soundTitle + '" aria-pressed="' + (state.sound ? 'true' : 'false') + '" title="' + soundTitle + '">' + soundLabel + '</button>' +
        '<button type="button" class="round-btn" data-action="home" aria-label="暂别 · 打开菜单" title="暂别 / 菜单">归</button>' +
      '</div>'
    );
  }

  function renderHudHtml(run) {
    const realm = E.realmOf(run);
    const battle = run.battle;
    const hpPct = run.maxHp > 0 ? clamp(run.hp / run.maxHp * 100, 0, 100) : 0;
    const boons = run.boons.map(function (id) {
      const boon = E.getBoon(id);
      if (!boon) return '';
      return '<button type="button" class="boon-seal tone-' + boon.tone + '" data-action="openBoons" title="' + esc(boon.name + '：' + boon.desc) + '" aria-label="道悟：' + esc(boon.name + '，' + boon.desc) + '">' + esc(boon.glyph) + '</button>';
    }).join('');

    const shield = battle && battle.shield > 0
      ? '<span class="shield-pill" title="护体罡气会优先抵消你受到的伤害"><i>盾</i>护体 ' + battle.shield + '</span>'
      : '';
    const shieldLabel = battle && battle.shield > 0 ? '，护体罡气 ' + battle.shield : '';
    const runInfo = battle
      ? '<span>第 <strong>' + E.battleNumber(run) + '</strong> / ' + E.TOTAL_BATTLES + ' 战</span><span class="hud-seed">种子 ' + esc(run.seed) + '</span>'
      : '<span>种子 ' + esc(run.seed) + '</span>';
    const coach = coachInfo(run);
    const middleHtml = coach
      ? '<div class="hud-coach" role="note" aria-label="操作引导：' + esc(coach.long) + '"><span class="coach-step" aria-hidden="true">' + coach.step + '</span><span class="coach-long">' + esc(coach.long) + '</span><span class="coach-short">' + esc(coach.short) + '</span></div>'
      : '<div class="hud-boons" aria-label="已悟道悟">' + (boons || '<span class="no-boons">尚未悟道</span>') + '</div>';

    return (
      '<div class="hud-player">' +
        '<div class="hud-emblem" aria-hidden="true">道</div>' +
        '<div class="hud-vitals">' +
          '<div class="vital-line"><span class="vital-name">道心</span><span class="vital-value" aria-label="当前道心 ' + run.hp + '，上限 ' + run.maxHp + shieldLabel + '">' + run.hp + '</span><span class="vital-max">/ ' + run.maxHp + '</span>' + shield + '</div>' +
          '<div class="bar player" role="progressbar" aria-label="道心" aria-valuemin="0" aria-valuemax="' + run.maxHp + '" aria-valuenow="' + run.hp + '"><i style="width:' + hpPct.toFixed(1) + '%"></i></div>' +
        '</div>' +
        middleHtml +
        '<div class="hud-run">' + runInfo + '</div>' +
      '</div>'
    );
  }

  function renderStateBox(realm, stateValue, kind, coachTarget) {
    const isCurrent = kind === 'current';
    const label = V.stateLabel(realm, stateValue);
    const coaching = coachTarget === kind;
    return (
      '<div class="state-box ' + kind + '-box' + (coaching ? ' coach-target' : '') + '" role="group" aria-label="' + (isCurrent ? '当前阵象：' : '破绽：') + esc(label) + (coaching ? '。操作引导：看这里' : '') + '">' +
        '<div class="state-head"><span class="state-name">' + (isCurrent ? '当前' : '破绽') + '</span><span class="state-detail">' + (isCurrent ? '道韵所至' : '敌之命门') + '</span></div>' +
        '<div class="state-viz">' + V.renderStateViz(realm, stateValue) + '</div>' +
        '<div class="state-foot">' + esc(label) + '</div>' +
      '</div>'
    );
  }

  function renderArenaHtml(run) {
    const realm = E.realmOf(run);
    const battle = run.battle;
    const enc = E.encounterOf(run);
    const isBoss = !!enc.boss || run.encounterIndex === 1;
    const enemyPct = battle.enemyMaxHp > 0 ? clamp(battle.enemyHp / battle.enemyMaxHp * 100, 0, 100) : 0;
    const urgent = battle.countdown <= 1;
    const playable = run.stage === 'battle' && battle.status === 'playing';
    const deadEnd = playable && battle.attempt.length > 0 && !E.canStillReach(run);
    const coach = coachInfo(run);
    const coachTarget = coach ? coach.target : '';

    let trail = '';
    if (battle.attempt.length) {
      trail = battle.attempt.map(function (runeId) {
        const meta = realm.runeMeta[runeId];
        return '<span class="trail-chip tone-' + (meta ? meta.tone : 'jade') + '"><b>' + esc(meta ? meta.short : runeId) + '</b><small>' + esc(meta ? meta.name : '') + '</small></span>' +
          '<span class="trail-arrow" aria-hidden="true">›</span>';
      }).join('');
      trail = trail.replace(/<span class="trail-arrow" aria-hidden="true">›<\/span>$/, '');
    } else {
      trail = '<span class="trail-empty">尚未落印 · 点击手牌开始推演</span>';
    }

    const combo = battle.combo;
    const nextBase = C.BASE_DAMAGE + combo;
    const eventText = state.eventText || defaultEventText(run);
    const trailLabel = battle.attempt.length
      ? battle.attempt.map(function (id) { return runeName(realm, id); }).join('，')
      : '尚未落印';

    return (
      '<aside class="enemy-panel panel' + (isBoss ? ' is-boss' : '') + '" aria-label="敌手：' + esc(enc.name) + '">' +
        '<div class="enemy-top"><span class="role-tag' + (isBoss ? ' is-boss' : '') + '">' + esc(enc.role) + '</span><span class="battle-index">第 ' + E.battleNumber(run) + ' / ' + E.TOTAL_BATTLES + ' 战</span></div>' +
        '<div class="enemy-art">' + V.enemySigilSvg(realm, enc) + '</div>' +
        '<div class="enemy-info">' +
          '<h2 class="enemy-name">' + esc(enc.name) + '</h2>' +
          '<p class="enemy-epithet">' + esc(enc.epithet) + '</p>' +
          '<div class="enemy-hp">' +
            '<div class="bar enemy" role="progressbar" aria-label="敌手劫身" aria-valuemin="0" aria-valuemax="' + battle.enemyMaxHp + '" aria-valuenow="' + battle.enemyHp + '"><i style="width:' + enemyPct.toFixed(1) + '%"></i></div>' +
            '<div class="enemy-hp-text"><span>劫身</span><span><b>' + battle.enemyHp + '</b> / ' + battle.enemyMaxHp + '</span></div>' +
          '</div>' +
          '<div class="intent' + (urgent ? ' is-urgent' : '') + '">' +
            '<span class="intent-icon" aria-hidden="true">劫</span>' +
            '<div class="intent-copy"><div class="intent-main"><b>' + esc(enc.attackName) + '</b><span>' + enc.attack + ' 伤害</span></div>' +
            '<div class="intent-sub">' + (urgent ? '下回合结束前将来袭' : battle.countdown + ' 回合后来袭') + '</div></div>' +
          '</div>' +
          '<blockquote class="enemy-quote">“' + esc(enc.quote) + '”</blockquote>' +
        '</div>' +
      '</aside>' +
      '<section class="altar panel" aria-label="证道演算台">' +
        '<div class="altar-head">' +
          '<div class="altar-title"><span class="altar-seal" aria-hidden="true">演</span><div class="altar-title-copy"><span class="altar-realm">' + esc(realm.realm + ' · ' + realm.name) + '</span><span class="altar-structure">' + esc(realm.structureName) + '</span></div></div>' +
          '<div class="combo-badge' + (combo > 0 ? ' is-active' : '') + '" aria-label="本回合已连证 ' + combo + ' 次，下一次证道基础伤害 ' + nextBase + ' 点" title="本回合已证道 ' + combo + ' 次；每证道一次，下一击基础伤害 +1">' +
            '<span class="combo-label">连证</span><b class="combo-value">×' + combo + '</b><span class="combo-hint">' + (combo > 0 ? '下一击基础 ' + nextBase + ' 伤' : '首击基础 ' + C.BASE_DAMAGE + ' 伤') + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="state-stage">' +
          renderStateBox(realm, battle.current, 'current', coachTarget) +
          '<div class="state-join" aria-hidden="true"><span class="state-join-eq">＝</span><span class="state-join-note">当前成破绽<br>即证道</span></div>' +
          renderStateBox(realm, battle.target, 'target', coachTarget) +
        '</div>' +
        '<div class="altar-foot">' +
          '<div class="attempt-row"><span class="mini-label attempt-label">推演</span><div class="attempt-trail" aria-label="本次推演已落灵印：' + esc(trailLabel) + '">' + trail + '</div>' + (deadEnd ? '<span class="dead-end">此路不通 · 可撤回或结束回合</span>' : '') + '</div>' +
          '<div class="event-line" id="eventLine" role="status" aria-live="polite"><span class="event-mark" aria-hidden="true">记</span><span class="event-text">' + eventText + '</span></div>' +
        '</div>' +
      '</section>'
    );
  }

  function renderHandHtml(run) {
    const realm = E.realmOf(run);
    const battle = run.battle;
    const playable = run.stage === 'battle' && battle.status === 'playing';
    const limit = E.handSize(run);
    const cards = battle.hand.map(function (runeId, index) {
      const meta = realm.runeMeta[runeId] || { name: runeId, effect: '', tone: 'jade', short: runeId, glyph: runeId };
      return (
        '<button type="button" class="rune-card tone-' + meta.tone + '" data-action="playCard" data-index="' + index + '" style="--i:' + index + '"' + (playable ? '' : ' disabled') +
        ' aria-label="打出灵印「' + esc(meta.name) + '」：' + esc(meta.effect) + '。快捷键 ' + (index + 1) + '" aria-keyshortcuts="' + (index + 1) + '">' +
          '<span class="card-top"><span class="card-kind">灵印</span><span class="card-key" aria-hidden="true">' + (index + 1) + '</span></span>' +
          '<span class="card-art"><span class="card-ring" aria-hidden="true"></span>' + V.runeSigil(realm, runeId) + '</span>' +
          '<span class="card-name">' + esc(meta.name) + '</span>' +
          '<span class="card-effect">' + esc(meta.effect) + '</span>' +
        '</button>'
      );
    }).join('');

    return (
      '<div class="hand-meta">' +
        '<div class="pile-info"><span class="mini-label">灵印 · 点击落印</span><span class="pile-counts">牌堆 <b>' + battle.deck.length + '</b><i>·</i>弃牌 <b>' + battle.discard.length + '</b>' + (limit > C.HAND_SIZE ? '<i>·</i>手牌上限 <b>' + limit + '</b>' : '') + '</span></div>' +
        '<div class="hand-tools">' +
          '<button type="button" class="btn btn-text btn-hint" data-action="hint" title="求签：让天机给出一条最短推演路径 (H)" aria-label="求签：提示下一步" aria-keyshortcuts="H">求签<span class="kbd" aria-hidden="true">H</span></button>' +
          '<button type="button" class="btn btn-text" data-action="openTable" title="查看一步推演表 (T)" aria-label="打开天机盘">天机盘<span class="kbd" aria-hidden="true">T</span></button>' +
          '<button type="button" class="btn btn-text tool-codex" data-action="codex" data-tab="' + realm.structureId + '" title="查看道典 (D)" aria-label="打开本境道典">道典<span class="kbd" aria-hidden="true">D</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="hand-row">' +
        '<button type="button" class="btn btn-secondary btn-undo" data-action="undo" aria-label="撤回上一枚灵印" aria-keyshortcuts="U"' + (battle.undo.length && playable ? '' : ' disabled') + '>撤回<span class="kbd" aria-hidden="true">U</span></button>' +
        '<div class="hand" id="hand" role="group" aria-label="灵印手牌">' + (cards || '<span class="trail-empty">手牌已尽，可结束回合。</span>') + '</div>' +
        '<button type="button" class="btn btn-primary btn-end" data-action="endTurn" aria-label="结束回合" aria-keyshortcuts="E"' + (playable ? '' : ' disabled') + '>结束回合<span class="kbd" aria-hidden="true">E</span></button>' +
      '</div>'
    );
  }

  /* ======================================================================
   *  战斗动作
   * ====================================================================== */

  function clearOverlayTimer() {
    if (state.overlayTimer) {
      window.clearTimeout(state.overlayTimer);
      state.overlayTimer = null;
    }
  }

  function defaultEventText(run) {
    if (!run) return '';
    if (run.stage === 'ascend') return '云雾聚拢，新的天阶正在展开……';
    const b = run.battle;
    if (!b) return '';
    if (run.realmIndex === 0 && run.encounterIndex === 0 && run.stats.proofs === 0) {
      return '让「当前」与「破绽」相同即可证道。点击一张灵印开始推演；不会就点「求签 <em>H</em>」。';
    }
    if (b.status === 'playing') return '第 <em>' + b.turn + '</em> 回合：让「当前」与「破绽」相合，即可证道。';
    if (b.status === 'won') return '敌手已破，道途又进一步。';
    if (b.status === 'lost') return '道心溃散……';
    return '';
  }

  function completionPunct(text) {
    if (!text) return '';
    const trimmed = text.replace(/\s+$/, '');
    if (/[。！？]$/.test(trimmed)) return trimmed;
    return trimmed + '。';
  }

  function eventTextFromEvents(events, run) {
    const realm = run ? E.realmOf(run) : null;
    let main = '';
    let extras = [];
    let hadAttack = false;
    let hadHit = false;

    events.forEach(function (ev) {
      switch (ev.type) {
        case 'play': {
          const meta = realm && realm.runeMeta[ev.runeId];
          if (!main) main = '落印「' + esc(meta ? meta.name : ev.runeId) + '」';
          break;
        }
        case 'hit': {
          hadHit = true;
          const notes = ev.notes && ev.notes.length ? '（' + ev.notes.map(esc).join('、') + '）' : '';
          main = (ev.combo >= 2 ? '<em>连证 ×' + ev.combo + '</em>！' : '<em>证道</em>！') + '造成 <em>' + ev.damage + '</em> 点伤害' + notes;
          extras = [];
          break;
        }
        case 'runeReturned': {
          const meta = realm && realm.runeMeta[ev.runeId];
          extras.push('「无极印」收回' + esc(meta ? meta.name : ev.runeId));
          break;
        }
        case 'draw': {
          const meta = realm && realm.runeMeta[ev.runeId];
          extras.push('「明心诀」抽到' + esc(meta ? meta.name : ev.runeId));
          break;
        }
        case 'target': {
          if (!hadHit && !hadAttack) main = '新的破绽已现，继续推演';
          break;
        }
        case 'heal': {
          if (ev.amount > 0) extras.push((ev.source === 'huichun' ? '长春诀 · ' : '') + '道心 +' + ev.amount);
          break;
        }
        case 'shield': {
          extras.push('护体罡气 +' + ev.amount);
          break;
        }
        case 'turnEnd': {
          main = ev.countdown > 0 ? '结束回合，劫数还剩 <em>' + ev.countdown + '</em>' : '结束回合，劫数已至';
          extras = [];
          break;
        }
        case 'enemyAttack': {
          hadAttack = true;
          const bits = [];
          if (ev.absorbed > 0) bits.push('护体抵消 ' + ev.absorbed + ' 点');
          if (ev.hpLost > 0) bits.push('道心 −' + ev.hpLost);
          if (!bits.length) bits.push('毫发无伤');
          main = '<strong>' + esc(ev.name) + '</strong> 来袭：' + bits.join('，') + (ev.notes && ev.notes.length ? '（' + ev.notes.map(esc).join('、') + '）' : '');
          extras = [];
          break;
        }
        case 'turnStart': {
          if (!hadAttack && !hadHit) main = '第 <em>' + ev.turn + '</em> 回合 · 劫数 <em>' + ev.countdown + '</em>，破绽已明';
          break;
        }
        case 'victory': {
          main = '证道功成，敌手已破';
          extras = [];
          break;
        }
        case 'reward': break;
        case 'defeat': {
          main = '道心溃散，此路暂断……';
          extras = [];
          break;
        }
        case 'undo': {
          main = '撤回上一枚灵印，重新推演';
          extras = [];
          break;
        }
        case 'ending': {
          main = '天阶至此而尽，飞升在即';
          extras = [];
          break;
        }
        case 'boon': {
          const boon = E.getBoon(ev.boonId);
          extras.push('悟得「' + esc(boon ? boon.name : '道悟') + '」');
          break;
        }
        case 'battleStart': break;
        default: break;
      }
    });

    let text = main;
    if (extras.length) {
      const base = main.replace(/[。！？]$/, '');
      text = (base ? base + ' · ' : '') + extras.join(' · ');
    }
    return completionPunct(text);
  }

  function scheduleStagePresentation(delay) {
    clearOverlayTimer();
    if (state.modal || !state.run) return;
    const wait = Math.max(0, delay || 0);
    const run = state.run;
    if (run.stage === 'battle') return;
    state.overlayTimer = window.setTimeout(function () {
      state.overlayTimer = null;
      if (state.modal) return;
      if (!state.run || state.run !== run) return;
      if (run.stage === 'reward') openRewardModal();
      else if (run.stage === 'ascend') openRealmIntro();
      else if (run.stage === 'defeat') openDefeatModal();
      else if (run.stage === 'ending') showEndingScreen();
    }, wait);
  }

  function afterAction(events, options) {
    const opts = options || {};
    if (!events || !events.length) return;
    state.eventText = opts.eventText != null ? opts.eventText : (eventTextFromEvents(events, state.run) || state.eventText);
    persistRun();
    refreshGame();
    animateEvents(events);
    playSoundsForEvents(events);
    scheduleStagePresentation(opts.overlayDelay != null ? opts.overlayDelay : 600);
    if (opts.focusAfter && !state.modal) {
      const el = $(opts.focusAfter);
      if (el) el.focus({ preventScroll: true });
    }
  }

  function playSoundsForEvents(events) {
    const hasEnding = events.some(function (e) { return e.type === 'ending'; });
    const hasAttack = events.some(function (e) { return e.type === 'enemyAttack'; });
    const hasHit = events.some(function (e) { return e.type === 'hit'; });
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === 'play') A.play('play', { step: 2 + ((ev.handIndex || 0) + i) % 7 });
      else if (ev.type === 'hit') A.play('hit', { combo: ev.combo });
      else if (ev.type === 'undo') A.play('undo');
      else if (ev.type === 'enemyAttack') A.play('attack');
      else if (ev.type === 'turnStart' && !hasAttack && !hasHit) A.play('turn');
      else if (ev.type === 'victory' && !hasEnding) A.play('victory');
      else if (ev.type === 'defeat') A.play('defeat');
    }
  }

  function doHint() {
    const run = state.run;
    if (!run || run.stage !== 'battle' || !run.battle || run.battle.status !== 'playing') return;
    const realm = E.realmOf(run);
    const path = E.hintPath(run);
    if (path === null) {
      state.eventText = '<strong>求签</strong>：「当前」已无法用剩余手牌抵达破绽。按「撤回 <em>U</em>」退回几步，或结束回合换一手新牌。';
    } else if (path.length === 0) {
      state.eventText = '<strong>求签</strong>：当前与破绽已经相同——再落一枚灵印就能证道。';
    } else if (path.length === 1) {
      const meta = realm.runeMeta[path[0]];
      state.eventText = '<strong>求签</strong>：只差一步！打出「' + esc(meta.name) + '」（' + esc(meta.effect) + '），即可证道。';
    } else {
      const names = path.map(function (id) {
        const meta = realm.runeMeta[id];
        return '「' + esc(meta ? meta.name : id) + '」';
      }).join(' → ');
      state.eventText = '<strong>求签</strong>：依次打出 ' + names + '（共 ' + path.length + ' 张），即可证道。';
    }
    refreshGame();
    const targetBox = $('.target-box');
    if (targetBox) addTransientClass(targetBox, 'is-new', 760);
    A.play('ui');
  }

  function doPlay(index, viaKeyboard) {
    const run = state.run;
    if (!run || run.stage !== 'battle' || !run.battle || run.battle.status !== 'playing') {
      A.play('deny');
      return;
    }
    if (!Number.isInteger(index) || index < 0 || index >= run.battle.hand.length) {
      A.play('deny');
      return;
    }
    const events = E.playCard(run, index);
    if (!events.length) return;
    const hasHit = events.some(function (e) { return e.type === 'hit'; });
    const handLeft = run.battle ? run.battle.hand.length : 0;
    const focusAfter = viaKeyboard ? (handLeft > 0 ? '.rune-card[data-index="' + Math.min(index, handLeft - 1) + '"]' : '[data-action="endTurn"]') : null;
    afterAction(events, { focusAfter: hasHit ? null : focusAfter, overlayDelay: 640 });
  }

  function doUndo(viaKeyboard) {
    const run = state.run;
    if (!run || run.stage !== 'battle' || !run.battle || run.battle.status !== 'playing') return;
    const events = E.undo(run);
    if (!events.length) { A.play('deny'); return; }
    afterAction(events, {
      eventText: '撤回上一枚灵印，重新推演。',
      overlayDelay: 0,
      focusAfter: viaKeyboard ? (run.battle.hand.length ? '.rune-card[data-index="0"]' : '[data-action="endTurn"]') : null
    });
  }

  function doEndTurn(force, viaKeyboard) {
    const run = state.run;
    if (!run || run.stage !== 'battle' || !run.battle || run.battle.status !== 'playing') return;
    if (!force && E.canStillReach(run)) {
      openConfirmEndTurn();
      return;
    }
    const events = E.endTurn(run);
    if (!events.length) return;
    afterAction(events, {
      overlayDelay: 700,
      focusAfter: viaKeyboard && run.battle && run.battle.status === 'playing' ? '.rune-card[data-index="0"]' : null
    });
  }

  function confirmEndTurn() {
    closeModal({ restoreFocus: false });
    doEndTurn(true, false);
  }

  function doEnterRealm() {
    const run = state.run;
    if (!run || run.stage !== 'ascend') return;
    clearOverlayTimer();
    const events = E.enterRealm(run);
    if (!events.length) return;
    closeModal({ restoreFocus: false });
    state.eventText = defaultEventText(run);
    persistRun();
    refreshGame();
    window.scrollTo(0, 0);
    A.play('ui');
    const hand = document.getElementById('hand');
    if (hand) {
      hand.classList.remove('is-dealing');
      void hand.offsetWidth;
      hand.classList.add('is-dealing');
    }
  }

  function doChooseBoon(boonId) {
    const run = state.run;
    if (!run || run.stage !== 'reward') return;
    const events = E.claimBoon(run, boonId);
    if (!events.length) return;
    clearOverlayTimer();
    closeModal({ restoreFocus: false });
    const boon = E.getBoon(boonId);
    if (run.stage === 'ascend') {
      persistRun();
      refreshGame();
      openRealmIntro();
    } else if (run.stage === 'ending') {
      persistRun();
      refreshGame();
      showEndingScreen();
    } else {
      state.eventText = defaultEventText(run);
      persistRun();
      refreshGame();
      window.scrollTo(0, 0);
      const hand = document.getElementById('hand');
      if (hand) {
        hand.classList.remove('is-dealing');
        void hand.offsetWidth;
        hand.classList.add('is-dealing');
      }
      if (boon) A.play('ui');
    }
  }

  /* ======================================================================
   *  弹窗：打开、关闭与焦点
   * ====================================================================== */

  function setModal(config) {
    if (!state.modal) {
      const active = document.activeElement;
      state.lastFocus = active && active !== document.body ? active : null;
    }
    state.modal = config;
    paintModal();
  }

  function openModal(config) {
    clearOverlayTimer();
    setModal(config);
  }

  function closeModal(options) {
    const opts = options || {};
    if (!state.modal) return;
    state.modal = null;
    modalRoot.innerHTML = '';
    document.body.classList.remove('has-modal');
    const app = document.getElementById('app');
    if (app) app.inert = false;
    if (opts.restoreFocus !== false) {
      if (state.lastFocus && state.lastFocus.isConnected) state.lastFocus.focus({ preventScroll: true });
      else if (document.body) document.body.focus({ preventScroll: true });
      state.lastFocus = null;
    }
    if (opts.resume) scheduleStagePresentation(0);
  }

  function paintModal() {
    if (!state.modal) {
      modalRoot.innerHTML = '';
      document.body.classList.remove('has-modal');
      const app = document.getElementById('app');
      if (app) app.inert = false;
      return;
    }
    let html = '';
    switch (state.modal.type) {
      case 'realm': html = realmModalHtml(); break;
      case 'reward': html = rewardModalHtml(); break;
      case 'codex': html = codexModalHtml(); break;
      case 'table': html = tableModalHtml(); break;
      case 'home': html = homeModalHtml(); break;
      case 'confirmRestart': html = confirmRestartModalHtml(); break;
      case 'confirmEndTurn': html = confirmEndTurnModalHtml(); break;
      case 'ownedBoons': html = ownedBoonsModalHtml(); break;
      case 'defeat': html = defeatModalHtml(); break;
      default: html = '';
    }
    modalRoot.innerHTML = html;
    document.body.classList.add('has-modal');
    const app = document.getElementById('app');
    if (app) app.inert = true;
    window.requestAnimationFrame(function () {
      const root = modalRoot.querySelector('.modal');
      if (!root) return;
      let target = null;
      if (state.modal && state.modal.type === 'codex') target = root.querySelector('.tab.is-active');
      if (!target) target = root.querySelector('[data-autofocus]');
      if (!target) target = root.querySelector('.modal-body button:not([disabled])');
      if (!target) target = root.querySelector('button:not([disabled])');
      if (target) target.focus({ preventScroll: true });
    });
  }

  function modalShell(config) {
    const size = config.size ? ' ' + config.size : '';
    const style = config.accentRgb ? ' style="--realm-accent:' + config.accent + ';--realm-accent-rgb:' + config.accentRgb + '"' : '';
    const layerClass = config.layerClass ? ' ' + config.layerClass : '';
    const closeBtn = config.closable === false ? '' : '<button type="button" class="modal-close" data-action="closeModal" aria-label="关闭弹窗">×</button>';
    return (
      '<div class="modal-layer' + layerClass + '" data-layer="1">' +
        '<div class="modal' + size + '" role="dialog" aria-modal="true" aria-labelledby="modalTitle" data-modal-type="' + esc(config.type || '') + '"' + style + '>' +
          '<div class="modal-head"><div class="modal-head-main">' +
            (config.eyebrow ? '<p class="modal-eyebrow">' + config.eyebrow + '</p>' : '') +
            '<h2 class="modal-title" id="modalTitle">' + config.title + '</h2>' +
            (config.sub ? '<p class="modal-sub">' + config.sub + '</p>' : '') +
          '</div>' + closeBtn + '</div>' +
          '<div class="modal-body">' + config.body + '</div>' +
          (config.foot ? '<div class="modal-foot">' + config.foot + '</div>' : '') +
        '</div>' +
      '</div>'
    );
  }

  function realmModalHtml() {
    const run = state.run;
    if (!run) return '';
    const realm = E.realmOf(run);
    const isFirst = realm.order === 0;
    const counts = {};
    realm.deck.forEach(function (id) { counts[id] = (counts[id] || 0) + 1; });
    const seen = {};
    const runeRow = realm.deck.filter(function (id) {
      if (seen[id]) return false;
      seen[id] = true;
      return true;
    }).map(function (id) {
      const meta = realm.runeMeta[id];
      return '<span class="rune-preview tone-' + meta.tone + '"><b>' + esc(meta.short) + '</b><em>' + esc(meta.name) + '</em>' + esc(meta.effect) + ' · ×' + counts[id] + '</span>';
    }).join('');

    const quick = isFirst ? (
      '<div class="quick-rules">' +
        '<div class="quick-rules-title">初次推演 · 只需记住三件事</div>' +
        '<div class="quick-steps">' +
          '<div class="quick-step"><span>壹</span><div><b>看破绽</b><p>右侧发光的阵象就是敌人命门；让「当前」变得与它相同。</p></div></div>' +
          '<div class="quick-step"><span>贰</span><div><b>落灵印</b><p>点击手牌，按本境法则改变「当前」；相等就证道！不相等可按「撤回 U」重来，不丢牌。</p></div></div>' +
          '<div class="quick-step"><span>叁</span><div><b>连连证</b><p>每证道一次，本回合下一击基础伤害 +1。尽量多连几次，再按「结束回合 E」。</p></div></div>' +
        '</div>' +
        '<p class="quick-foot">手牌用尽或想收手时，点「结束回合」：每结束一回合，劫数 −1；归零时敌人出手。遇到不懂的，随时点手牌上方的「求签 H」，天机会给出一条最短推演路径。</p>' +
      '</div>'
    ) : '';

    const body = (
      '<div class="realm-intro-top">' +
        '<div class="realm-medallion" aria-hidden="true"><b>' + esc(realm.symbol) + '</b><small>' + esc(realm.shortMath) + '</small></div>' +
        '<div class="realm-intro-lead">' +
          '<h3 class="realm-heading">' + esc(realm.name) + '<span>' + esc(realm.symbol) + '</span></h3>' +
          '<div class="realm-chips"><span class="pill">' + esc(realm.structureName) + '</span><span class="pill soft">' + esc(realm.rank) + '</span><span class="pill soft">守关与道主 · 共两战</span></div>' +
          '<p class="realm-story">' + esc(realm.intro) + '</p>' +
        '</div>' +
      '</div>' +
      '<blockquote class="realm-epigraph">' + esc(realm.epigraph) + '</blockquote>' +
      '<div class="realm-law-card">' +
        '<h3>' + esc(realm.mathTitle) + '</h3>' +
        '<p>' + esc(realm.mathNote) + '</p>' +
        '<ul class="realm-law-list">' + realm.mathBullets.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') + '</ul>' +
      '</div>' +
      '<div class="realm-rune-showcase"><span class="mini-label">本境灵印 · 共 ' + realm.deck.length + ' 张</span><div class="rune-showcase-row">' + runeRow + '</div></div>' +
      quick
    );

    return modalShell({
      type: 'realm',
      size: 'realm-intro',
      accent: realm.accent,
      accentRgb: realm.accentRgb,
      eyebrow: '群玉山 · 天阶',
      title: esc(realm.rank) + ' · ' + esc(realm.realm),
      body: body,
      foot: '<span class="foot-note">' + (isFirst ? '入门试炼 · 落印即自动存档 · 随时可点「求签」' : '进境后自动存档 · 全新法则与灵印 · 随时可点「求签」') + '</span>' +
        '<button type="button" class="btn btn-primary btn-lg" data-action="enterRealm" data-autofocus>' + (isFirst ? '开始试炼' : '入此境') + '</button>',
      closable: false
    });
  }

  function openRealmIntro() {
    const run = state.run;
    if (!run || run.stage !== 'ascend') return;
    clearOverlayTimer();
    const realm = E.realmOf(run);
    setModal({ type: 'realm', realmId: realm.structureId, closable: false });
    A.play('ascend');
  }

  function rewardModalHtml() {
    const run = state.run;
    if (!run || run.stage !== 'reward') return '';
    const realm = E.realmOf(run);
    const enc = E.encounterOf(run);
    const battle = run.battle;
    const choices = run.rewardChoices || [];
    const cards = choices.map(function (id) {
      const b = E.getBoon(id);
      if (!b) return '';
      return (
        '<button type="button" class="boon-card tone-' + b.tone + '" data-action="chooseBoon" data-boon="' + esc(b.id) + '"' + (id === choices[0] ? ' data-autofocus' : '') + ' aria-label="选择道悟：' + esc(b.name) + '。' + esc(b.desc) + '">' +
          '<span class="boon-card-top"><span class="boon-seal large tone-' + b.tone + '" aria-hidden="true">' + esc(b.glyph) + '</span><span class="boon-card-tag">道悟</span></span>' +
          '<span class="boon-card-name">' + esc(b.name) + '</span>' +
          '<span class="boon-card-desc">' + esc(b.desc) + '</span>' +
          '<span class="boon-card-flavor">「' + esc(b.flavor) + '」</span>' +
          '<span class="boon-card-pick">悟此道</span>' +
        '</button>'
      );
    }).join('');

    const summary = (
      '<div class="reward-summary">' +
        '<span class="reward-stat">已破 · <b>' + esc(enc ? enc.name : '敌手') + '</b></span>' +
        '<span class="reward-stat">战斗用时 · <b>' + (battle ? battle.turn : 1) + '</b> 回合</span>' +
        '<span class="reward-stat">道悟 · <b>' + run.boons.length + '</b> 枚</span>' +
        '<span class="reward-heal">' + (battle && battle.healAfter ? '道心回复 <b>+' + battle.healAfter + '</b> · ' : '道心已满 · ') + '当前 ' + run.hp + ' / ' + run.maxHp + '</span>' +
      '</div>'
    );

    return modalShell({
      type: 'reward',
      size: 'reward',
      layerClass: 'is-reward',
      accent: realm.accent,
      accentRgb: realm.accentRgb,
      eyebrow: '证道 · 破境',
      title: '择一「道悟」',
      sub: '道悟各有其性，三选其一，陪你走完余下的天阶。',
      body: summary + '<p class="reward-prompt">败者已散，前路犹长。将哪一道感悟收入道心？</p><div class="boon-grid">' + cards + '</div>',
      closable: false
    });
  }

  function openRewardModal() {
    const run = state.run;
    if (!run || run.stage !== 'reward') return;
    clearOverlayTimer();
    if (state.modal) closeModal({ restoreFocus: false });
    setModal({ type: 'reward', closable: false });
    A.play('reward');
  }

  function openDefeatModal() {
    const run = state.run;
    if (!run || run.stage !== 'defeat') return;
    clearOverlayTimer();
    if (state.modal) closeModal({ restoreFocus: false });
    setModal({ type: 'defeat', closable: false });
  }

  function defeatModalHtml() {
    const run = state.run;
    if (!run) return '';
    const realm = E.realmOf(run);
    const body = (
      '<div class="defeat-box">' +
        '<div class="defeat-mark" aria-hidden="true">散</div>' +
        '<p class="defeat-text">' + esc(C.defeat.text) + '</p>' +
        '<div class="defeat-stats">' +
          '<span>止步 <b>' + esc(realm.rank + ' · ' + realm.realm) + '</b></span>' +
          '<span>已破 <b>' + run.stats.battlesWon + '</b> 战</span>' +
          '<span>证道 <b>' + run.stats.proofs + '</b> 次</span>' +
          '<span>最高连证 <b>×' + run.stats.maxCombo + '</b></span>' +
        '</div>' +
      '</div>'
    );
    return modalShell({
      type: 'defeat',
      size: 'medium',
      eyebrow: '仙途暂歇',
      title: '道心溃散',
      body: body,
      foot: '<span class="foot-note">莫问前路几何，只问此心可曾推演。</span>' +
        '<button type="button" class="btn btn-secondary" data-action="goHome">返回山门</button>' +
        '<button type="button" class="btn btn-primary" data-action="defeatAgain" data-autofocus>重入轮回</button>',
      closable: false
    });
  }

  function homeModalHtml() {
    const run = state.run;
    const body = (
      '<div class="menu-list">' +
        '<button type="button" class="btn btn-primary" data-action="closeModal" data-autofocus>继续推演</button>' +
        '<button type="button" class="btn btn-secondary" data-action="goHome">回到山门（保留进度）</button>' +
        '<button type="button" class="btn btn-ghost" data-action="askRestart">放弃本局，重新开始</button>' +
      '</div>' +
      '<p class="menu-note">' + (run ? '当前：' + esc(describeSave(run)) + '。' : '') + '每次落印、撤回、结束回合与择道悟后，进度都会自动存入本机浏览器。回到山门或关闭页面后，都可在标题页「续写仙途」。</p>'
    );
    return modalShell({
      type: 'home',
      eyebrow: '暂别天阶',
      title: '且停一停',
      sub: '云海无声，天阶仍在。',
      body: body,
      closable: true
    });
  }

  function confirmRestartModalHtml() {
    const saved = state.run && state.run.stage !== 'ending' && state.run.stage !== 'defeat' ? state.run : loadSavedRun();
    const info = saved ? describeSave(saved) : '';
    const body = (
      '<p class="confirm-text">重入轮回会生成一段全新的仙途，并覆盖当前未竟的进度。</p>' +
      (info ? '<p class="confirm-info">将被覆盖：<b>' + esc(info) + '</b></p>' : '') +
      '<p class="confirm-sub">没有关系，群玉山从不拒绝再来一次的人。</p>'
    );
    return modalShell({
      type: 'confirmRestart',
      eyebrow: '轮回 · 重新开始',
      title: '重入轮回？',
      body: body,
      foot: '<button type="button" class="btn btn-secondary" data-action="closeModal" data-autofocus>继续此局</button>' +
        '<button type="button" class="btn btn-primary" data-action="confirmRestartGo">仍然重入</button>',
      closable: true
    });
  }

  function openConfirmRestart(run) {
    void run;
    openModal({ type: 'confirmRestart', closable: true });
  }

  function confirmEndTurnModalHtml() {
    const run = state.run;
    const targetLabel = run && run.battle ? V.stateLabel(E.realmOf(run), run.battle.target) : '';
    const body = (
      '<p class="confirm-text">当前破绽「<b>' + esc(targetLabel) + '</b>」仍可用手牌抵达——连证正当时。</p>' +
      '<p class="confirm-sub">此刻结束回合，劫数会再进 1 格；手牌也会被弃掉，无法再撤回。</p>'
    );
    return modalShell({
      type: 'confirmEndTurn',
      eyebrow: '回合 · 推演未尽',
      title: '仍可继续证道',
      body: body,
      foot: '<button type="button" class="btn btn-primary" data-action="closeModal" data-autofocus>继续推演</button>' +
        '<button type="button" class="btn btn-secondary" data-action="confirmEndTurn">仍要结束回合</button>',
      closable: true
    });
  }

  function openConfirmEndTurn() {
    openModal({ type: 'confirmEndTurn', closable: true });
  }

  function ownedBoonsModalHtml() {
    const run = state.run;
    const owned = run ? run.boons : [];
    let body;
    if (!owned.length) {
      body = '<p class="reward-prompt">你尚未悟得道悟。每场战斗胜利后，可从三张道悟中择一收入道心。</p>';
    } else {
      body = '<div class="owned-boon-grid">' + owned.map(function (id) {
        const b = E.getBoon(id);
        if (!b) return '';
        return '<div class="library-boon is-owned tone-' + b.tone + '">' + sealForBoon(b) +
          '<div class="library-boon-copy"><div class="library-boon-name">' + esc(b.name) + '<span class="owned-mark">已悟</span></div>' +
          '<p class="library-boon-desc">' + esc(b.desc) + '</p><p class="library-boon-flavor">「' + esc(b.flavor) + '」</p></div></div>';
      }).join('') + '</div>';
    }
    return modalShell({
      type: 'ownedBoons',
      eyebrow: '修行 · 道悟',
      title: '已悟道悟',
      sub: owned.length ? '共 ' + owned.length + ' 枚 · 更多道悟可在道典的「道悟图鉴」中翻阅。' : '',
      body: body,
      foot: '<button type="button" class="btn btn-secondary" data-action="closeModal" data-autofocus>合上</button>',
      closable: true
    });
  }

  function openOwnedBoons() {
    openModal({ type: 'ownedBoons', closable: true });
  }

  /* ======================================================================
   *  道典
   * ====================================================================== */

  const CODEX_TABS = [
    { id: 'guide', label: '修行须知' },
    { id: 'z6', label: '引气 · 六合轮' },
    { id: 'v4', label: '筑基 · 四象爻' },
    { id: 'd3', label: '金丹 · 三才阵' },
    { id: 'd4', label: '元婴 · 四方印' },
    { id: 'f5', label: '化神 · 混元域' },
    { id: 'boons', label: '道悟图鉴' }
  ];

  function codexGuideHtml() {
    const steps = C.rules.map(function (r) {
      return '<div class="guide-step"><span class="guide-num" aria-hidden="true">' + esc(r.step) + '</span><div><h3>' + esc(r.title) + '</h3><p>' + esc(r.text) + '</p></div></div>';
    }).join('');
    const notes = (
      '<div class="guide-notes">' +
        '<div class="note-card"><b>快捷操作</b><p><kbd>1</kbd>–<kbd>6</kbd> 打出对应手牌 · <kbd>U</kbd> 撤回 · <kbd>E</kbd> 结束回合 · <kbd>H</kbd> 求签 · <kbd>T</kbd> 天机盘 · <kbd>D</kbd> 道典 · <kbd>M</kbd> 音效</p></div>' +
        '<div class="note-card"><b>连证伤害</b><p>本回合第 1 次证道造成 2 点伤害，第 2 次 3 点，第 3 次 4 点……以此类推。结束回合后连证数归零。</p></div>' +
        '<div class="note-card"><b>卡住了？求签</b><p>随时按 <kbd>H</kbd> 或点手牌上方的「求签」，天机用最短路径告诉你接下来该打哪些灵印。</p></div>' +
      '</div>'
    );
    const aside = '<p class="table-foot-note">群、环、域，都是代数学研究「结构」的方式。你在游戏里用的是五种极小的有限结构：每种只有 4 到 8 个阵象，却足以尝到循环、非交换、分配律与同构的滋味。</p>';
    const cheat = '<div class="guide-cheat"><span class="guide-cheat-mark">口诀</span><p>看破绽 → 点灵印 → <b>当前 = 破绽</b> 即证道；连证越多，伤害越高；劫数归零前击败敌人。每次落印都会自动存档。</p></div>';
    return cheat + steps + notes + aside;
  }

  function codexRealmHtml(realm, run) {
    const counts = {};
    realm.deck.forEach(function (id) { counts[id] = (counts[id] || 0) + 1; });
    const seen = {};
    const runeRows = realm.deck.filter(function (id) {
      if (seen[id]) return false;
      seen[id] = true;
      return true;
    }).map(function (id) {
      const meta = realm.runeMeta[id];
      return (
        '<div class="codex-rune tone-' + meta.tone + '">' +
          '<span class="mini-orb" aria-hidden="true">' + esc(meta.short) + '</span>' +
          '<div class="codex-rune-copy"><b>' + esc(meta.name) + ' <small>' + esc(meta.glyph) + ' · ×' + counts[id] + ' 张</small></b><p>' + esc(meta.effect) + '</p></div>' +
        '</div>'
      );
    }).join('');

    const enemies = realm.encounters.map(function (e) {
      return '<span><b>' + esc(e.name) + '</b>（' + esc(e.role) + '）· 劫身 ' + e.hp + ' · ' + esc(e.attackName) + ' ' + e.attack + ' 伤害 / 每 ' + e.interval + ' 回合</span>';
    }).join('');

    const body = (
      '<div class="codex-realm-head">' +
        '<div class="codex-symbol" aria-hidden="true">' + esc(realm.symbol) + '</div>' +
        '<div><p class="codex-rank">' + esc(realm.rank) + ' · ' + esc(realm.realm) + '</p><h3>' + esc(realm.mathTitle) + '</h3><p class="codex-struct">' + esc(realm.structureName) + ' · ' + esc(realm.shortMath) + '</p></div>' +
      '</div>' +
      '<p class="codex-math">' + esc(realm.mathNote) + '</p>' +
      '<ul class="math-chips">' + realm.mathBullets.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') + '</ul>' +
      '<div class="codex-callout"><b>修行注解</b><p>' + esc(realm.cultivationNote) + '</p></div>' +
      '<h4 class="codex-subtitle">灵印释义</h4><div class="codex-rune-grid">' + runeRows + '</div>' +
      '<h4 class="codex-subtitle">本境敌手</h4><div class="codex-enemy-row">' + enemies + '</div>'
    );
    return '<div class="codex-realm" style="--realm-accent:' + realm.accent + ';--realm-accent-rgb:' + realm.accentRgb + '">' + body + '</div>';
  }

  function codexBoonLibraryHtml(run) {
    const owned = {};
    if (run) run.boons.forEach(function (id) { owned[id] = true; });
    const items = C.boons.map(function (b) {
      return (
        '<div class="library-boon tone-' + b.tone + (owned[b.id] ? ' is-owned' : '') + '">' + sealForBoon(b) +
          '<div class="library-boon-copy"><div class="library-boon-name">' + esc(b.name) +
            (owned[b.id] ? '<span class="owned-mark">已悟</span>' : '') +
            (!b.pool ? '<span class="fallback-mark">补位道悟</span>' : '') +
          '</div><p class="library-boon-desc">' + esc(b.desc) + '</p><p class="library-boon-flavor">「' + esc(b.flavor) + '」</p></div>' +
        '</div>'
      );
    }).join('');
    const head = '<p class="table-foot-note">每次战斗胜利后，从三张未悟的道悟中择一；同一道悟不会重复出现。若可选道悟耗尽，则由「洗髓丹」补位。</p>';
    return head + '<div class="boon-library">' + items + '</div>';
  }

  function codexModalHtml() {
    const tab = state.modal && state.modal.tab ? state.modal.tab : 'guide';
    const validTab = CODEX_TABS.some(function (t) { return t.id === tab; }) ? tab : 'guide';
    const tabs = CODEX_TABS.map(function (t) {
      return '<button type="button" class="tab' + (t.id === validTab ? ' is-active' : '') + '" role="tab" aria-selected="' + (t.id === validTab ? 'true' : 'false') + '" data-action="codexTab" data-tab="' + t.id + '">' + esc(t.label) + '</button>';
    }).join('');

    let panel;
    let style = '';
    if (validTab === 'guide') panel = codexGuideHtml();
    else if (validTab === 'boons') panel = codexBoonLibraryHtml(state.run);
    else {
      const realm = C.realms.find(function (r) { return r.structureId === validTab; });
      panel = realm ? codexRealmHtml(realm, state.run) : '';
      if (realm) style = ' style="--realm-accent:' + realm.accent + ';--realm-accent-rgb:' + realm.accentRgb + '"';
    }

    const body = '<div class="tabs" role="tablist" aria-label="道典目录">' + tabs + '</div><div class="tab-panel"' + style + '>' + panel + '</div>';
    return modalShell({
      type: 'codex',
      size: 'wide',
      eyebrow: '群玉山 · 藏经阁',
      title: '群玉道典',
      sub: '代数不是要背的公式，而是可以亲手推演的结构。选一页翻翻看。',
      body: body,
      closable: true
    });
  }

  function openCodex(tab) {
    const allowed = CODEX_TABS.some(function (t) { return t.id === tab; });
    openModal({ type: 'codex', tab: allowed ? tab : 'guide', closable: true });
  }

  function switchCodexTab(tab) {
    if (!state.modal || state.modal.type !== 'codex') return;
    const allowed = CODEX_TABS.some(function (t) { return t.id === tab; });
    if (!allowed) return;
    state.modal.tab = tab;
    paintModal();
    const active = $('.tab.is-active');
    if (active) active.focus({ preventScroll: true });
    A.play('ui');
  }

  /* ======================================================================
   *  天机盘：一步推演表
   * ====================================================================== */

  function tableModalHtml() {
    const run = state.run;
    if (!run || !run.battle) return '';
    const realm = E.realmOf(run);
    const battle = run.battle;
    const st = S.getStructure(battle.structureId);
    const columns = [];
    const seen = {};
    realm.deck.forEach(function (id) {
      if (!seen[id]) { seen[id] = true; columns.push(id); }
    });
    const numericDisplay = battle.structureId === 'z6' || battle.structureId === 'f5';
    const currentKey = st.key(battle.current);
    const targetKey = st.key(battle.target);

    const colHeads = columns.map(function (id) {
      const meta = realm.runeMeta[id];
      return '<th scope="col"><div class="table-col-inner"><span class="table-rune-glyph tone-' + meta.tone + '">' + esc(meta.short) + '</span><span class="table-col-name">' + esc(meta.name) + '</span></div></th>';
    }).join('');

    const rows = st.elements.map(function (stateValue) {
      const rowKey = st.key(stateValue);
      const isCurrent = rowKey === currentKey;
      let rowHead;
      if (numericDisplay) {
        rowHead = '<span class="row-state-inner"><span class="row-num">' + stateValue + '</span></span>';
      } else {
        rowHead = '<span class="row-state-inner">' + V.renderStateViz(realm, stateValue, { mini: true }) + '<span>' + esc(V.shortStateLabel(realm, stateValue)) + '</span></span>';
      }
      const cells = columns.map(function (id) {
        const next = S.applyRune(battle.structureId, stateValue, id);
        const nextLabel = V.stateLabel(realm, next);
        const hit = st.key(next) === targetKey;
        const inner = numericDisplay
          ? '<span class="cell-number' + (hit ? ' hit' : '') + '">' + next + '</span>'
          : V.renderStateViz(realm, next, { mini: true });
        return '<td class="' + (hit ? 'is-hit' : '') + '"><div class="cell-result" title="' + esc(nextLabel) + '" aria-label="结果：' + esc(nextLabel) + '">' + inner + '</div></td>';
      }).join('');
      return '<tr class="' + (isCurrent ? 'is-current' : '') + '"><th scope="row">' + rowHead + (isCurrent ? '<span class="row-tag">当前</span>' : '') + '</th>' + cells + '</tr>';
    }).join('');

    const body = (
      '<div class="table-legend">' +
        '<span><i class="sample-row"></i>青框行：当前阵象</span>' +
        '<span><i class="sample-hit"></i>金框格：一步即可证道</span>' +
        '<span>行 = 阵象 · 列 = 落下一枚灵印</span>' +
      '</div>' +
      '<div class="table-scroll"><table class="rune-table" aria-label="' + esc(realm.realm + realm.name + ' 灵印推演表') + '">' +
        '<thead><tr><th scope="col" class="corner-col">当前阵象 ＼ 灵印</th>' + colHeads + '</tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
      '</table></div>' +
      '<p class="table-foot-note">此表展示的是「从某个阵象出发，打出某一种灵印后得到的阵象」。实际出牌仍须消耗手牌中的对应灵印；表只算一步，多步连证还要靠你继续推演。</p>'
    );

    return modalShell({
      type: 'table',
      size: 'wide',
      accent: realm.accent,
      accentRgb: realm.accentRgb,
      eyebrow: '推演 · 一步之遥',
      title: '天机盘',
      sub: esc(realm.realm) + ' · ' + esc(realm.name) + ' — ' + esc(realm.structureName) + '。横看落印后的结果，金框处便是当下破绽。',
      body: body,
      foot: '<button type="button" class="btn btn-secondary" data-action="closeModal" data-autofocus>合上天机盘</button>',
      closable: true
    });
  }

  function openTableModal() {
    const run = state.run;
    if (!run || !run.battle) return;
    openModal({ type: 'table', closable: true });
  }

  /* ======================================================================
   *  音效与菜单
   * ====================================================================== */

  function toggleSound() {
    state.sound = !state.sound;
    A.setEnabled(state.sound);
    writeLS(SOUND_KEY, state.sound);
    if (state.sound) A.play('ui');
    toast(state.sound ? '音效已开启' : '音效已关闭', 1300);
    if (state.screen === 'game') renderGame();
  }

  function openHome() {
    if (!state.run) return;
    openModal({ type: 'home', closable: true });
  }

  /* ======================================================================
   *  飞升结局
   * ====================================================================== */

  function showEndingScreen() {
    clearOverlayTimer();
    if (state.modal) closeModal({ restoreFocus: false });
    const run = state.run;
    if (!run) return;
    if (run.stage !== 'ending') return;
    state.screen = 'ending';
    window.scrollTo(0, 0);
    renderScreen();
    A.play('ending');
  }

  function renderEnding() {
    const run = state.run;
    if (!run) { applyScreen('title'); renderTitle(); return; }
    const realm = E.realmOf(run);
    const ending = run.ending || E.buildEnding(run);
    const boonChips = run.boons.map(function (id) {
      const b = E.getBoon(id);
      if (!b) return '';
      return '<span class="boon-chip tone-' + b.tone + '">' + sealForBoon(b) + esc(b.name) + '</span>';
    }).join('');

    endingContent.innerHTML = (
      '<div class="ending-shell">' +
        '<header class="ending-head">' +
          '<p class="eyebrow"><span>天阶尽处</span><i></i><span>飞升</span></p>' +
          '<h1 class="ending-title" id="ending-title">飞升</h1>' +
          '<p class="ending-sub">群玉山巅 · 天光破晓</p>' +
        '</header>' +
        '<div class="ending-grid">' +
          '<article class="ending-scroll panel">' +
            '<div class="ending-narrative">' + C.ending.paragraphs.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '</div>' +
            '<div class="ending-grade">' +
              '<div class="ending-seal" aria-label="道果 ' + esc(ending.seal) + '"><small>道果</small><b>' + esc(ending.seal) + '</b></div>' +
              '<div class="ending-verdict"><h2>' + esc(ending.title) + '</h2><p>' + esc(ending.line) + '</p><div class="ending-score">道果评分 <b>' + ending.score + '</b></div></div>' +
            '</div>' +
          '</article>' +
          '<aside class="ending-stats panel">' +
            '<h2>仙途录</h2>' +
            '<p class="stat-lead">天机种子 ' + esc(run.seed) + '</p>' +
            '<div class="ending-stat-grid">' +
              '<div class="ending-stat"><span>抵达境界</span><b>' + esc(realm.rank) + ' · ' + esc(realm.realm) + '</b></div>' +
              '<div class="ending-stat"><span>剩余道心</span><b>' + run.hp + '<small>/ ' + run.maxHp + '</small></b></div>' +
              '<div class="ending-stat"><span>证道次数</span><b>' + run.stats.proofs + '<small>次</small></b></div>' +
              '<div class="ending-stat"><span>最高连证</span><b>×' + run.stats.maxCombo + '</b></div>' +
              '<div class="ending-stat"><span>历时</span><b>' + run.stats.turns + '<small>回合</small></b></div>' +
              '<div class="ending-stat"><span>所悟道悟</span><b>' + run.boons.length + '<small>枚</small></b></div>' +
            '</div>' +
            '<div class="ending-boons">' +
              '<div class="ending-boons-label"><span>道悟</span><span>' + (run.boons.length ? '此行所得' : '两袖清风') + '</span></div>' +
              '<div class="ending-boon-list">' + (boonChips || '<span class="trail-empty">未悟道悟，唯凭本心。</span>') + '</div>' +
            '</div>' +
            '<div class="ending-actions">' +
              '<button type="button" class="btn btn-primary" data-action="endingAgain">再入轮回</button>' +
              '<button type="button" class="btn btn-secondary" data-action="endingHome">返回山门</button>' +
              '<button type="button" class="btn btn-ghost ending-copy" data-action="copyReport">复制仙途战报</button>' +
            '</div>' +
          '</aside>' +
        '</div>' +
      '</div>'
    );
  }

  function endingReportText(run) {
    const realm = E.realmOf(run);
    const ending = run.ending || E.buildEnding(run);
    const names = run.boons.map(function (id) { const b = E.getBoon(id); return b ? b.name : id; }).join('、') || '无';
    return [
      '《群玉仙途》仙途战报',
      '道果：' + ending.title + '（' + ending.seal + '） · ' + ending.score + ' 分',
      '境界：' + realm.rank + ' · ' + realm.realm + ' · ' + realm.name,
      '道心：' + run.hp + ' / ' + run.maxHp,
      '证道：' + run.stats.proofs + ' 次 · 最高连证 ×' + run.stats.maxCombo + ' · 历时 ' + run.stats.turns + ' 回合',
      '道悟：' + names,
      '天机种子：' + run.seed,
      '—— 以算入道，见万物之结构。'
    ].join('\n');
  }

  function copyReport() {
    const run = state.run;
    if (!run) return;
    const text = endingReportText(run);
    const fallbackCopy = function () {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      ta.remove();
      toast(ok ? '仙途战报已复制，去分享你的道果吧。' : '复制未成功，请手动选择文本复制。');
    };
    try {
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(function () {
          toast('仙途战报已复制，去分享你的道果吧。');
        }).catch(fallbackCopy);
      } else {
        fallbackCopy();
      }
    } catch (err) { fallbackCopy(); }
  }

  /* ======================================================================
   *  特效
   * ====================================================================== */

  function centerOf(element) {
    if (!element) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const r = element.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function makeFx(el) {
    if (!fxRoot) return;
    fxRoot.appendChild(el);
  }

  function spawnFloat(text, x, y, className, delayMs) {
    if (prefersReducedMotion()) return;
    const el = document.createElement('div');
    el.className = 'fx-float ' + className;
    el.textContent = text;
    el.style.left = Math.round(x) + 'px';
    el.style.top = Math.round(y) + 'px';
    if (delayMs) el.style.animationDelay = delayMs + 'ms';
    makeFx(el);
    window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1250 + (delayMs || 0));
  }

  function spawnBurst(x, y, colors, count, radiusMin, radiusMax) {
    if (prefersReducedMotion()) return;
    const n = count || 14;
    for (let i = 0; i < n; i++) {
      const el = document.createElement('span');
      el.className = 'fx-burst';
      const angle = Math.random() * Math.PI * 2;
      const dist = (radiusMin || 42) + Math.random() * ((radiusMax || 110) - (radiusMin || 42));
      const size = 4 + Math.random() * 6;
      el.style.left = Math.round(x) + 'px';
      el.style.top = Math.round(y) + 'px';
      el.style.width = size.toFixed(1) + 'px';
      el.style.height = size.toFixed(1) + 'px';
      el.style.margin = (-size / 2) + 'px 0 0 ' + (-size / 2) + 'px';
      el.style.background = colors[i % colors.length];
      el.style.setProperty('--dx', (Math.cos(angle) * dist).toFixed(1) + 'px');
      el.style.setProperty('--dy', (Math.sin(angle) * dist + 14).toFixed(1) + 'px');
      el.style.animationDelay = (Math.random() * 60).toFixed(0) + 'ms';
      makeFx(el);
      window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 900);
    }
  }

  function spawnRing(x, y) {
    if (prefersReducedMotion()) return;
    const el = document.createElement('span');
    el.className = 'fx-ring';
    el.style.left = Math.round(x) + 'px';
    el.style.top = Math.round(y) + 'px';
    makeFx(el);
    window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 760);
  }

  function flashScreen() {
    if (prefersReducedMotion()) return;
    const el = document.createElement('div');
    el.className = 'fx-flash';
    makeFx(el);
    window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 520);
  }

  function addTransientClass(el, className, ms) {
    if (!el) return;
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
    window.setTimeout(function () { if (el && el.isConnected) el.classList.remove(className); }, ms);
  }

  function animateEvents(events) {
    const run = state.run;
    if (!run) return;
    const actx = document.getElementById('arena');
    const enemyPanel = $('.enemy-panel');
    const enemyArt = $('.enemy-art');
    const hudVitals = $('.hud-vitals');
    const screen = document.getElementById('screen-game');
    const hitEvent = events.find(function (e) { return e.type === 'hit'; });
    const attackEvent = events.find(function (e) { return e.type === 'enemyAttack'; });
    const hasTargetEvent = events.some(function (e) { return e.type === 'target'; });
    const hasPlayOrUndo = events.some(function (e) { return e.type === 'play' || e.type === 'undo'; });
    const hasDeal = events.some(function (e) { return e.type === 'draw' || e.type === 'runeReturned' || e.type === 'turnStart' || e.type === 'battleStart'; });

    if (hasPlayOrUndo) {
      const currentBox = $('.current-box');
      if (currentBox) addTransientClass(currentBox, 'is-pop', 340);
    }

    if (hitEvent) {
      const realm = E.realmOf(run);
      addTransientClass(actx, 'is-hit', 600);
      addTransientClass(enemyPanel, 'is-hit', 540);
      const pos = centerOf(enemyArt);
      const colors = ['#f5dfae', '#e7c47d', realm.accent, '#8ce3cc', '#ef9275'];
      spawnBurst(pos.x, pos.y, colors, 16 + Math.min(12, hitEvent.combo * 2), 46, 120 + hitEvent.combo * 8);
      spawnRing(pos.x, pos.y);
      spawnFloat('−' + hitEvent.damage, pos.x, pos.y - 8, 'fx-damage');
      if (hitEvent.combo >= 2) spawnFloat('连证 ×' + hitEvent.combo, pos.x, pos.y + 38, 'fx-combo', 90);
      const comboBadge = $('.combo-badge');
      if (comboBadge) addTransientClass(comboBadge, 'is-pop', 450);
      if (hitEvent.combo >= 3 || events.some(function (e) { return e.type === 'ending' || e.type === 'victory'; })) {
        flashScreen();
        if (screen) addTransientClass(screen, 'screen-shake', 400);
      }
    }

    if (attackEvent) {
      addTransientClass(actx, 'is-hurt', 520);
      if (screen) addTransientClass(screen, 'screen-shake', 400);
      const pos = centerOf(hudVitals);
      spawnBurst(pos.x, pos.y, ['#ffb297', '#ef9275', '#b84634', '#f7d7a4'], 12, 28, 82);
      if (attackEvent.hpLost > 0) spawnFloat('−' + attackEvent.hpLost, pos.x, pos.y - 10, 'fx-hurt');
      else spawnFloat('护体抵挡', pos.x, pos.y - 10, 'fx-guard');
      if (attackEvent.absorbed > 0 && attackEvent.hpLost > 0) spawnFloat('护体 −' + attackEvent.absorbed, pos.x - 38, pos.y + 26, 'fx-guard', 100);
    }

    if (hasTargetEvent) {
      const targetBox = $('.target-box');
      if (targetBox) addTransientClass(targetBox, 'is-new', 760);
    }

    if (hasDeal) {
      const hand = document.getElementById('hand');
      if (hand && hand.children.length) addTransientClass(hand, 'is-dealing', 700);
    }

    const healEvent = events.find(function (e) { return e.type === 'heal' && e.amount > 0 && e.source !== 'victory'; });
    if (healEvent && hudVitals) {
      const pos = centerOf(hudVitals);
      spawnFloat('道心 +' + healEvent.amount, pos.x, pos.y - 12, 'fx-heal');
    }
    const shieldEvent = events.find(function (e) { return e.type === 'shield'; });
    if (shieldEvent && hudVitals) {
      const pos = centerOf(hudVitals);
      spawnFloat('护体 +' + shieldEvent.amount, pos.x, pos.y + 16, 'fx-guard', 60);
    }
  }

  /* ======================================================================
   *  事件委托与键盘
   * ====================================================================== */

  function handleActionClick(target) {
    const action = target.dataset.action;
    if (!action) return;
    A.unlock();
    switch (action) {
      case 'newRun': requestNewRun(); break;
      case 'continueRun': continueSavedRun(); break;
      case 'codex': openCodex(target.dataset.tab || 'guide'); break;
      case 'codexTab': switchCodexTab(target.dataset.tab); break;
      case 'closeModal': closeModal({ resume: true }); break;
      case 'playCard': doPlay(Number(target.dataset.index), false); break;
      case 'undo': doUndo(false); break;
      case 'endTurn': doEndTurn(false, false); break;
      case 'confirmEndTurn': confirmEndTurn(); break;
      case 'hint': doHint(); break;
      case 'openTable': openTableModal(); break;
      case 'openBoons': openOwnedBoons(); break;
      case 'home': openHome(); break;
      case 'toggleSound': toggleSound(); break;
      case 'chooseBoon': doChooseBoon(target.dataset.boon); break;
      case 'enterRealm': doEnterRealm(); break;
      case 'askRestart': openConfirmRestart(state.run); break;
      case 'confirmRestartGo':
        closeModal({ restoreFocus: false });
        startNewRun();
        break;
      case 'goHome':
        closeModal({ restoreFocus: false });
        returnToTitle();
        break;
      case 'defeatAgain':
        closeModal({ restoreFocus: false });
        startNewRun();
        break;
      case 'endingAgain':
        startNewRun();
        break;
      case 'endingHome':
        returnToTitle();
        break;
      case 'copyReport':
        copyReport();
        break;
      default: break;
    }
  }

  function handleClick(event) {
    const layer = event.target.closest ? event.target.closest('.modal-layer') : null;
    if (layer && event.target === layer) {
      if (state.modal && state.modal.closable) closeModal({ resume: true });
      return;
    }
    const target = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!target) return;
    if (target.disabled) return;
    handleActionClick(target);
  }

  function trapModalFocus(event) {
    if (event.key !== 'Tab' || !state.modal) return;
    const root = modalRoot.querySelector('.modal');
    if (!root) return;
    const focusable = $all(MODAL_FOCUSABLE, root).filter(function (el) { return el.offsetParent !== null; });
    if (!focusable.length) { event.preventDefault(); return; }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || !root.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !root.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }

  function handleKeydown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (state.modal) {
      if (event.key === 'Escape' && state.modal.closable) {
        event.preventDefault();
        closeModal({ resume: true });
        return;
      }
      trapModalFocus(event);
      return;
    }
    const tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (event.target && event.target.isContentEditable)) return;

    if (state.screen === 'game' && state.run) {
      const key = event.key;
      const lower = key.toLowerCase();
      if (/^[1-9]$/.test(key)) {
        event.preventDefault();
        doPlay(Number(key) - 1, true);
      } else if (lower === 'u') {
        event.preventDefault();
        doUndo(true);
      } else if (lower === 'e') {
        event.preventDefault();
        if (event.repeat) return;
        doEndTurn(false, true);
      } else if (lower === 't') {
        event.preventDefault();
        if (event.repeat) return;
        openTableModal();
      } else if (lower === 'h') {
        event.preventDefault();
        if (event.repeat) return;
        doHint();
      } else if (lower === 'd') {
        event.preventDefault();
        if (event.repeat) return;
        openCodex(state.run.battle ? E.realmOf(state.run).structureId : 'guide');
      } else if (lower === 'm') {
        event.preventDefault();
        if (event.repeat) return;
        toggleSound();
      }
    } else if (state.screen === 'ending') {
      if (event.key.toLowerCase() === 'm') { event.preventDefault(); toggleSound(); }
    }
  }

  /* ======================================================================
   *  启动
   * ====================================================================== */

  function cacheDom() {
    titleScreen = document.getElementById('screen-title');
    gameScreen = document.getElementById('screen-game');
    endingScreen = document.getElementById('screen-ending');
    titleActions = document.getElementById('titleActions');
    titleMeta = document.getElementById('titleMeta');
    titleArt = document.getElementById('titleArt');
    gameTopbar = document.getElementById('gameTopbar');
    hudRow = document.getElementById('hudRow');
    arena = document.getElementById('arena');
    handZone = document.getElementById('handZone');
    endingContent = document.getElementById('endingContent');
    modalRoot = document.getElementById('modal-root');
    fxRoot = document.getElementById('fx-root');
    toastRoot = document.getElementById('toast-root');
  }

  function boot() {
    cacheDom();
    state.meta = loadMeta();
    const savedSound = readLS(SOUND_KEY);
    state.sound = savedSound !== false;
    if (!state.sound) A.setEnabled(false);
    try {
      const params = new URLSearchParams(window.location.search);
      const rawSeed = params.get('seed');
      if (rawSeed) {
        const clean = rawSeed.trim().slice(0, 24);
        if (/^[A-Za-z0-9_-]+$/.test(clean)) state.launchSeed = clean;
      }
    } catch (err) { /* ignore */ }

    document.addEventListener('click', handleClick);
    document.addEventListener('keydown', handleKeydown);
    document.addEventListener('pointerdown', function once() {
      A.unlock();
      document.removeEventListener('pointerdown', once);
    });

    V.initBackground(document.getElementById('bg-canvas'));
    applyScreen('title');
    renderTitle();
    window.setTimeout(function () {
      const autofocus = titleActions.querySelector('[data-autofocus]');
      if (autofocus) autofocus.focus({ preventScroll: true });
    }, 80);

    // 对外只读调试接口，便于自动化试玩与二次开发。
    window.__QUNYU__ = {
      state: state,
      engine: E,
      structures: S,
      content: C,
      visuals: V,
      startNewRun: startNewRun,
      enterRealm: doEnterRealm,
      playCardIndex: doPlay,
      undo: doUndo,
      endTurn: doEndTurn,
      chooseBoon: doChooseBoon,
      openCodex: openCodex,
      openTable: openTableModal,
      closeModal: closeModal,
      refresh: function () { renderScreen(); },
      getRun: function () { return state.run; }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
