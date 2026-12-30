// 《河西守令》东方官署宣纸界面交互系统（零技术栈文案 · 冒泡隔离 · 高频无抖动同步）

import {
  SEASON_TOTAL_DAYS,
  DAY_PHASES,
  WEATHER_TYPES,
  TERRAIN_TYPES,
  BUILD_CATEGORIES,
  BUILDING_CATALOG,
  POLICY_DEFS
} from './contracts.js';

const CN_NUMERALS = [
  '零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十'
];

const CN_FORMAL_DAYS = [
  '零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖', '拾', '拾壹', '拾贰'
];

const PHASE_LABELS = {
  [DAY_PHASES.DAY]: '晴昼沙阳',
  [DAY_PHASES.DUSK]: '鎏金夕照',
  [DAY_PHASES.NIGHT]: '边关夜色'
};

const WEATHER_LABELS = {
  [WEATHER_TYPES.CLEAR]: '碧空晴沙',
  [WEATHER_TYPES.DRY_WIND]: '焚风旱象',
  [WEATHER_TYPES.SANDSTORM]: '黄沙漫卷'
};

const TERRAIN_LABELS = {
  [TERRAIN_TYPES.SAND]: '瀚海黄沙',
  [TERRAIN_TYPES.TRACK]: '丝路车辙古道',
  [TERRAIN_TYPES.CANAL]: '绿洲活水水渠',
  [TERRAIN_TYPES.OASIS_SOIL]: '河畔膏腴沃土',
  [TERRAIN_TYPES.ROCK]: '戈壁砾石滩'
};

const CATEGORY_LABELS = Object.fromEntries(
  BUILD_CATEGORIES.map((c) => [c.id, c.label])
);

const CASE_ORDINALS = ['拟批其一', '拟批其二', '拟批其三', '拟批其四'];

function formatChineseDay(dayNum) {
  const n = Math.max(1, Math.floor(Number(dayNum) || 1));
  if (n < CN_NUMERALS.length) {
    return `第${CN_NUMERALS[n]}日`;
  }
  return `第 ${n} 日`;
}

function normalizePercent(rawVal, fallback = 100) {
  if (rawVal === undefined || rawVal === null || Number.isNaN(Number(rawVal))) {
    return fallback;
  }
  const num = Number(rawVal);
  if (num > 0 && num <= 1) {
    return Math.max(0, Math.min(100, Math.round(num * 100)));
  }
  return Math.max(0, Math.min(100, Math.round(num)));
}

function setText(el, nextVal) {
  if (!el) return;
  const str = String(nextVal ?? '');
  if (el._cachedText !== str) {
    el._cachedText = str;
    el.textContent = str;
  }
}

function toggleClass(el, className, force) {
  if (!el) return;
  const shouldHave = Boolean(force);
  if (el.classList.contains(className) !== shouldHave) {
    el.classList.toggle(className, shouldHave);
  }
}

export function createUISystem({ gameState, callbacks = {} }) {
  const els = {
    titleScreen: document.getElementById('title-screen'),
    btnStartBlank: document.getElementById('btn-start-blank'),
    btnStartPreset: document.getElementById('btn-start-preset'),

    topLedgerBar: document.getElementById('top-ledger-bar'),
    ledgerDay: document.getElementById('ledger-day'),
    ledgerSeasonTag: document.getElementById('ledger-season-tag'),
    ledgerPhase: document.getElementById('ledger-phase'),
    ledgerWeather: document.getElementById('ledger-weather'),
    speedBtns: [
      document.getElementById('btn-speed-0'),
      document.getElementById('btn-speed-1'),
      document.getElementById('btn-speed-2'),
      document.getElementById('btn-speed-3')
    ],

    valSilver: document.getElementById('val-silver'),
    valGrain: document.getElementById('val-grain'),
    valGrainPrice: document.getElementById('val-grain-price'),
    valWater: document.getElementById('val-water'),
    valWaterSub: document.getElementById('val-water-sub'),
    valPop: document.getElementById('val-pop'),
    valRefugees: document.getElementById('val-refugees'),

    valMorale: document.getElementById('val-morale'),
    barMorale: document.getElementById('bar-morale'),
    valSecurity: document.getElementById('val-security'),
    barSecurity: document.getElementById('bar-security'),
    valIntegrity: document.getElementById('val-integrity'),
    barIntegrity: document.getElementById('bar-integrity'),
    valProsperity: document.getElementById('val-prosperity'),
    barProsperity: document.getElementById('bar-prosperity'),

    btnToggleEdicts: document.getElementById('btn-toggle-edicts'),
    edictAlertDot: document.getElementById('edict-alert-dot'),
    btnToggleTiltshift: document.getElementById('btn-toggle-tiltshift'),
    btnSwitchPreset: document.getElementById('btn-switch-preset'),
    labelSwitchPreset: document.getElementById('label-switch-preset'),
    btnToggleMute: document.getElementById('btn-toggle-mute'),
    labelMuteState: document.getElementById('label-mute-state'),

    bannerTip: document.getElementById('banner-tip'),
    floatingToasts: document.getElementById('floating-toasts'),
    chronicleFeed: document.getElementById('chronicle-feed'),

    inspectorCard: document.getElementById('inspector-card'),
    inspectName: document.getElementById('inspect-name'),
    inspectMeta: document.getElementById('inspect-meta'),
    inspectBadges: document.getElementById('inspect-badges'),
    inspectDesc: document.getElementById('inspect-desc'),
    btnInspectClose: document.getElementById('btn-inspect-close'),
    btnInspectExtinguish: document.getElementById('btn-inspect-extinguish'),
    btnInspectDemolish: document.getElementById('btn-inspect-demolish'),

    edictDrawer: document.getElementById('edict-drawer'),
    btnCloseEdicts: document.getElementById('btn-close-edicts'),
    statGateQueue: document.getElementById('stat-gate-queue'),
    statGrainPrice: document.getElementById('stat-grain-price'),
    statFireRisk: document.getElementById('stat-fire-risk'),
    statWatchCov: document.getElementById('stat-watch-cov'),
    statFarmIrr: document.getElementById('stat-farm-irr'),
    policyControlsList: document.getElementById('policy-controls-list'),
    btnActRelief: document.getElementById('btn-act-relief'),
    btnActRefugees: document.getElementById('btn-act-refugees'),
    btnActFire: document.getElementById('btn-act-fire'),
    btnActGraft: document.getElementById('btn-act-graft'),

    bottomBuildDock: document.getElementById('bottom-build-dock'),
    buildCategoryTabs: document.getElementById('build-category-tabs'),
    buildCardsContainer: document.getElementById('build-cards-container'),
    btnRotateTool: document.getElementById('btn-rotate-tool'),
    labelToolRotation: document.getElementById('label-tool-rotation'),
    btnCancelTool: document.getElementById('btn-cancel-tool'),
    toolHoverPreview: document.getElementById('tool-hover-preview'),
    previewName: document.getElementById('preview-name'),
    previewFootprint: document.getElementById('preview-footprint'),
    previewCost: document.getElementById('preview-cost'),
    previewStats: document.getElementById('preview-stats'),
    previewDesc: document.getElementById('preview-desc'),

    caseModal: document.getElementById('case-modal'),
    caseDayLabel: document.getElementById('case-day-label'),
    caseTitle: document.getElementById('case-title'),
    caseDesc: document.getElementById('case-desc'),
    caseOptionsList: document.getElementById('case-options-list'),
    caseSealOverlay: document.getElementById('case-seal-overlay'),

    examModal: document.getElementById('exam-modal'),
    examSealLine1: document.getElementById('exam-seal-line1'),
    examSealLine2: document.getElementById('exam-seal-line2'),
    examGradeTitle: document.getElementById('exam-grade-title'),
    examScoreLine: document.getElementById('exam-score-line'),
    examVerdict: document.getElementById('exam-verdict'),
    examPillarsSummary: document.getElementById('exam-pillars-summary'),
    examHighlights: document.getElementById('exam-highlights'),
    btnContinueEndless: document.getElementById('btn-continue-endless'),
    btnRestartNew: document.getElementById('btn-restart-new')
  };

  let activeCategory = BUILD_CATEGORIES[0]?.id || 'defense';
  let lastSyncedActiveTool = null;
  let hoveredToolId = null;
  let edictOpen = false;
  let currentInspected = null;
  let bannerTimer = null;
  let caseStampTimer = null;
  let isStampingCase = false;
  let lastChronicleKey = '';
  let lastDerived = {};

  const categoryTabMap = new Map();
  const toolCardMap = new Map();
  const policyBtnMap = new Map();
  const policyHintMap = new Map();

  function emitSound(soundId) {
    if (typeof callbacks.onSound === 'function') {
      callbacks.onSound(soundId);
    } else if (typeof callbacks.onUISound === 'function') {
      callbacks.onUISound(soundId);
    }
  }

  function getEffectiveCost(item) {
    if (!item || !item.costSilver) return 0;
    const isHeavyCorvee = gameState?.policies?.corveeLevel === 'heavy';
    return isHeavyCorvee ? Math.max(1, Math.round(item.costSilver * 0.8)) : item.costSilver;
  }

  // --- 1. 严格指针冒泡隔离（杜绝点击 UI 穿透至底层沙盘误落建筑） ---
  function isolateInteractivePanels() {
    const panels = document.querySelectorAll('.ui-interactive');
    const stopEvents = [
      'pointerdown',
      'mousedown',
      'click',
      'dblclick',
      'contextmenu',
      'wheel',
      'touchstart'
    ];
    panels.forEach((panel) => {
      stopEvents.forEach((evtName) => {
        panel.addEventListener(evtName, (e) => {
          e.stopPropagation();
        });
      });
    });
  }

  // --- 2. 营造司分类与图鉴卡片初始化 ---
  function buildDockDOM() {
    if (els.buildCategoryTabs) {
      els.buildCategoryTabs.innerHTML = '';
      BUILD_CATEGORIES.forEach((cat) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = `cat-${cat.id}`;
        btn.className = 'cat-tab-btn';
        btn.setAttribute('role', 'tab');
        btn.dataset.category = cat.id;
        btn.textContent = cat.label;
        btn.addEventListener('click', () => {
          activeCategory = cat.id;
          refreshBuildDockVisibility();
        });
        els.buildCategoryTabs.appendChild(btn);
        categoryTabMap.set(cat.id, btn);
      });
    }

    if (els.buildCardsContainer) {
      els.buildCardsContainer.innerHTML = '';
      Object.values(BUILDING_CATALOG).forEach((item) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.id = `tool-${item.id}`;
        card.className = 'build-tool-card';
        card.dataset.tool = item.id;
        card.dataset.category = item.category;

        const modeText = item.dragMode === 'line'
          ? '连筑'
          : `${item.size[0]}×${item.size[1]}`;

        const extraTag = item.id === 'demolish'
          ? '返银四成'
          : item.waterDelta > 0
            ? `水+${item.waterDelta}`
            : item.waterDelta < 0
              ? `水${item.waterDelta}`
              : item.housingCap
                ? `容+${item.housingCap}丁`
                : item.grainCapBonus
                  ? `仓+${item.grainCapBonus}`
                  : item.coverageRadius
                    ? `巡${item.coverageRadius}格`
                    : '营造';

        card.innerHTML = `
          <div class="tool-card-top">
            <span class="tool-card-name">${item.name}</span>
            <span class="tool-card-mode">${modeText}</span>
          </div>
          <div class="tool-card-bottom">
            <span class="tool-card-cost" data-cost-el="1">${item.costSilver > 0 ? `${item.costSilver} 两` : '整修'}</span>
            <span class="tool-card-extra">${extraTag}</span>
          </div>
        `;

        card.addEventListener('mouseenter', () => {
          hoveredToolId = item.id;
          updateToolPreviewCard(item.id);
        });

        card.addEventListener('mouseleave', () => {
          if (hoveredToolId === item.id) {
            hoveredToolId = null;
          }
          updateToolPreviewCard(gameState.activeTool);
        });

        card.addEventListener('focus', () => {
          updateToolPreviewCard(item.id);
        });

        card.addEventListener('blur', () => {
          updateToolPreviewCard(gameState.activeTool);
        });

        card.addEventListener('click', () => {
          activeCategory = item.category;
          const prevTool = gameState.activeTool;
          const nextTool = prevTool === item.id ? null : item.id;

          if (typeof callbacks.onSelectTool === 'function') {
            callbacks.onSelectTool(nextTool);
          }
          if (gameState.activeTool === prevTool) {
            gameState.activeTool = nextTool;
          }

          if (nextTool) {
            hideInspector();
          }
          updateToolPreviewCard(gameState.activeTool || hoveredToolId);
          refreshBuildDockVisibility();
        });

        els.buildCardsContainer.appendChild(card);
        toolCardMap.set(item.id, card);
      });
    }

    refreshBuildDockVisibility();
  }

  function refreshBuildDockVisibility() {
    categoryTabMap.forEach((btn, catId) => {
      const isAct = catId === activeCategory;
      toggleClass(btn, 'is-active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });

    const currentSilver = Number(gameState?.silver ?? 0);
    toolCardMap.forEach((card, toolId) => {
      const item = BUILDING_CATALOG[toolId];
      if (!item) return;
      toggleClass(card, 'is-cat-hidden', item.category !== activeCategory);
      toggleClass(card, 'is-selected', gameState?.activeTool === toolId);

      const effCost = getEffectiveCost(item);
      const costSpan = card.querySelector('[data-cost-el="1"]');
      if (costSpan) {
        setText(costSpan, item.costSilver > 0 ? `${effCost} 两` : '整修');
      }
      toggleClass(card, 'is-unaffordable', effCost > 0 && currentSilver < effCost);
    });
  }

  function updateToolPreviewCard(toolId) {
    if (!els.toolHoverPreview) return;
    const item = toolId ? BUILDING_CATALOG[toolId] : null;
    if (!item) {
      toggleClass(els.toolHoverPreview, 'is-hidden', true);
      return;
    }

    const effCost = getEffectiveCost(item);
    const isDiscount = effCost < item.costSilver;
    setText(els.previewName, item.name);
    setText(
      els.previewFootprint,
      item.dragMode === 'line' ? '连绵拖拉营造' : `占地 ${item.size[0]}×${item.size[1]} 格`
    );
    setText(
      els.previewCost,
      item.costSilver > 0
        ? `造价 ${effCost} 两${isDiscount ? '（急征八折）' : ''}`
        : '拆旧返银四成'
    );

    const metaParts = [];
    if (item.upkeepSilver > 0) metaParts.push(`日耗俸养 ${item.upkeepSilver} 两`);
    else if (item.id !== 'demolish') metaParts.push('免日耗俸银');

    if (item.workersNeeded > 0) metaParts.push(`需役夫 ${item.workersNeeded} 丁`);
    if (item.waterDelta > 0) metaParts.push(`供水 +${item.waterDelta}`);
    if (item.waterDelta < 0) metaParts.push(`耗水 ${Math.abs(item.waterDelta)}`);
    if (item.grainPerDay) metaParts.push(`日产麦粟 ${item.grainPerDay} 石`);
    if (item.housingCap) metaParts.push(`安居上限 +${item.housingCap} 丁`);
    if (item.grainCapBonus) metaParts.push(`储粮上限 +${item.grainCapBonus} 石`);
    if (item.coverageRadius) metaParts.push(`镇守巡防半径 ${item.coverageRadius} 格`);

    setText(els.previewStats, metaParts.join(' · '));
    setText(els.previewDesc, item.desc);
    toggleClass(els.toolHoverPreview, 'is-hidden', false);
  }

  // --- 3. 衙署政令司五大政令渲染 ---
  function buildPolicyControlsDOM() {
    if (!els.policyControlsList) return;
    els.policyControlsList.innerHTML = '';

    Object.entries(POLICY_DEFS).forEach(([policyKey, def]) => {
      const row = document.createElement('div');
      row.className = 'policy-row';
      row.dataset.policyGroup = policyKey;

      const title = document.createElement('div');
      title.className = 'policy-title';
      title.textContent = def.label;

      const seg = document.createElement('div');
      seg.className = 'policy-seg-group';
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', def.label);

      const hint = document.createElement('div');
      hint.className = 'policy-hint';
      policyHintMap.set(policyKey, hint);

      def.options.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = `policy-${policyKey}-${opt.value}`;
        btn.className = 'policy-opt-btn';
        btn.textContent = opt.label;
        btn.title = opt.hint;

        btn.addEventListener('click', () => {
          const prevVal = gameState?.policies?.[policyKey];
          if (prevVal === opt.value) return;

          if (typeof callbacks.onPolicyChange === 'function') {
            callbacks.onPolicyChange(policyKey, opt.value);
          } else if (typeof callbacks.onSetPolicy === 'function') {
            callbacks.onSetPolicy(policyKey, opt.value);
          }

          if (gameState.policies && gameState.policies[policyKey] === prevVal) {
            gameState.policies[policyKey] = opt.value;
          }
          emitSound('seal');
          syncHUD(lastDerived);
        });

        seg.appendChild(btn);
        policyBtnMap.set(`${policyKey}:${opt.value}`, btn);
      });

      row.appendChild(title);
      row.appendChild(seg);
      row.appendChild(hint);
      els.policyControlsList.appendChild(row);
    });
  }

  // --- 4. 核心按钮事件绑定 ---
  function bindStaticEvents() {
    // 开局立关双按钮
    if (els.btnStartBlank) {
      els.btnStartBlank.addEventListener('click', () => {
        hideTitleScreen();
        if (typeof callbacks.onStartGame === 'function') {
          callbacks.onStartGame('blank');
        } else if (typeof callbacks.onStart === 'function') {
          callbacks.onStart('blank');
        }
        syncHUD(lastDerived);
      });
    }

    if (els.btnStartPreset) {
      els.btnStartPreset.addEventListener('click', () => {
        hideTitleScreen();
        if (typeof callbacks.onStartGame === 'function') {
          callbacks.onStartGame('preset');
        } else if (typeof callbacks.onStart === 'function') {
          callbacks.onStart('preset');
        }
        syncHUD(lastDerived);
      });
    }

    // 四档更漏速度按钮
    els.speedBtns.forEach((btn, spd) => {
      if (!btn) return;
      btn.addEventListener('click', () => {
        const prevSpd = gameState.speed;
        if (typeof callbacks.onSetSpeed === 'function') {
          callbacks.onSetSpeed(spd);
        } else if (typeof callbacks.onSpeedChange === 'function') {
          callbacks.onSpeedChange(spd);
        }
        if (gameState.speed === prevSpd && prevSpd !== spd) {
          gameState.speed = spd;
          gameState.paused = spd === 0;
        }
        syncHUD(lastDerived);
      });
    });

    // 顶部右侧四项功能键
    if (els.btnToggleEdicts) {
      els.btnToggleEdicts.addEventListener('click', () => {
        toggleEdictDrawer();
      });
    }

    if (els.btnCloseEdicts) {
      els.btnCloseEdicts.addEventListener('click', () => {
        toggleEdictDrawer(false);
      });
    }

    if (els.btnToggleTiltshift) {
      els.btnToggleTiltshift.addEventListener('click', () => {
        const prev = Boolean(gameState.tiltShiftEnabled);
        const next = !prev;
        if (typeof callbacks.onToggleTiltShift === 'function') {
          callbacks.onToggleTiltShift(next);
        }
        if (Boolean(gameState.tiltShiftEnabled) === prev) {
          gameState.tiltShiftEnabled = next;
        }
        showBannerTip(
          gameState.tiltShiftEnabled ? '移轴微缩景深已开启' : '移轴微缩景深已关闭',
          'info'
        );
        syncHUD(lastDerived);
      });
    }

    if (els.btnSwitchPreset) {
      els.btnSwitchPreset.addEventListener('click', () => {
        const nextMode = gameState.mode === 'preset' ? 'blank' : 'preset';
        hideInspector();
        hideCaseModal();
        hideExamModal();
        if (typeof callbacks.onSwitchPreset === 'function') {
          callbacks.onSwitchPreset(nextMode);
        } else if (typeof callbacks.onLoadDemo === 'function') {
          callbacks.onLoadDemo(nextMode);
        } else if (typeof callbacks.onSwitchMode === 'function') {
          callbacks.onSwitchMode(nextMode);
        } else if (typeof callbacks.onStartGame === 'function') {
          callbacks.onStartGame(nextMode);
        }
        syncHUD(lastDerived);
      });
    }

    if (els.btnToggleMute) {
      els.btnToggleMute.addEventListener('click', () => {
        const prev = Boolean(gameState.audioMuted);
        const next = !prev;
        if (typeof callbacks.onToggleMute === 'function') {
          callbacks.onToggleMute(next);
        }
        if (Boolean(gameState.audioMuted) === prev) {
          gameState.audioMuted = next;
        }
        syncHUD(lastDerived);
      });
    }

    // 底部工具坞辅助按钮（旋转朝向 / 取消建造）
    if (els.btnRotateTool) {
      els.btnRotateTool.addEventListener('click', () => {
        const prevRot = gameState.toolRotation || 0;
        const nextRot = prevRot === 0 ? 1 : 0;
        if (typeof callbacks.onRotateTool === 'function') {
          callbacks.onRotateTool(nextRot);
        }
        if ((gameState.toolRotation || 0) === prevRot) {
          gameState.toolRotation = nextRot;
        }
        syncHUD(lastDerived);
      });
    }

    if (els.btnCancelTool) {
      els.btnCancelTool.addEventListener('click', () => {
        if (typeof callbacks.onCancelTool === 'function') {
          callbacks.onCancelTool();
        }
        if (typeof callbacks.onSelectTool === 'function') {
          callbacks.onSelectTool(null);
        }
        gameState.activeTool = null;
        hoveredToolId = null;
        updateToolPreviewCard(null);
        syncHUD(lastDerived);
      });
    }

    // 守令应急钧令四按钮
    const emergencyBindings = [
      [els.btnActRelief, 'granary_relief'],
      [els.btnActRefugees, 'admit_refugees'],
      [els.btnActFire, 'fight_fire'],
      [els.btnActGraft, 'anti_graft']
    ];
    emergencyBindings.forEach(([btn, actionId]) => {
      if (!btn) return;
      btn.addEventListener('click', () => {
        if (typeof callbacks.onEmergencyAction === 'function') {
          callbacks.onEmergencyAction(actionId);
        } else if (typeof callbacks.onExecuteAction === 'function') {
          callbacks.onExecuteAction(actionId);
        } else if (typeof callbacks.onAction === 'function') {
          callbacks.onAction(actionId);
        }
        syncHUD(lastDerived);
      });
    });

    // 检视小卡按钮
    if (els.btnInspectClose) {
      els.btnInspectClose.addEventListener('click', () => {
        hideInspector();
        if (typeof callbacks.onCloseInspector === 'function') {
          callbacks.onCloseInspector();
        }
      });
    }

    if (els.btnInspectExtinguish) {
      els.btnInspectExtinguish.addEventListener('click', () => {
        if (!currentInspected) return;
        if (typeof callbacks.onExtinguishEntity === 'function') {
          callbacks.onExtinguishEntity(currentInspected);
        } else if (typeof callbacks.onInspectExtinguish === 'function') {
          callbacks.onInspectExtinguish(currentInspected);
        } else if (typeof callbacks.onEmergencyAction === 'function') {
          callbacks.onEmergencyAction('fight_fire', currentInspected);
        }
        hideInspector();
      });
    }

    if (els.btnInspectDemolish) {
      els.btnInspectDemolish.addEventListener('click', () => {
        if (!currentInspected) return;
        const target = currentInspected;
        hideInspector();
        if (typeof callbacks.onDemolishEntity === 'function') {
          callbacks.onDemolishEntity(target);
        } else if (typeof callbacks.onInspectDemolish === 'function') {
          callbacks.onInspectDemolish(target);
        }
      });
    }

    // 钦差考成榜按钮
    if (els.btnContinueEndless) {
      els.btnContinueEndless.addEventListener('click', () => {
        hideExamModal();
        if (typeof callbacks.onContinueEndless === 'function') {
          callbacks.onContinueEndless();
        } else {
          gameState.endlessMode = true;
          gameState.seasonEnded = false;
        }
        showBannerTip('奉旨留任河西，开启无尽安边治城', 'good');
        syncHUD(lastDerived);
      });
    }

    if (els.btnRestartNew) {
      els.btnRestartNew.addEventListener('click', () => {
        hideExamModal();
        if (typeof callbacks.onRestartNew === 'function') {
          callbacks.onRestartNew();
        } else if (typeof callbacks.onRestart === 'function') {
          callbacks.onRestart();
        } else {
          showTitleScreen();
        }
        syncHUD(lastDerived);
      });
    }
  }

  // --- 5. 对外公开方法实现 ---

  function showTitleScreen() {
    toggleClass(els.titleScreen, 'is-hidden', false);
  }

  function hideTitleScreen() {
    toggleClass(els.titleScreen, 'is-hidden', true);
  }

  function toggleEdictDrawer(forceBool) {
    edictOpen = typeof forceBool === 'boolean' ? forceBool : !edictOpen;
    toggleClass(els.edictDrawer, 'is-collapsed', !edictOpen);
    toggleClass(els.btnToggleEdicts, 'is-open', edictOpen);
    return edictOpen;
  }

  function updatePillarBar(valEl, barEl, rawValue) {
    const val = Math.max(0, Math.min(100, Math.round(Number(rawValue) || 0)));
    setText(valEl, val);
    if (barEl) {
      const widthStr = `${val}%`;
      if (barEl._cachedWidth !== widthStr) {
        barEl._cachedWidth = widthStr;
        barEl.style.width = widthStr;
      }
      toggleClass(barEl, 'is-high', val >= 78);
      toggleClass(barEl, 'is-low', val <= 35);
    }
  }

  function renderChronicleFromState() {
    if (!els.chronicleFeed) return;
    const logs = Array.isArray(gameState?.logs) ? gameState.logs : [];
    const recent = logs.slice(-4);
    const sig = recent.map((l) => `${l.day}:${l.tone}:${l.text}`).join('|');
    if (sig === lastChronicleKey) return;
    lastChronicleKey = sig;

    els.chronicleFeed.innerHTML = '';
    recent.forEach((entry) => {
      const item = document.createElement('div');
      const tone = entry.tone || 'info';
      item.className = `chronicle-item tone-${tone}`;

      const daySpan = document.createElement('span');
      daySpan.className = 'chronicle-day';
      daySpan.textContent = formatChineseDay(entry.day || gameState.day || 1);

      const textSpan = document.createElement('span');
      textSpan.textContent = entry.text || '';

      item.appendChild(daySpan);
      item.appendChild(textSpan);
      els.chronicleFeed.appendChild(item);
    });
  }

  function syncHUD(derivedMetrics = {}) {
    if (derivedMetrics && typeof derivedMetrics === 'object') {
      lastDerived = derivedMetrics;
    }
    const m = lastDerived || {};

    if (gameState.started) {
      hideTitleScreen();
    }

    // 纪日、节令与时辰天象
    const day = Math.max(1, Math.floor(Number(gameState.day) || 1));
    setText(els.ledgerDay, formatChineseDay(day));

    if (gameState.endlessMode || day > SEASON_TOTAL_DAYS) {
      setText(els.ledgerSeasonTag, '无尽留任');
    } else {
      const cnDay = CN_FORMAL_DAYS[day] || String(day);
      const cnTotal = CN_FORMAL_DAYS[SEASON_TOTAL_DAYS] || String(SEASON_TOTAL_DAYS);
      setText(els.ledgerSeasonTag, `考成 ${cnDay}/${cnTotal}`);
    }

    setText(els.ledgerPhase, PHASE_LABELS[gameState.phase] || '晴昼沙阳');
    const weatherText = WEATHER_LABELS[gameState.weather] || '碧空晴沙';
    setText(els.ledgerWeather, weatherText);
    toggleClass(els.ledgerWeather, 'is-warn', gameState.weather === WEATHER_TYPES.DRY_WIND);
    toggleClass(els.ledgerWeather, 'is-danger', gameState.weather === WEATHER_TYPES.SANDSTORM);

    // 速度档位高亮
    const activeSpeed = gameState.paused ? 0 : Number(gameState.speed ?? 1);
    els.speedBtns.forEach((btn, idx) => {
      toggleClass(btn, 'is-active', idx === activeSpeed);
    });

    // 资粮账目
    const silver = Math.round(Number(gameState.silver) || 0);
    setText(els.valSilver, `${silver} 两`);
    toggleClass(els.valSilver, 'is-low', silver < 40);
    toggleClass(els.valSilver, 'is-rich', silver >= 500);

    const grain = Math.round(Number(gameState.grain) || 0);
    const grainCap = Math.max(100, Math.round(Number(gameState.grainCap) || 500));
    const grainPrice = Math.round(Number(m.grainPrice ?? gameState.grainPrice ?? 10));
    setText(els.valGrain, `${grain}/${grainCap} 石`);
    toggleClass(els.valGrain, 'is-low', grain < 80);
    setText(els.valGrainPrice, `市价 ${grainPrice} 文`);
    toggleClass(els.valGrainPrice, 'is-alert', grainPrice >= 16);

    const waterSup = Math.round(Number(gameState.waterSupply) || 0);
    const waterDem = Math.round(Number(gameState.waterDemand) || 0);
    const waterNet = waterSup - waterDem;
    setText(els.valWater, waterNet >= 0 ? `余 ${waterNet}` : `缺 ${Math.abs(waterNet)}`);
    toggleClass(els.valWater, 'is-low', waterNet < 0);
    setText(els.valWaterSub, `供${waterSup}/需${waterDem}`);

    const pop = Math.round(Number(gameState.population) || 0);
    const houseCap = Math.round(Number(gameState.housingCap) || 20);
    const refugees = Math.round(Number(gameState.refugeesOutside) || 0);
    const workersUsed = Math.round(Number(gameState.workersUsed) || 0);
    const workersTotal = Math.max(workersUsed, Math.round(Number(gameState.workersTotal || pop) || 0));
    setText(els.valPop, `${pop}/${houseCap} 丁`);

    if (refugees > 0) {
      setText(els.valRefugees, `关外流民 ${refugees}`);
      toggleClass(els.valRefugees, 'is-alert', true);
    } else {
      setText(els.valRefugees, `役 ${workersUsed}/${workersTotal}`);
      toggleClass(els.valRefugees, 'is-alert', false);
    }

    // 四维治绩
    updatePillarBar(els.valMorale, els.barMorale, gameState.morale);
    updatePillarBar(els.valSecurity, els.barSecurity, gameState.security);
    updatePillarBar(els.valIntegrity, els.barIntegrity, gameState.integrity);
    updatePillarBar(els.valProsperity, els.barProsperity, gameState.prosperity);

    // 顶部右侧开关状态
    toggleClass(els.btnToggleTiltshift, 'is-active', Boolean(gameState.tiltShiftEnabled));
    toggleClass(els.btnToggleMute, 'is-active', !gameState.audioMuted);
    setText(els.labelMuteState, gameState.audioMuted ? '静音' : '雅乐');
    setText(
      els.labelSwitchPreset,
      gameState.mode === 'preset' ? '重筑白纸' : '阳关样板'
    );

    // 旋转朝向与建造坞状态
    const rot = Number(gameState.toolRotation) || 0;
    setText(els.labelToolRotation, rot === 1 ? '南北向' : '东西向');

    if (gameState.activeTool !== lastSyncedActiveTool) {
      lastSyncedActiveTool = gameState.activeTool || null;
      if (gameState.activeTool && BUILDING_CATALOG[gameState.activeTool]) {
        const toolCat = BUILDING_CATALOG[gameState.activeTool].category;
        if (activeCategory !== toolCat && !hoveredToolId) {
          activeCategory = toolCat;
        }
      }
    }
    refreshBuildDockVisibility();
    if (!hoveredToolId) {
      updateToolPreviewCard(gameState.activeTool);
    }

    // 衙署政令司实时态势与政令高亮
    const queueCount = Math.round(
      Number(m.gateQueueCount ?? m.waitingCaravans ?? m.caravanQueue ?? 0)
    );
    setText(
      els.statGateQueue,
      queueCount > 0 ? `${queueCount} 支候验` : '关道畅行'
    );
    toggleClass(els.statGateQueue, 'is-danger', queueCount >= 4);

    const priceStatus = grainPrice >= 18 ? '腾贵' : grainPrice >= 14 ? '偏紧' : '平稳';
    setText(els.statGrainPrice, `${grainPrice} 文/石 · ${priceStatus}`);
    toggleClass(els.statGrainPrice, 'is-danger', grainPrice >= 16);

    const activeFires = Math.round(
      Number(m.activeFires ?? m.burningCount ?? m.firesCount ?? 0)
    );
    const watchPct = normalizePercent(
      m.watchCoverage ?? m.watchCoveragePct ?? m.watchRatio,
      100
    );
    const irrPct = normalizePercent(
      m.irrigationRate ?? m.irrigationPct ?? m.irrigatedRatio ?? m.farmIrrigation,
      100
    );

    let fireText = '宵禁无虞';
    let fireDanger = false;
    if (activeFires > 0) {
      fireText = `走水 ${activeFires} 处！`;
      fireDanger = true;
    } else if (m.fireRiskLabel) {
      fireText = String(m.fireRiskLabel);
      fireDanger = /高|危|险|火/.test(fireText) && !/无/.test(fireText);
    } else if (gameState.policies?.nightPolicy === 'night_market') {
      if (watchPct >= 85) {
        fireText = '灯市有备';
      } else {
        fireText = '灯市宜防走水';
        fireDanger = true;
      }
    }
    setText(els.statFireRisk, fireText);
    toggleClass(els.statFireRisk, 'is-danger', fireDanger);
    toggleClass(els.statFireRisk, 'is-good', !fireDanger);

    setText(els.statWatchCov, `${watchPct}%`);
    toggleClass(els.statWatchCov, 'is-danger', watchPct < 55);
    toggleClass(els.statWatchCov, 'is-good', watchPct >= 80);

    const irrDesc = irrPct >= 85 ? '绿洲丰润' : irrPct >= 50 ? '半数润泽' : '旱涸待渠';
    setText(els.statFarmIrr, `${irrDesc}（${irrPct}%）`);
    toggleClass(els.statFarmIrr, 'is-danger', irrPct < 50);
    toggleClass(els.statFarmIrr, 'is-good', irrPct >= 80);

    // 政令司红点提示（有走水、关外流民、水脉亏空或粮价飙升）
    const hasUrgentAlert =
      activeFires > 0 || refugees > 0 || waterNet < 0 || grainPrice >= 17 || queueCount >= 5;
    toggleClass(els.edictAlertDot, 'is-hidden', !hasUrgentAlert || edictOpen);

    // 同步五大政令选中态与说明
    if (gameState.policies) {
      Object.entries(POLICY_DEFS).forEach(([pKey, def]) => {
        const curVal = gameState.policies[pKey];
        def.options.forEach((opt) => {
          const btn = policyBtnMap.get(`${pKey}:${opt.value}`);
          toggleClass(btn, 'is-active', opt.value === curVal);
        });
        const activeOpt = def.options.find((o) => o.value === curVal) || def.options[0];
        const hintEl = policyHintMap.get(pKey);
        if (hintEl && activeOpt) {
          setText(hintEl, activeOpt.hint);
        }
      });
    }

    renderChronicleFromState();
  }

  function showCaseModal(caseObj) {
    if (!caseObj || !els.caseModal) return;
    if (caseStampTimer) {
      clearTimeout(caseStampTimer);
      caseStampTimer = null;
    }
    isStampingCase = false;
    toggleClass(els.caseSealOverlay, 'is-hidden', true);

    const dayStr = formatChineseDay(caseObj.day || gameState.day || 1);
    const catStr = caseObj.category || caseObj.tag || '急递公案';
    setText(els.caseDayLabel, `${dayStr} · ${catStr}`);
    setText(els.caseTitle, caseObj.title || '河西县衙急递公案');
    setText(
      els.caseDesc,
      caseObj.desc || caseObj.description || caseObj.body || caseObj.narrative || ''
    );

    const options = Array.isArray(caseObj.options)
      ? caseObj.options
      : Array.isArray(caseObj.choices)
        ? caseObj.choices
        : [];

    if (els.caseOptionsList) {
      els.caseOptionsList.innerHTML = '';
      options.forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = `btn-case-opt-${idx}`;
        btn.className = 'case-option-btn';

        const ordinal = CASE_ORDINALS[idx] || `拟批 ${idx + 1}`;
        const label = opt.label || opt.title || opt.text || `裁决方略 ${idx + 1}`;
        const hint =
          opt.hint || opt.effectText || opt.desc || opt.summary || opt.consequence || '';

        btn.innerHTML = `
          <div class="case-opt-head">
            <span class="case-opt-tag">${ordinal}</span>
            <strong class="case-opt-label">${label}</strong>
          </div>
          ${hint ? `<span class="case-opt-hint">${hint}</span>` : ''}
        `;

        btn.addEventListener('click', () => {
          if (isStampingCase) return;
          isStampingCase = true;

          btn.classList.add('is-stamped');
          els.caseOptionsList
            .querySelectorAll('button')
            .forEach((b) => {
              b.disabled = true;
            });

          toggleClass(els.caseSealOverlay, 'is-hidden', false);
          emitSound('seal');

          caseStampTimer = window.setTimeout(() => {
            caseStampTimer = null;
            hideCaseModal();
            if (typeof callbacks.onResolveCase === 'function') {
              callbacks.onResolveCase(idx, caseObj);
            }
            syncHUD(lastDerived);
          }, 380);
        });

        els.caseOptionsList.appendChild(btn);
      });
    }

    toggleClass(els.caseModal, 'is-hidden', false);
    emitSound('gavel');
  }

  function hideCaseModal() {
    if (caseStampTimer) {
      clearTimeout(caseStampTimer);
      caseStampTimer = null;
    }
    isStampingCase = false;
    toggleClass(els.caseSealOverlay, 'is-hidden', true);
    toggleClass(els.caseModal, 'is-hidden', true);
  }

  function showExamModal(examReport = {}) {
    if (!els.examModal) return;

    const gradeTitle = examReport.gradeTitle || examReport.title || '称职 · 守土安边';
    const rawBadge = String(examReport.badgeText || examReport.seal || '钦差考成').replace(/\s+/g, '');
    const sealChars = rawBadge.length >= 4 ? rawBadge.slice(0, 4) : (rawBadge + '考成').slice(0, 4);

    setText(els.examSealLine1, sealChars.slice(0, 2));
    setText(els.examSealLine2, sealChars.slice(2, 4));
    setText(els.examGradeTitle, gradeTitle);

    const scoreVal = examReport.totalScore ?? examReport.score;
    setText(
      els.examScoreLine,
      scoreVal !== undefined
        ? `吏部考功综合评定：${Math.round(Number(scoreVal) || 0)} 分`
        : '河西考成期满 · 钦差按临评定'
    );

    setText(
      els.examVerdict,
      examReport.edictVerdict ||
        examReport.verdict ||
        examReport.comment ||
        '河西锁钥之地，赖守令夙夜匪懈，抚辑流亡、通商惠工，特颁考成敕牒以彰治绩。'
    );

    // 四维治绩条形总览
    if (els.examPillarsSummary) {
      const pillars = [
        { label: '民心抚字', val: Math.round(Number(gameState.morale) || 0) },
        { label: '关防治安', val: Math.round(Number(gameState.security) || 0) },
        { label: '官箴吏治', val: Math.round(Number(gameState.integrity) || 0) },
        { label: '丝路繁荣', val: Math.round(Number(gameState.prosperity) || 0) }
      ];
      els.examPillarsSummary.innerHTML = pillars
        .map(
          (p) => `
          <div class="exam-pillar-card">
            <div class="exam-pillar-top">
              <span>${p.label}</span>
              <strong>${p.val}</strong>
            </div>
            <div class="exam-pillar-bar"><span style="width:${Math.max(0, Math.min(100, p.val))}%"></span></div>
          </div>
        `
        )
        .join('');
    }

    // 政绩实录汇总
    if (els.examHighlights) {
      const items = [];
      if (Array.isArray(examReport.highlights) && examReport.highlights.length > 0) {
        examReport.highlights.forEach((h) => {
          if (typeof h === 'string') {
            items.push(h);
          } else if (h && typeof h === 'object') {
            items.push(`${h.label || h.name || '政绩'}：${h.value ?? h.text ?? h.score ?? ''}`);
          }
        });
      }
      if (Array.isArray(examReport.breakdown)) {
        examReport.breakdown.forEach((b) => {
          if (typeof b === 'string') {
            items.push(b);
          } else if (b && typeof b === 'object' && items.length < 8) {
            const detail = b.comment || b.detail || (b.score !== undefined ? `${b.score} 分` : b.value || '');
            items.push(`${b.label || b.name || '考项'}：${detail}`);
          }
        });
      }
      if (items.length === 0) {
        const st = gameState.stats || {};
        items.push(`迎送通关驼队：${st.caravansServed || 0} 支`);
        items.push(`累计征收商税：${Math.round(st.taxCollected || 0)} 两`);
        items.push(`招抚安顿流民：${st.refugeesSettled || 0} 丁`);
        items.push(`升堂明断公案：${st.casesResolved || 0} 宗`);
        items.push(`版筑夯土城垣：${st.wallsBuilt || 0} 段`);
        items.push(`官库结余存银：${Math.round(gameState.silver || 0)} 两`);
      }

      els.examHighlights.innerHTML = '';
      items.slice(0, 8).forEach((line) => {
        const li = document.createElement('li');
        li.textContent = line;
        els.examHighlights.appendChild(li);
      });
    }

    toggleClass(els.examModal, 'is-hidden', false);
    emitSound('gong');
  }

  function hideExamModal() {
    toggleClass(els.examModal, 'is-hidden', true);
  }

  function showInspector(info) {
    if (!info || !els.inspectorCard) {
      hideInspector();
      return;
    }
    currentInspected = info;

    const entity = info.entity || info;
    const type = entity.type || info.type || info.kind || '';
    const catalogDef = BUILDING_CATALOG[type] || null;

    const gx = info.gx ?? entity.gx;
    const gz = info.gz ?? entity.gz;
    const coordStr = gx !== undefined && gz !== undefined ? `坐标 (${gx}, ${gz})` : '沙盘要地';

    const title =
      entity.name ||
      info.name ||
      (entity.isBridge || info.isBridge ? '跨渠古木桥' : null) ||
      catalogDef?.name ||
      TERRAIN_LABELS[info.terrain] ||
      '边关营造物';

    const catLabel = catalogDef
      ? CATEGORY_LABELS[catalogDef.category] || '官署营造'
      : '河西地貌';

    setText(els.inspectName, title);
    setText(els.inspectMeta, `${catLabel} · ${coordStr}`);

    if (els.inspectBadges) {
      const badges = [];
      const onFire = Boolean(entity.onFire || info.onFire);
      if (onFire) {
        badges.push({ text: '烈焰走水中', cls: 'is-danger' });
      }
      if (entity.isBridge || info.isBridge) {
        badges.push({ text: '跨水木桥', cls: 'is-good' });
      }
      if (entity.irrigated !== undefined || info.irrigated !== undefined || type === 'farm') {
        const wet = Boolean(entity.irrigated ?? info.irrigated);
        badges.push({
          text: wet ? '水脉润泽' : '旱涸缺水',
          cls: wet ? 'is-good' : 'is-warn'
        });
      }
      if (
        catalogDef &&
        type !== 'road' &&
        type !== 'wall' &&
        type !== 'canal' &&
        (entity.watchCovered !== undefined || info.watchCovered !== undefined)
      ) {
        const covered = Boolean(entity.watchCovered ?? info.watchCovered);
        badges.push({
          text: covered ? '谯楼巡护' : '未入谯楼巡防',
          cls: covered ? 'is-good' : 'is-warn'
        });
      }
      if (catalogDef?.upkeepSilver > 0) {
        badges.push({ text: `日耗 ${catalogDef.upkeepSilver} 两`, cls: '' });
      }

      els.inspectBadges.innerHTML = badges
        .map((b) => `<span class="insp-badge ${b.cls}">${b.text}</span>`)
        .join('');

      toggleClass(els.btnInspectExtinguish, 'is-hidden', !onFire);
    }

    const descText =
      info.desc ||
      catalogDef?.desc ||
      (info.terrain === TERRAIN_TYPES.CANAL
        ? '雪山融水汇成清渠，铺设石板古道横跨此处将自动架起古风木桥。'
        : '河西走廊原生地貌，可由将作营造司择地筑墙修路、开渠垦田。');
    setText(els.inspectDesc, descText);

    const canDemolish =
      info.demolishable !== false &&
      Boolean(catalogDef || entity.id || type === 'road' || type === 'wall');
    toggleClass(els.btnInspectDemolish, 'is-hidden', !canDemolish);
    if (canDemolish && els.btnInspectDemolish) {
      const refund = catalogDef?.costSilver ? Math.floor(catalogDef.costSilver * 0.4) : 0;
      setText(
        els.btnInspectDemolish,
        refund > 0 ? `拆毁（返 ${refund} 两）` : '整修拆除'
      );
    }

    toggleClass(els.inspectorCard, 'is-hidden', false);
  }

  function hideInspector() {
    currentInspected = null;
    toggleClass(els.inspectorCard, 'is-hidden', true);
  }

  function pushLog(entry) {
    if (!entry) return;
    const normalized =
      typeof entry === 'string'
        ? { day: gameState.day || 1, text: entry, tone: 'info' }
        : {
            day: entry.day ?? gameState.day ?? 1,
            text: entry.text ?? entry.message ?? '',
            tone: entry.tone ?? entry.type ?? 'info'
          };

    if (!normalized.text) return;

    if (!Array.isArray(gameState.logs)) {
      gameState.logs = [];
    }
    const last = gameState.logs[gameState.logs.length - 1];
    if (!last || last.text !== normalized.text || last.day !== normalized.day) {
      gameState.logs.push(normalized);
      if (gameState.logs.length > 40) {
        gameState.logs.shift();
      }
    }
    renderChronicleFromState();
  }

  function spawnFloatingToast(x, y, text, tone = 'info') {
    if (!els.floatingToasts || !text) return;
    // 控制同屏飘字上限，避免密集交易时堆叠杂乱
    while (els.floatingToasts.childElementCount > 14) {
      els.floatingToasts.firstElementChild?.remove();
    }

    const item = document.createElement('div');
    item.className = `float-toast-item tone-${tone || 'info'}`;
    item.textContent = String(text);

    const clampedX = Math.max(48, Math.min(window.innerWidth - 48, Number(x) || window.innerWidth / 2));
    const clampedY = Math.max(68, Math.min(window.innerHeight - 96, Number(y) || window.innerHeight / 2));
    item.style.left = `${Math.round(clampedX)}px`;
    item.style.top = `${Math.round(clampedY)}px`;

    item.addEventListener('animationend', () => {
      item.remove();
    });
    els.floatingToasts.appendChild(item);
  }

  function showBannerTip(text, tone = 'info') {
    if (!els.bannerTip || !text) return;
    if (bannerTimer) {
      clearTimeout(bannerTimer);
      bannerTimer = null;
    }
    els.bannerTip.className = `banner-tip tone-${tone || 'info'}`;
    els.bannerTip.textContent = String(text);

    bannerTimer = window.setTimeout(() => {
      bannerTimer = null;
      toggleClass(els.bannerTip, 'is-hidden', true);
    }, 3200);
  }

  // 初始化构建与事件挂载
  buildDockDOM();
  buildPolicyControlsDOM();
  bindStaticEvents();
  isolateInteractivePanels();
  syncHUD({});

  return {
    syncHUD,
    showCaseModal,
    hideCaseModal,
    showExamModal,
    hideExamModal,
    showInspector,
    hideInspector,
    pushLog,
    spawnFloatingToast,
    showBannerTip,
    toggleEdictDrawer,
    showTitleScreen,
    hideTitleScreen
  };
}
