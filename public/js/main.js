// 《河西守令》主控总装循环：串联移轴渲染、微缩建筑沙盘、五大治城模拟、宣纸官署界面与古风雅乐

import {
  BUILDING_CATALOG,
  createInitialGameState,
  gridToWorld,
  worldToGrid,
  inBounds
} from './contracts.js';
import { createRendererSystem } from './renderer.js';
import { createModelFactory } from './models.js';
import { createWorldSystem } from './world.js';
import { createSimulationSystem } from './simulation.js';
import { createUISystem } from './ui.js';
import { createAudioSystem } from './audio.js';

function resetGameStateInPlace(targetState, mode) {
  const preserveTilt = targetState.tiltShiftEnabled ?? true;
  const preserveMute = targetState.audioMuted ?? false;
  const fresh = createInitialGameState(mode);
  for (const key of Object.keys(targetState)) {
    delete targetState[key];
  }
  Object.assign(targetState, fresh, {
    tiltShiftEnabled: preserveTilt,
    audioMuted: preserveMute
  });
}

function getCenteredAnchor(toolId, hoverGx, hoverGz, rotation = 0) {
  const def = BUILDING_CATALOG[toolId];
  if (!def || def.dragMode !== 'single') {
    return { gx: hoverGx, gz: hoverGz };
  }
  const baseSize = def.size || [1, 1];
  const rot = ((Number(rotation) || 0) % 2 + 2) % 2;
  const effW = rot === 1 ? baseSize[1] : baseSize[0];
  const effD = rot === 1 ? baseSize[0] : baseSize[1];
  return {
    gx: hoverGx - Math.floor((effW - 1) / 2),
    gz: hoverGz - Math.floor((effD - 1) / 2)
  };
}

function bootstrap() {
  const stageEl = document.getElementById('canvas-stage');
  if (!stageEl) return;

  // 开屏背景默认展示阳关样板微缩雄关，气韵生动
  const gameState = createInitialGameState('preset');
  const audio = createAudioSystem();
  const rendererSys = createRendererSystem(stageEl);
  const modelFactory = createModelFactory();
  const world = createWorldSystem(rendererSys.scene, modelFactory);

  let ui = null;
  let simulation = null;
  let lastNonZeroSpeed = 1;

  function spawnWorldToast(wx, wy, wz, text, tone = 'info') {
    if (!ui) return;
    const screenPt = rendererSys.worldToScreen(wx, wy, wz);
    if (screenPt && screenPt.visible) {
      ui.spawnFloatingToast(screenPt.x, screenPt.y, text, tone);
    }
  }

  simulation = createSimulationSystem({
    gameState,
    world,
    modelFactory,
    callbacks: {
      onSound: (soundId) => {
        audio.play(soundId);
      },
      onToast: (wx, wy, wz, text, tone) => {
        spawnWorldToast(wx, wy, wz, text, tone);
      },
      onLog: (entry) => {
        if (ui) ui.pushLog(entry);
      },
      onBanner: (text, tone) => {
        if (ui) ui.showBannerTip(text, tone);
      },
      onBannerTip: (text, tone) => {
        if (ui) ui.showBannerTip(text, tone);
      },
      onCaseTriggered: (caseObj) => {
        audio.play('gavel');
        if (ui) {
          ui.showCaseModal(caseObj);
          ui.syncHUD(simulation.getDerivedMetrics());
        }
      },
      onSeasonEnd: (examReport) => {
        audio.play('gong');
        if (ui) {
          ui.showExamModal(examReport);
          ui.syncHUD(simulation.getDerivedMetrics());
        }
      }
    }
  });

  function startNewSession(mode) {
    audio.unlock();
    audio.startAmbient();
    resetGameStateInPlace(gameState, mode);
    gameState.started = true;
    gameState.paused = false;
    gameState.speed = 1;
    lastNonZeroSpeed = 1;

    world.initMap(mode, gameState);
    simulation.resetForNewGame(mode);

    // 调整初始镜头焦点：样板城对准飞檐雄关与蓝布棚街市，白纸开疆对准丝路与水渠交汇要冲
    if (mode === 'preset') {
      rendererSys.focusWorldPoint(-3.5, 0.5);
    } else {
      rendererSys.focusWorldPoint(-1.0, 0.0);
    }

    if (ui) {
      ui.hideTitleScreen();
      ui.hideInspector();
      ui.hideCaseModal();
      ui.hideExamModal();
      ui.syncHUD(simulation.getDerivedMetrics());
      ui.showBannerTip(
        mode === 'blank'
          ? '奉诏白纸开疆：请先择古道要冲立关筑墙、引渠垦田'
          : '接掌阳关雄城：驼队将至，请统筹查验榷税与水粮民生',
        'edict'
      );
    }
    audio.play('seal');
  }

  function selectBuildTool(toolId) {
    gameState.activeTool = toolId || null;
    if (!gameState.activeTool) {
      world.clearPreviewGhost();
    } else {
      // 选飞檐关门楼时默认设为南北城墙跨东西古道朝向 (rotation = 1)，最贴合丝路主干道
      if (toolId === 'gate' && gameState.mode === 'blank' && gameState.stats.wallsBuilt <= 4) {
        gameState.toolRotation = 1;
      }
      if (ui) ui.hideInspector();
      refreshHoverPreview();
    }
    if (ui) ui.syncHUD(simulation.getDerivedMetrics());
  }

  ui = createUISystem({
    gameState,
    callbacks: {
      onStartGame: (mode) => {
        startNewSession(mode);
      },
      onSetSpeed: (spd) => {
        audio.unlock();
        const next = Math.max(0, Math.min(3, Number(spd) || 0));
        gameState.speed = next;
        gameState.paused = next === 0;
        if (next > 0) lastNonZeroSpeed = next;
        ui.syncHUD(simulation.getDerivedMetrics());
      },
      onSelectTool: (toolId) => {
        audio.unlock();
        selectBuildTool(toolId);
      },
      onRotateTool: (nextRot) => {
        gameState.toolRotation = typeof nextRot === 'number'
          ? nextRot
          : (gameState.toolRotation === 0 ? 1 : 0);
        refreshHoverPreview();
        ui.syncHUD(simulation.getDerivedMetrics());
      },
      onCancelTool: () => {
        selectBuildTool(null);
      },
      onToggleTiltShift: (enabled) => {
        gameState.tiltShiftEnabled = Boolean(enabled);
        rendererSys.setTiltShift(gameState.tiltShiftEnabled);
        ui.syncHUD(simulation.getDerivedMetrics());
      },
      onSwitchPreset: (nextMode) => {
        startNewSession(nextMode);
      },
      onToggleMute: (muted) => {
        audio.unlock();
        gameState.audioMuted = Boolean(muted);
        audio.setMuted(gameState.audioMuted);
        if (!gameState.audioMuted && gameState.started) {
          audio.startAmbient();
        }
        ui.syncHUD(simulation.getDerivedMetrics());
      },
      onPolicyChange: (key, val) => {
        audio.unlock();
        simulation.setPolicy(key, val);
        ui.syncHUD(simulation.getDerivedMetrics());
      },
      onEmergencyAction: (actionId) => {
        audio.unlock();
        simulation.executeEmergencyAction(actionId);
        ui.syncHUD(simulation.getDerivedMetrics());
      },
      onExtinguishEntity: (info) => {
        audio.unlock();
        const targetId = info?.entity?.id || info?.id;
        if (targetId && typeof simulation.extinguishEntityFire === 'function') {
          simulation.extinguishEntityFire(targetId);
        } else {
          simulation.executeEmergencyAction('fight_fire');
        }
        ui.syncHUD(simulation.getDerivedMetrics());
      },
      onDemolishEntity: (info) => {
        audio.unlock();
        const gx = info?.gx ?? info?.entity?.gx;
        const gz = info?.gz ?? info?.entity?.gz;
        if (Number.isFinite(gx) && Number.isFinite(gz)) {
          const res = world.applyToolAt('demolish', gx, gz, 0, gameState);
          if (res.ok) {
            audio.play('demolish');
            const wp = gridToWorld(gx, gz);
            if (res.refund > 0) {
              spawnWorldToast(wp.x, 1.8, wp.z, `拆旧返银 +${res.refund} 两`, 'info');
            }
          } else if (res.reason) {
            ui.showBannerTip(res.reason, 'warn');
          }
          ui.syncHUD(simulation.getDerivedMetrics());
        }
      },
      onResolveCase: (optionIdx) => {
        audio.unlock();
        simulation.resolveActiveCase(optionIdx);
        ui.syncHUD(simulation.getDerivedMetrics());
      },
      onContinueEndless: () => {
        gameState.endlessMode = true;
        gameState.seasonEnded = false;
        if (gameState.speed === 0) {
          gameState.speed = 1;
          gameState.paused = false;
        }
        ui.syncHUD(simulation.getDerivedMetrics());
      },
      onRestartNew: () => {
        gameState.started = false;
        selectBuildTool(null);
        ui.showTitleScreen();
        ui.syncHUD(simulation.getDerivedMetrics());
      },
      onSound: (soundId) => {
        audio.unlock();
        audio.play(soundId);
      }
    }
  });

  // 初始化开屏沙盘背景预览（未正式开局前时间静止，仅展示微缩雄关与摇曳胡杨）
  world.initMap('preset', gameState);
  simulation.resetForNewGame('preset');
  gameState.started = false;
  rendererSys.focusWorldPoint(-3.5, 0.5);
  rendererSys.setTiltShift(gameState.tiltShiftEnabled);
  ui.showTitleScreen();
  ui.syncHUD(simulation.getDerivedMetrics());

  // ---------------- 沙盘鼠标拖拉筑城、视角旋转平移与快捷键 ----------------

  const keysPressed = new Set();
  let hoverGrid = null;
  let pointerMode = null; // 'line-build' | 'single-build' | 'pan' | 'orbit'
  let activePointerId = null;
  let downClientX = 0;
  let downClientY = 0;
  let lastClientX = 0;
  let lastClientY = 0;
  let dragMovedDist = 0;
  let lineStartGrid = null;
  let suppressedGhostCellKey = null;

  function updateHoverGridFromEvent(clientX, clientY) {
    const hit = rendererSys.screenToGround(clientX, clientY);
    if (!hit) {
      hoverGrid = null;
      return null;
    }
    const g = worldToGrid(hit.x, hit.z);
    if (!inBounds(g.gx, g.gz)) {
      hoverGrid = null;
      return null;
    }
    const nextKey = `${g.gx},${g.gz}`;
    if (suppressedGhostCellKey && suppressedGhostCellKey !== nextKey) {
      suppressedGhostCellKey = null;
    }
    hoverGrid = g;
    return g;
  }

  function refreshHoverPreview() {
    const toolId = gameState.activeTool;
    if (!toolId || !hoverGrid || !gameState.started) {
      world.clearPreviewGhost();
      return;
    }
    if (suppressedGhostCellKey === `${hoverGrid.gx},${hoverGrid.gz}`) {
      world.clearPreviewGhost();
      return;
    }
    const def = BUILDING_CATALOG[toolId];
    if (!def) {
      world.clearPreviewGhost();
      return;
    }

    if (pointerMode === 'line-build' && lineStartGrid && def.dragMode === 'line') {
      const cells = world.traceLineCells(
        lineStartGrid.gx,
        lineStartGrid.gz,
        hoverGrid.gx,
        hoverGrid.gz
      );
      world.updatePreviewGhost(toolId, cells, 0);
      return;
    }

    if (def.dragMode === 'single') {
      const anchor = getCenteredAnchor(toolId, hoverGrid.gx, hoverGrid.gz, gameState.toolRotation);
      const check = world.canPlace(toolId, anchor.gx, anchor.gz, gameState.toolRotation, gameState);
      world.updatePreviewGhost(toolId, [anchor], gameState.toolRotation, check.ok);
    } else {
      const check = world.canPlace(toolId, hoverGrid.gx, hoverGrid.gz, 0, gameState);
      world.updatePreviewGhost(toolId, [hoverGrid], 0, check.ok);
    }
  }

  stageEl.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  stageEl.addEventListener('pointerdown', (e) => {
    if (!gameState.started) return;
    audio.unlock();

    activePointerId = e.pointerId;
    downClientX = e.clientX;
    downClientY = e.clientY;
    lastClientX = e.clientX;
    lastClientY = e.clientY;
    dragMovedDist = 0;

    updateHoverGridFromEvent(e.clientX, e.clientY);

    if (e.button === 2) {
      pointerMode = 'orbit';
    } else if (e.button === 1) {
      pointerMode = 'pan';
    } else if (e.button === 0) {
      const toolId = gameState.activeTool;
      const def = toolId ? BUILDING_CATALOG[toolId] : null;
      if (def && def.dragMode === 'line' && hoverGrid) {
        pointerMode = 'line-build';
        lineStartGrid = { gx: hoverGrid.gx, gz: hoverGrid.gz };
        refreshHoverPreview();
      } else if (def && def.dragMode === 'single') {
        pointerMode = 'single-build';
      } else {
        pointerMode = 'pan';
      }
    }

    try {
      stageEl.setPointerCapture(e.pointerId);
    } catch {
      // 忽略合成事件无 pointerId 捕获情形
    }
  });

  stageEl.addEventListener('pointermove', (e) => {
    updateHoverGridFromEvent(e.clientX, e.clientY);

    if (pointerMode && e.pointerId === activePointerId) {
      const dx = e.clientX - lastClientX;
      const dy = e.clientY - lastClientY;
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      dragMovedDist += Math.hypot(dx, dy);

      if (pointerMode === 'orbit') {
        rendererSys.orbitCamera(-dx * 0.0055, dy * 0.0042);
        return;
      }

      if (pointerMode === 'pan' || (pointerMode === 'single-build' && dragMovedDist > 10)) {
        const panScale = (rendererSys.controlsState.distance / 72) * 0.048;
        rendererSys.panCamera(-dx * panScale, -dy * panScale);
        if (pointerMode === 'single-build') {
          world.clearPreviewGhost();
        }
        return;
      }
    }

    refreshHoverPreview();
  });

  function finishPointerInteraction(e) {
    if (!pointerMode) return;
    const mode = pointerMode;
    const moved = dragMovedDist;
    pointerMode = null;
    activePointerId = null;

    try {
      if (stageEl.hasPointerCapture?.(e.pointerId)) {
        stageEl.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    updateHoverGridFromEvent(e.clientX, e.clientY);

    // 右键轻点取消当前建造工具
    if (mode === 'orbit' && moved < 6 && gameState.activeTool) {
      selectBuildTool(null);
      return;
    }

    // 连续拖拉筑墙 / 铺路架桥 / 凿渠 / 拆除
    if (mode === 'line-build' && lineStartGrid) {
      const toolId = gameState.activeTool;
      const endGrid = hoverGrid || lineStartGrid;
      const cells = world.traceLineCells(
        lineStartGrid.gx,
        lineStartGrid.gz,
        endGrid.gx,
        endGrid.gz
      );
      lineStartGrid = null;

      if (toolId) {
        const res = world.applyLineTool(toolId, cells, gameState);
        if (res.ok) {
          audio.play(toolId === 'demolish' ? 'demolish' : 'build');
          const midCell = res.cells?.[Math.floor(res.cells.length / 2)] || endGrid;
          const wp = gridToWorld(midCell.gx, midCell.gz);
          if (toolId === 'demolish' && res.totalRefund > 0) {
            spawnWorldToast(wp.x, 1.8, wp.z, `整修返银 +${res.totalRefund} 两`, 'info');
          } else if (res.totalCost > 0) {
            const label = BUILDING_CATALOG[toolId]?.name || '营造';
            spawnWorldToast(wp.x, 1.9, wp.z, `${label}×${res.appliedCount} -${res.totalCost} 两`, 'warn');
          }
        } else if (res.reason) {
          ui.showBannerTip(res.reason, 'warn');
          audio.play('alert');
        }
        ui.syncHUD(simulation.getDerivedMetrics());
      }
      refreshHoverPreview();
      return;
    }

    // 单体建筑落建（飞檐关门楼、商肆、客栈、官署、粮仓、民坊、水坊、谯楼、屯田）
    if (mode === 'single-build' && moved <= 10 && hoverGrid) {
      const toolId = gameState.activeTool;
      if (toolId) {
        const anchor = getCenteredAnchor(toolId, hoverGrid.gx, hoverGrid.gz, gameState.toolRotation);
        const res = world.applyToolAt(
          toolId,
          anchor.gx,
          anchor.gz,
          gameState.toolRotation,
          gameState
        );
        if (res.ok) {
          audio.play('build');
          suppressedGhostCellKey = `${hoverGrid.gx},${hoverGrid.gz}`;
          const wx = res.entity?.x ?? gridToWorld(hoverGrid.gx, hoverGrid.gz).x;
          const wz = res.entity?.z ?? gridToWorld(hoverGrid.gx, hoverGrid.gz).z;
          const name = BUILDING_CATALOG[toolId]?.name || '营造落成';
          spawnWorldToast(wx, 2.4, wz, `${name} -${res.cost} 两`, 'gold');
        } else if (res.reason) {
          ui.showBannerTip(res.reason, 'warn');
          audio.play('alert');
        }
        ui.syncHUD(simulation.getDerivedMetrics());
      }
      refreshHoverPreview();
      return;
    }

    // 检视模式下轻点沙盘建筑弹出检视小卡
    if (mode === 'pan' && moved < 6 && !gameState.activeTool) {
      if (hoverGrid) {
        const picked = world.pickEntityAt(hoverGrid.gx, hoverGrid.gz, { includeTerrain: false });
        if (picked) {
          ui.showInspector(picked);
        } else {
          ui.hideInspector();
        }
      } else {
        ui.hideInspector();
      }
    }
  }

  stageEl.addEventListener('pointerup', finishPointerInteraction);
  stageEl.addEventListener('pointercancel', () => {
    pointerMode = null;
    activePointerId = null;
    lineStartGrid = null;
    refreshHoverPreview();
  });

  stageEl.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      rendererSys.zoomCamera(e.deltaY);
    },
    { passive: false }
  );

  // 键盘操作支持
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      return;
    }
    keysPressed.add(e.code);

    if (!gameState.started) return;

    if (e.code === 'KeyR') {
      gameState.toolRotation = gameState.toolRotation === 0 ? 1 : 0;
      refreshHoverPreview();
      ui.syncHUD(simulation.getDerivedMetrics());
    } else if (e.code === 'Escape') {
      if (gameState.activeTool) {
        selectBuildTool(null);
      } else {
        ui.hideInspector();
        ui.toggleEdictDrawer(false);
      }
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (gameState.paused || gameState.speed === 0) {
        gameState.paused = false;
        gameState.speed = lastNonZeroSpeed || 1;
      } else {
        lastNonZeroSpeed = gameState.speed || 1;
        gameState.speed = 0;
        gameState.paused = true;
      }
      ui.syncHUD(simulation.getDerivedMetrics());
    } else if (e.code === 'Digit1') {
      gameState.paused = false;
      gameState.speed = 1;
      lastNonZeroSpeed = 1;
      ui.syncHUD(simulation.getDerivedMetrics());
    } else if (e.code === 'Digit2') {
      gameState.paused = false;
      gameState.speed = 2;
      lastNonZeroSpeed = 2;
      ui.syncHUD(simulation.getDerivedMetrics());
    } else if (e.code === 'Digit3') {
      gameState.paused = false;
      gameState.speed = 3;
      lastNonZeroSpeed = 3;
      ui.syncHUD(simulation.getDerivedMetrics());
    }
  });

  window.addEventListener('keyup', (e) => {
    keysPressed.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keysPressed.clear();
  });

  // ---------------- 主渲染与模拟帧循环 ----------------

  let lastFrameTime = performance.now();
  let hudSyncAccum = 0;

  function animate(now) {
    requestAnimationFrame(animate);

    const dt = Math.min(0.1, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;
    const elapsedSec = now * 0.001;

    // 开屏未入局时缓慢优雅旋转微缩沙盘展示细节
    if (!gameState.started) {
      rendererSys.orbitCamera(dt * 0.045, 0);
    }

    simulation.update(dt);

    const nightMarketActive = gameState.policies?.nightPolicy === 'night_market';
    const atmoState = {
      dayProgress: gameState.dayProgress,
      phase: gameState.phase,
      weather: gameState.weather,
      nightMarketActive,
      dt
    };

    rendererSys.updateAtmosphere(atmoState);
    world.update(dt, elapsedSec, atmoState);
    rendererSys.update(dt, gameState.started ? keysPressed : null);
    rendererSys.render();

    // 每 0.2s 刷新一次官署总账栏衍生指标，避免每帧无谓重算
    hudSyncAccum += dt;
    if (hudSyncAccum >= 0.2) {
      hudSyncAccum = 0;
      ui.syncHUD(simulation.getDerivedMetrics());
    }
  }

  requestAnimationFrame(animate);

  // 供实机自动化测试检视内部状态（不暴露于玩家界面）
  window.__HEXI__ = {
    gameState,
    renderer: rendererSys,
    world,
    simulation,
    ui,
    audio,
    startNewSession,
    selectBuildTool
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
