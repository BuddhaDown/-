/**
 * 龙泉印泥 · 非遗技艺全流程互动体验引擎
 * 严格 1:1 还原 36 页 PSD 原型设计稿，并完整实现所有绿色批注交互逻辑
 */
(function () {
  'use strict';

  /* =========================================================
     一、基础舞台缩放与坐标换算 (1366 × 768 等比自适应)
     ========================================================= */
  const STAGE_W = 1366;
  const STAGE_H = 768;
  const stageEl = document.getElementById('stage');

  function updateStageScale() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = Math.min(vw / STAGE_W, vh / STAGE_H);
    stageEl.style.transform = `scale(${scale})`;
  }

  /** 将浏览器视口坐标精确转换为 1366×768 舞台内坐标 */
  function clientToStage(clientX, clientY) {
    const rect = stageEl.getBoundingClientRect();
    return {
      x: (clientX - rect.left) * (STAGE_W / rect.width),
      y: (clientY - rect.top) * (STAGE_H / rect.height),
    };
  }

  window.addEventListener('resize', updateStageScale);
  updateStageScale();

  /* =========================================================
     二、全局状态与场景调度器
     ========================================================= */
  const STEP_COVERS = [
    { step: 1, id: 'fuyou-cover', label: '第一步：伏油' },
    { step: 2, id: 'zhisi-cover', label: '第二步：制丝' },
    { step: 3, id: 'yanzhu-cover', label: '第三步：研朱' },
    { step: 4, id: 'jiaoban-cover', label: '第四步：搅拌' },
    { step: 5, id: 'chuida-cover', label: '第五步：捶打' },
    { step: 6, id: 'zhuanghe-cover', label: '第六步：装盒' },
  ];

  const state = {
    currentScene: 'splash1',
    timers: [],
    rafIds: [],
    // 印章定制共享状态
    sealText: '',           // 空表示使用原稿默认「龙泉印泥」
    sealVariant: 0,         // 重新生成时微调石印肌理变体
    sealDataUrl: null,      // 供拓印页同步使用的印章图（null 表示默认原图）
    sealStampDataUrl: null, // 拓印落纸的朱砂印迹图
  };

  function addTimer(fn, delay) {
    const id = window.setTimeout(() => {
      state.timers = state.timers.filter((t) => t !== id);
      fn();
    }, delay);
    state.timers.push(id);
    return id;
  }

  function addRaf(id) {
    state.rafIds.push(id);
    return id;
  }

  function clearAsyncTasks() {
    state.timers.forEach((id) => window.clearTimeout(id));
    state.timers = [];
    state.rafIds.forEach((id) => window.cancelAnimationFrame(id));
    state.rafIds = [];
  }

  const scenesMap = {};
  document.querySelectorAll('.scene').forEach((el) => {
    const id = el.id.replace(/^scene-/, '');
    scenesMap[id] = el;
  });

  /** 切换到目标场景 */
  function goToScene(targetId, options = {}) {
    const nextEl = scenesMap[targetId];
    if (!nextEl) return;
    if (state.currentScene === targetId && !options.force) return;

    clearAsyncTasks();

    const prevId = state.currentScene;
    const prevEl = scenesMap[prevId];
    if (prevEl && prevEl !== nextEl) {
      // 解除旧场景内焦点元素，避免跨场焦点偏移
      if (document.activeElement && prevEl.contains(document.activeElement)) {
        try { document.activeElement.blur(); } catch (_) {}
      }
      prevEl.classList.remove('active');
      prevEl.classList.add('leaving');
      window.setTimeout(() => {
        prevEl.classList.remove('leaving');
        // 离开动画场景后复位动画类，避免离屏状态残留
        if (prevId === 'zhisi-2') resetZhisi2Visual();
        if (prevId === 'zhisi-3') {
          zhisi3Silk.classList.remove('gathering');
          zhisi3BundleMorph.classList.remove('emerging');
        }
      }, 460);
    }

    // 强制锁零所有容器滚动偏移
    stageEl.scrollLeft = 0;
    stageEl.scrollTop = 0;
    const vpEl = document.getElementById('viewport');
    if (vpEl) { vpEl.scrollLeft = 0; vpEl.scrollTop = 0; }

    state.currentScene = targetId;
    nextEl.classList.add('active');

    // 同步整页底色（避免大屏留边色差）
    const theme = nextEl.dataset.theme || 'paper';
    document.body.classList.toggle('theme-red', theme === 'red');
    document.body.classList.toggle('theme-paper', theme !== 'red');

    // 同步 URL Hash 便于直达与核验
    if (!options.silentHash) {
      try {
        history.replaceState(null, '', '#' + targetId);
      } catch (_) {}
    }

    // 触发各场景专属入场重置与自动流程
    onSceneEnter(targetId);
  }

  function onSceneEnter(id) {
    switch (id) {
      case 'splash1':
        resetSplash1();
        break;
      case 'splash2':
        runSplash2Sequence();
        break;
      case 'intro':
        resetIntroScroll();
        break;
      case 'fuyou-1':
        resetDragGroup('fuyou1');
        break;
      case 'fuyou-2':
        runProgressTimer('fuyou2-bar', 2400, 'fuyou-3');
        break;
      case 'fuyou-3':
        resetDragGroup('fuyou3');
        break;
      case 'fuyou-4':
        runProgressTimer('fuyou4-bar', 2400, 'zhisi-cover');
        break;
      case 'zhisi-1':
        resetZhisi1();
        break;
      case 'zhisi-2':
        runZhisi2Sequence();
        break;
      case 'zhisi-3':
        runZhisi3Sequence();
        break;
      case 'yanzhu-1':
        resetRotator('yanzhu1');
        break;
      case 'yanzhu-2':
        resetDragGroup('yanzhu2');
        break;
      case 'yanzhu-3':
        resetRotator('yanzhu3');
        break;
      case 'jiaoban-1':
        resetJiaoban1();
        break;
      case 'jiaoban-5':
        resetRotator('jiaoban5');
        break;
      case 'chuida-1':
        resetChuida();
        break;
      case 'zhuanghe-1':
        resetZhuanghe();
        break;
      case 'finish-1':
        // 绿色批注：结算画面，无需点击，停三秒左右渐变成下一张
        addTimer(() => goToScene('finish-2'), 3000);
        break;
      case 'custom':
        syncCustomScene();
        break;
      case 'stamp':
        syncStampScene();
        break;
      default:
        break;
    }
  }

  /* =========================================================
     三、通用按钮、导航栏、扉页点击与进度圆点绑定
     ========================================================= */
  // 1. 所有带 data-goto 的导航/入口按钮
  document.querySelectorAll('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = btn.dataset.goto;
      if (target) goToScene(target);
    });
  });

  // 2. 所有工艺操作页的 上一步 / 下一步 按钮
  document.querySelectorAll('.scene-step').forEach((sceneEl) => {
    const prevBtn = sceneEl.querySelector('[data-action="prev"]');
    const nextBtn = sceneEl.querySelector('[data-action="next"]');
    if (prevBtn) {
      prevBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (sceneEl.dataset.prev) goToScene(sceneEl.dataset.prev);
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (sceneEl.dataset.next) goToScene(sceneEl.dataset.next);
      });
    }
  });

  // 3. 六大工艺扉页：绿色批注「点击画面跳转下一页」
  document.querySelectorAll('.scene-cover').forEach((coverEl) => {
    coverEl.addEventListener('click', () => {
      const next = coverEl.dataset.next;
      if (next) goToScene(next);
    });
  });

  // 4. 为每个工艺页右上角 6 圆点进度指示器注入可点击快捷切换热区（视觉零改动）
  const DOT_LEFT_OFFSETS = [-2, 44, 90, 134, 178, 222];
  document.querySelectorAll('.progress-dots').forEach((wrap) => {
    STEP_COVERS.forEach((item, idx) => {
      const hit = document.createElement('button');
      hit.type = 'button';
      hit.className = 'progress-dot-hit';
      hit.style.left = `${DOT_LEFT_OFFSETS[idx]}px`;
      hit.title = item.label;
      hit.setAttribute('aria-label', `跳转至${item.label}`);
      hit.addEventListener('click', (e) => {
        e.stopPropagation();
        goToScene(item.id);
      });
      wrap.appendChild(hit);
    });
  });

  /* =========================================================
     四、开启动画1 → 开启动画2 → 首页 转场
     ========================================================= */
  const splashStartBtn = document.getElementById('btn-splash-start');
  const splashRedCircle = document.getElementById('splash-red-circle');
  let splashBusy = false;

  function resetSplash1() {
    splashBusy = false;
    splashStartBtn.classList.remove('fade-out');
    splashRedCircle.classList.remove('entering', 'expanding');
  }

  splashStartBtn.addEventListener('click', () => {
    if (splashBusy) return;
    splashBusy = true;
    // 绿色批注：点击开始渐隐渐显动画转场
    splashStartBtn.classList.add('fade-out');
    addTimer(() => {
      goToScene('splash2');
    }, 340);
  });

  function runSplash2Sequence() {
    splashRedCircle.classList.remove('entering', 'expanding');
    // 强制重排以重启入场动画
    void splashRedCircle.offsetWidth;
    splashRedCircle.classList.add('entering');

    // 绿色批注：自动放大转场到首页
    addTimer(() => {
      splashRedCircle.classList.remove('entering');
      splashRedCircle.classList.add('expanding');
    }, 760);

    addTimer(() => {
      goToScene('home');
      // 延迟复原红圆，以免退出时闪回
      window.setTimeout(() => {
        splashRedCircle.classList.remove('expanding');
      }, 480);
    }, 1480);
  }

  /* =========================================================
     五、印泥简介长卷：左右拖动 + 物理惯性 + 滚轮横向浏览
     ========================================================= */
  const introViewport = document.getElementById('intro-scroll-viewport');
  const introStrip = document.getElementById('intro-scroll-strip');
  // 视口左移 +7px 至 176px 裁去相邻章节4px露边，卷轴补偿 -7px 以保持文字像素 1:1 绝对对齐
  const INTRO_MIN_X = -(3088 - 960) - 7; // -2135px：最右端完全对齐简介1
  const INTRO_MAX_X = -7;                // -7px：最左端完全对齐简介4

  const introScroll = {
    x: INTRO_MIN_X, // 初始严格 1:1 等于 简介1
    vx: 0,
    dragging: false,
    lastStageX: 0,
    lastTime: 0,
    animId: null,
  };

  function applyIntroX(val) {
    introScroll.x = Math.max(INTRO_MIN_X, Math.min(INTRO_MAX_X, val));
    introStrip.style.transform = `translate3d(${introScroll.x}px, 0, 0)`;
  }

  function stopIntroMomentum() {
    if (introScroll.animId) {
      window.cancelAnimationFrame(introScroll.animId);
      introScroll.animId = null;
    }
  }

  function resetIntroScroll() {
    stopIntroMomentum();
    introScroll.vx = 0;
    introScroll.dragging = false;
    introViewport.classList.remove('is-dragging');
    applyIntroX(INTRO_MIN_X);
  }

  function startIntroMomentum() {
    stopIntroMomentum();
    const step = () => {
      if (Math.abs(introScroll.vx) < 0.25) {
        introScroll.vx = 0;
        introScroll.animId = null;
        return;
      }
      const nextX = introScroll.x + introScroll.vx;
      if (nextX <= INTRO_MIN_X || nextX >= INTRO_MAX_X) {
        applyIntroX(nextX);
        introScroll.vx = 0;
        introScroll.animId = null;
        return;
      }
      applyIntroX(nextX);
      introScroll.vx *= 0.93;
      introScroll.animId = window.requestAnimationFrame(step);
    };
    introScroll.animId = window.requestAnimationFrame(step);
  }

  introViewport.addEventListener('pointerdown', (e) => {
    stopIntroMomentum();
    introScroll.dragging = true;
    introViewport.classList.add('is-dragging');
    introViewport.setPointerCapture(e.pointerId);
    const pt = clientToStage(e.clientX, e.clientY);
    introScroll.lastStageX = pt.x;
    introScroll.lastTime = performance.now();
    introScroll.vx = 0;
  });

  introViewport.addEventListener('pointermove', (e) => {
    if (!introScroll.dragging) return;
    const pt = clientToStage(e.clientX, e.clientY);
    const now = performance.now();
    const dx = pt.x - introScroll.lastStageX;
    const dt = Math.max(1, now - introScroll.lastTime);
    // 边界轻微阻尼手感
    const atEdge = (introScroll.x <= INTRO_MIN_X && dx < 0) || (introScroll.x >= INTRO_MAX_X && dx > 0);
    applyIntroX(introScroll.x + (atEdge ? dx * 0.2 : dx));
    introScroll.vx = (dx / dt) * 16;
    introScroll.lastStageX = pt.x;
    introScroll.lastTime = now;
  });

  function endIntroDrag(e) {
    if (!introScroll.dragging) return;
    introScroll.dragging = false;
    introViewport.classList.remove('is-dragging');
    try {
      introViewport.releasePointerCapture(e.pointerId);
    } catch (_) {}
    startIntroMomentum();
  }

  introViewport.addEventListener('pointerup', endIntroDrag);
  introViewport.addEventListener('pointercancel', endIntroDrag);

  // 支持鼠标滚轮横向丝滑阅读（向上/向右滚查看更靠左的后文）
  introViewport.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      stopIntroMomentum();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? -e.deltaX : e.deltaY;
      applyIntroX(introScroll.x + delta * 0.85);
    },
    { passive: false }
  );

  // 键盘左右方向键辅助浏览长卷
  introViewport.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      applyIntroX(introScroll.x + 220);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      applyIntroX(introScroll.x - 220);
    }
  });

  /* =========================================================
     六、通用拖拽投料引擎 (伏油1、伏油3、研朱2、搅拌1)
     ========================================================= */
  const dragGroups = {
    fuyou1: {
      targetId: 'fuyou1-jar',
      total: 3,
      consumed: new Set(),
      nextScene: 'fuyou-2',
      hitPadding: 34,
      onDrop: null,
    },
    fuyou3: {
      targetId: 'fuyou3-jar',
      total: 2,
      consumed: new Set(),
      nextScene: 'fuyou-4',
      hitPadding: 34,
      onDrop: null,
    },
    yanzhu2: {
      targetId: 'yanzhu2-mortar',
      total: 5,
      consumed: new Set(),
      nextScene: 'yanzhu-3',
      hitPadding: 28,
      onDrop: null,
    },
    jiaoban1: {
      targetId: 'jiaoban1-bowl',
      total: 3,
      consumed: new Set(),
      nextScene: 'jiaoban-5',
      hitPadding: 15,
      onDrop: updateJiaobanPasteLevel,
    },
  };

  function getTargetBounds(targetEl, pad) {
    const x = parseFloat(targetEl.style.left);
    const y = parseFloat(targetEl.style.top);
    const w = parseFloat(targetEl.style.width);
    const h = parseFloat(targetEl.style.height);
    return {
      x1: x - pad,
      y1: y - pad,
      x2: x + w + pad,
      y2: y + h + pad,
      cx: x + w / 2,
      cy: y + h / 2,
    };
  }

  function resetDragGroup(groupKey) {
    const cfg = dragGroups[groupKey];
    if (!cfg) return;
    cfg.consumed.clear();
    const targetEl = document.getElementById(cfg.targetId);
    if (targetEl) targetEl.classList.remove('drop-hover', 'drop-pop');

    document.querySelectorAll(`.draggable-item[data-group="${groupKey}"]`).forEach((item) => {
      item.classList.remove('is-dragging', 'returning', 'consumed');
      item.style.transform = '';
      const slotId = item.dataset.id;
      const sceneEl = item.closest('.scene');
      const slot = sceneEl && sceneEl.querySelector(`.ing-slot[data-slot="${slotId}"]`);
      if (slot) slot.classList.remove('consumed');
    });
  }

  function setupDraggableItems() {
    document.querySelectorAll('.draggable-item').forEach((item) => {
      const groupKey = item.dataset.group;
      const itemId = item.dataset.id;
      const cfg = dragGroups[groupKey];
      if (!cfg) return;

      const baseX = parseFloat(item.style.left);
      const baseY = parseFloat(item.style.top);
      const itemW = parseFloat(item.style.width);
      const itemH = parseFloat(item.style.height);
      const targetEl = document.getElementById(cfg.targetId);

      let dragging = false;
      let startPt = null;
      let dx = 0;
      let dy = 0;

      function consumeThisItem() {
        if (cfg.consumed.has(itemId)) return;
        cfg.consumed.add(itemId);

        const bounds = getTargetBounds(targetEl, 0);
        const toX = bounds.cx - (baseX + itemW / 2);
        const toY = bounds.cy - (baseY + itemH / 2);

        item.classList.remove('is-dragging', 'returning');
        item.style.transform = `translate3d(${toX}px, ${toY}px, 0) scale(0.35)`;
        item.classList.add('consumed');

        // 同步隐藏外圈与标签（尤其贴合搅拌1→搅拌2→搅拌3设计稿）
        const sceneEl = item.closest('.scene');
        const slot = sceneEl && sceneEl.querySelector(`.ing-slot[data-slot="${itemId}"]`);
        if (slot) slot.classList.add('consumed');

        // 容器微弹反馈
        targetEl.classList.remove('drop-hover', 'drop-pop');
        void targetEl.offsetWidth;
        targetEl.classList.add('drop-pop');

        if (typeof cfg.onDrop === 'function') {
          cfg.onDrop(cfg.consumed.size, cfg.total);
        }

        // 全部拖入后自动跳转下一画面
        if (cfg.consumed.size >= cfg.total) {
          addTimer(() => goToScene(cfg.nextScene), groupKey === 'jiaoban1' ? 680 : 520);
        }
      }

      item.addEventListener('pointerdown', (e) => {
        if (cfg.consumed.has(itemId)) return;
        e.preventDefault();
        dragging = true;
        item.setPointerCapture(e.pointerId);
        item.classList.remove('returning');
        item.classList.add('is-dragging');
        startPt = clientToStage(e.clientX, e.clientY);
        dx = 0;
        dy = 0;
        item.style.transform = 'translate3d(0px, 0px, 0) scale(1.08)';
      });

      item.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const pt = clientToStage(e.clientX, e.clientY);
        dx = pt.x - startPt.x;
        dy = pt.y - startPt.y;
        item.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.1)`;

        const cx = baseX + itemW / 2 + dx;
        const cy = baseY + itemH / 2 + dy;
        const tb = getTargetBounds(targetEl, cfg.hitPadding);
        const inside = cx >= tb.x1 && cx <= tb.x2 && cy >= tb.y1 && cy <= tb.y2;
        targetEl.classList.toggle('drop-hover', inside);
      });

      function onDragEnd(e) {
        if (!dragging) return;
        dragging = false;
        try {
          item.releasePointerCapture(e.pointerId);
        } catch (_) {}
        targetEl.classList.remove('drop-hover');

        const cx = baseX + itemW / 2 + dx;
        const cy = baseY + itemH / 2 + dy;
        const tb = getTargetBounds(targetEl, cfg.hitPadding);
        const inside = cx >= tb.x1 && cx <= tb.x2 && cy >= tb.y1 && cy <= tb.y2;

        if (inside) {
          consumeThisItem();
        } else {
          // 优雅回弹至原位
          item.classList.remove('is-dragging');
          item.classList.add('returning');
          item.style.transform = 'translate3d(0px, 0px, 0)';
        }
      }

      item.addEventListener('pointerup', onDragEnd);
      item.addEventListener('pointercancel', onDragEnd);

      // 键盘无障碍支持：按回车或空格亦可投入
      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          consumeThisItem();
        }
      });
    });
  }
  setupDraggableItems();

  /* =========================================================
     七、伏油2 & 伏油4：胶囊自动计时进度条
     ========================================================= */
  function runProgressTimer(barId, durationMs, nextScene) {
    const bar = document.getElementById(barId);
    if (!bar) return;
    bar.style.width = '0%';
    const startTime = performance.now();

    function tick(now) {
      const elapsed = now - startTime;
      const ratio = Math.min(1, elapsed / durationMs);
      // 柔和缓动，模拟慢火陈化
      const eased = 1 - Math.pow(1 - ratio, 1.35);
      bar.style.width = `${(eased * 100).toFixed(2)}%`;

      if (ratio < 1) {
        addRaf(window.requestAnimationFrame(tick));
      } else {
        addTimer(() => goToScene(nextScene), 260);
      }
    }
    addRaf(window.requestAnimationFrame(tick));
  }

  /* =========================================================
     八、第二步 · 制丝（点击掰断 → 左右拉开藕梗拉长丝线 → 丝线聚束成缕）
     ========================================================= */
  const zhisi1Click = document.getElementById('zhisi1-click-area');
  const zhisi1Stem = document.getElementById('zhisi1-stem');
  const zhisi2Stage = document.getElementById('zhisi2-stage');
  const zhisi2Silk = document.getElementById('zhisi2-silk');
  const zhisi2StemLeft = document.getElementById('zhisi2-stem-left');
  const zhisi2StemRight = document.getElementById('zhisi2-stem-right');
  const zhisi3Stage = document.getElementById('zhisi3-stage');
  const zhisi3Silk = document.getElementById('zhisi3-silk');
  const zhisi3BundleMorph = document.getElementById('zhisi3-bundle-morph');
  const zhisi4Stage = document.getElementById('zhisi4-stage');

  let zhisi1Busy = false;
  function resetZhisi1() {
    zhisi1Busy = false;
    zhisi1Stem.classList.remove('snapping');
  }

  function triggerZhisi1Snap() {
    if (zhisi1Busy) return;
    zhisi1Busy = true;
    zhisi1Stem.classList.add('snapping');
    addTimer(() => goToScene('zhisi-2'), 340);
  }

  zhisi1Click.addEventListener('click', triggerZhisi1Snap);
  zhisi1Click.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      triggerZhisi1Snap();
    }
  });

  // 制丝2：左右两截断藕向外拉开，中间丝线真实拉长抽出并精准落位成制丝3（支持点击或拖拽拉开）
  const zhisi2State = {
    progress: 0,       // 0 = 原始断梗状态，1 = 丝线完全拉长就位(528,339 469x97)且断梗退场
    animating: false,
    dragging: false,
    dragStartX: 0,
    dragMoved: 0,
  };

  function applyZhisi2Pull(p) {
    const t = Math.max(0, Math.min(1, p));
    zhisi2State.progress = t;

    // 1. 中间藕丝从 (600, 321, 255x56) 真实横向拉长并展开至制丝3原稿坐标 (528, 339, 469x97)
    //    初始用 clip-path 隐藏超出断口的两端丝尾，随拉长进度平滑释放，呈现从断口抽丝拉长的效果
    const sx = 600 + (528 - 600) * t;
    const sy = 321 + (339 - 321) * t;
    const sw = 255 + (469 - 255) * t;
    const sh = 56 + (97 - 56) * t;
    const clipPct = Math.max(0, 18 * (1 - t / 0.65));
    zhisi2Silk.style.left = `${sx.toFixed(2)}px`;
    zhisi2Silk.style.top = `${sy.toFixed(2)}px`;
    zhisi2Silk.style.width = `${sw.toFixed(2)}px`;
    zhisi2Silk.style.height = `${sh.toFixed(2)}px`;
    zhisi2Silk.style.clipPath = `inset(0 ${clipPct.toFixed(2)}% 0 ${clipPct.toFixed(2)}%)`;

    // 2. 左右两截断藕对称向外拉开并在拉长中后段柔和淡出，不放大、不挡丝线
    const leftDx = -195 * t;
    const leftDy = 18 * t;
    const rightDx = 215 * t;
    const rightDy = 18 * t;
    const stemOpacity = Math.max(0, 1 - Math.max(0, (t - 0.35) / 0.58));

    zhisi2StemLeft.style.transform = `translate3d(${leftDx.toFixed(2)}px, ${leftDy.toFixed(2)}px, 0) rotate(${(-4 * t).toFixed(2)}deg)`;
    zhisi2StemLeft.style.opacity = stemOpacity.toFixed(3);

    zhisi2StemRight.style.transform = `translate3d(${rightDx.toFixed(2)}px, ${rightDy.toFixed(2)}px, 0) rotate(${(4 * t).toFixed(2)}deg)`;
    zhisi2StemRight.style.opacity = stemOpacity.toFixed(3);
  }

  function resetZhisi2Visual() {
    zhisi2State.animating = false;
    zhisi2State.dragging = false;
    zhisi2Stage.classList.remove('is-pulling');
    applyZhisi2Pull(0);
  }

  function animateZhisi2To(targetP, durationMs, onDone) {
    zhisi2State.animating = true;
    const fromP = zhisi2State.progress;
    const startTime = performance.now();

    function step(now) {
      const ratio = Math.min(1, (now - startTime) / durationMs);
      // ease-out-quart 自然拉丝阻尼感
      const eased = 1 - Math.pow(1 - ratio, 3.2);
      applyZhisi2Pull(fromP + (targetP - fromP) * eased);

      if (ratio < 1) {
        addRaf(window.requestAnimationFrame(step));
      } else {
        zhisi2State.animating = false;
        if (typeof onDone === 'function') onDone();
      }
    }
    addRaf(window.requestAnimationFrame(step));
  }

  function completeZhisi2Pull() {
    if (zhisi2State.animating) return;
    clearAsyncTasks();
    const remain = Math.max(0.25, 1 - zhisi2State.progress);
    animateZhisi2To(1, Math.round(980 * remain), () => {
      // 此时丝线与制丝3位置像素级 100% 重合，无缝进入制丝3
      goToScene('zhisi-3');
    });
  }

  function runZhisi2Sequence() {
    resetZhisi2Visual();
  }

  zhisi2Stage.addEventListener('pointerdown', (e) => {
    if (zhisi2State.animating) return;
    e.preventDefault();
    zhisi2State.dragging = true;
    zhisi2State.dragMoved = 0;
    zhisi2Stage.classList.add('is-pulling');
    zhisi2Stage.setPointerCapture(e.pointerId);
    const pt = clientToStage(e.clientX, e.clientY);
    zhisi2State.dragStartX = pt.x;
  });

  zhisi2Stage.addEventListener('pointermove', (e) => {
    if (!zhisi2State.dragging || zhisi2State.animating) return;
    const pt = clientToStage(e.clientX, e.clientY);
    const dist = Math.abs(pt.x - zhisi2State.dragStartX);
    zhisi2State.dragMoved = Math.max(zhisi2State.dragMoved, dist);
    // 任意向左侧或右侧拖动均可实时拉长丝线（拖动 180px 拉满）
    const p = Math.min(1, dist / 180);
    applyZhisi2Pull(p);

    if (p >= 0.88) {
      zhisi2State.dragging = false;
      zhisi2Stage.classList.remove('is-pulling');
      try { zhisi2Stage.releasePointerCapture(e.pointerId); } catch (_) {}
      completeZhisi2Pull();
    }
  });

  function endZhisi2Pointer(e) {
    if (!zhisi2State.dragging) return;
    zhisi2State.dragging = false;
    zhisi2Stage.classList.remove('is-pulling');
    try { zhisi2Stage.releasePointerCapture(e.pointerId); } catch (_) {}

    // 轻点画面（移动 < 12px）或已拉开超过 28%，直接平滑完成拉长抽丝
    if (zhisi2State.dragMoved < 12 || zhisi2State.progress >= 0.28) {
      completeZhisi2Pull();
    } else {
      // 拉动距离太短则带着藕丝韧性回弹复原
      animateZhisi2To(0, 320);
    }
  }

  zhisi2Stage.addEventListener('pointerup', endZhisi2Pointer);
  zhisi2Stage.addEventListener('pointercancel', endZhisi2Pointer);
  zhisi2Stage.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      completeZhisi2Pull();
    }
  });

  // 制丝3：展示拉长后的丝线，随后同屏聚束形变成制丝4成品藕丝
  let zhisi3Triggered = false;
  function triggerZhisi3Gather() {
    if (zhisi3Triggered) return;
    zhisi3Triggered = true;
    clearAsyncTasks();
    zhisi3Silk.classList.add('gathering');
    zhisi3BundleMorph.classList.add('emerging');
    addTimer(() => goToScene('zhisi-4'), 1080);
  }

  function runZhisi3Sequence() {
    zhisi3Triggered = false;
    zhisi3Silk.classList.remove('gathering');
    zhisi3BundleMorph.classList.remove('emerging');
    addTimer(triggerZhisi3Gather, 750);
  }
  zhisi3Stage.addEventListener('click', triggerZhisi3Gather);

  // 制丝4：点击画面或点「下一步」进入第三步研朱
  zhisi4Stage.addEventListener('click', () => goToScene('yanzhu-cover'));

  /* =========================================================
     九、旋转研磨/搅拌引擎 (研朱1、研朱3、搅拌5)
     绿色批注：「顺逆时针都行，按住圆棒旋转，松手跳转」
     ========================================================= */
  const rotators = {
    yanzhu1: {
      el: document.getElementById('yanzhu1-pestle'),
      arrowEl: document.getElementById('yanzhu1-arrow'),
      cx: 719,
      cy: 426,
      nextScene: 'yanzhu-2',
      angle: 0,
      totalMoved: 0,
    },
    yanzhu3: {
      el: document.getElementById('yanzhu3-pestle'),
      arrowEl: null,
      cx: 719,
      cy: 426,
      nextScene: 'jiaoban-cover',
      angle: 0,
      totalMoved: 0,
    },
    jiaoban5: {
      el: document.getElementById('jiaoban5-rod'),
      arrowEl: document.getElementById('jiaoban5-arrow'),
      cx: 724,
      cy: 420,
      nextScene: 'chuida-cover',
      angle: 0,
      totalMoved: 0,
    },
  };

  function resetRotator(key) {
    const r = rotators[key];
    if (!r || !r.el) return;
    r.angle = 0;
    r.totalMoved = 0;
    r.el.style.transform = 'rotate(0deg)';
    r.el.classList.remove('is-rotating');
    if (r.arrowEl) r.arrowEl.classList.remove('hidden');
  }

  Object.keys(rotators).forEach((key) => {
    const r = rotators[key];
    if (!r.el) return;

    let rotating = false;
    let prevPointerAngle = 0;

    function getPointerAngle(e) {
      const pt = clientToStage(e.clientX, e.clientY);
      return (Math.atan2(pt.y - r.cy, pt.x - r.cx) * 180) / Math.PI;
    }

    r.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      rotating = true;
      r.el.setPointerCapture(e.pointerId);
      r.el.classList.add('is-rotating');
      prevPointerAngle = getPointerAngle(e);
      if (r.arrowEl) r.arrowEl.classList.add('hidden');
    });

    r.el.addEventListener('pointermove', (e) => {
      if (!rotating) return;
      const cur = getPointerAngle(e);
      let diff = cur - prevPointerAngle;
      // 处理 -180° / +180° 跨越跳变
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      prevPointerAngle = cur;

      r.angle += diff;
      r.totalMoved += Math.abs(diff);
      r.el.style.transform = `rotate(${r.angle.toFixed(2)}deg)`;
    });

    function onRotateEnd(e) {
      if (!rotating) return;
      rotating = false;
      r.el.classList.remove('is-rotating');
      try {
        r.el.releasePointerCapture(e.pointerId);
      } catch (_) {}

      // 只要按住旋转了超过 30°，松手即平滑跳转（兼顾顺逆时针且防误点）
      if (r.totalMoved >= 30) {
        addTimer(() => goToScene(r.nextScene), 180);
      } else if (r.arrowEl) {
        r.arrowEl.classList.remove('hidden');
      }
    }

    r.el.addEventListener('pointerup', onRotateEnd);
    r.el.addEventListener('pointercancel', onRotateEnd);

    // 键盘无障碍支持
    r.el.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        r.angle += e.key === 'ArrowLeft' ? -90 : 90;
        r.totalMoved += 90;
        r.el.style.transition = 'transform 360ms ease-out';
        r.el.style.transform = `rotate(${r.angle}deg)`;
        addTimer(() => {
          r.el.style.transition = '';
          goToScene(r.nextScene);
        }, 420);
      }
    });
  });

  /* =========================================================
     十、搅拌1~3：红泥随投料三级扩散 (0 → 136px → 205px → 满盆)
     ========================================================= */
  const paste1El = document.getElementById('jiaoban-paste-1');
  const paste2El = document.getElementById('jiaoban-paste-2');
  const paste3El = document.getElementById('jiaoban-paste-3');

  function updateJiaobanPasteLevel(count) {
    paste1El.classList.toggle('visible', count === 1);
    paste2El.classList.toggle('visible', count === 2);
    paste3El.classList.toggle('visible', count >= 3);
  }

  function resetJiaoban1() {
    resetDragGroup('jiaoban1');
    updateJiaobanPasteLevel(0);
  }

  /* =========================================================
     十一、第五步 · 捶打（点击圆棒放大复原模拟捶打动作）
     ========================================================= */
  const chuidaRod = document.getElementById('chuida-rod');
  const chuidaBowl = document.getElementById('chuida-bowl');
  const chuidaNextBtn = document.getElementById('chuida-btn-next');
  let chuidaCount = 0;

  function resetChuida() {
    chuidaCount = 0;
    chuidaRod.classList.remove('pounding');
    chuidaBowl.classList.remove('impact');
    chuidaNextBtn.classList.remove('pulse-ready');
  }

  chuidaRod.addEventListener('click', () => {
    chuidaCount += 1;
    // 重启捶打动画（随时可连点打断并再触发）
    chuidaRod.classList.remove('pounding');
    chuidaBowl.classList.remove('impact');
    void chuidaRod.offsetWidth;
    chuidaRod.classList.add('pounding');

    // 在木杵落锤瞬间触发石臼微震
    window.setTimeout(() => {
      chuidaBowl.classList.add('impact');
    }, 180);

    // 捶打 3 次以上后，右下角「下一步」轻柔呼吸提示进入装盒
    if (chuidaCount >= 3) {
      chuidaNextBtn.classList.add('pulse-ready');
    }
  });

  /* =========================================================
     十二、第六步 · 装盒一镜到底（拖勺舀红泥 → 拖入空圆盒填满）
     ========================================================= */
  const zhuangheSpoon = document.getElementById('zhuanghe-spoon');
  const zhuangheSpoonRed = document.getElementById('zhuanghe-spoon-red');
  const zhuangheBoxFill = document.getElementById('zhuanghe-box-fill');

  const SPOON_INIT = { x: 917, y: 287 };
  const VAT_CENTER = { x: 576, y: 365, r: 145 };
  const BOX_CENTER = { x: 836, y: 552, r: 108 };

  const spoonState = {
    x: SPOON_INIT.x,
    y: SPOON_INIT.y,
    hasMud: false,
    filled: false,
    dragging: false,
    grabOffsetX: 0,
    grabOffsetY: 0,
  };

  function setSpoonPos(x, y) {
    spoonState.x = Math.max(0, Math.min(STAGE_W - 194, x));
    spoonState.y = Math.max(0, Math.min(STAGE_H - 164, y));
    zhuangheSpoon.style.left = `${spoonState.x}px`;
    zhuangheSpoon.style.top = `${spoonState.y}px`;
  }

  function resetZhuanghe() {
    spoonState.hasMud = false;
    spoonState.filled = false;
    spoonState.dragging = false;
    zhuangheSpoon.classList.remove('is-dragging');
    zhuangheSpoonRed.classList.remove('loaded');
    zhuangheBoxFill.classList.remove('filled');
    setSpoonPos(SPOON_INIT.x, SPOON_INIT.y);
  }

  /** 勺头球面在舞台上的中心坐标（勺图左上角 +39, +40） */
  function getSpoonTipCenter() {
    return {
      x: spoonState.x + 39,
      y: spoonState.y + 40,
    };
  }

  function checkSpoonZones() {
    if (spoonState.filled) return;
    const tip = getSpoonTipCenter();

    // 1. 判定进入左侧大红泥缸范围 → 立刻显示勺头挖到红色（1:1 复刻装盒2）
    const distVat = Math.hypot(tip.x - VAT_CENTER.x, tip.y - VAT_CENTER.y);
    if (!spoonState.hasMud && distVat <= VAT_CENTER.r) {
      spoonState.hasMud = true;
      zhuangheSpoonRed.classList.add('loaded');
    }

    // 2. 带着红色勺子拖入右下方空圆盒 → 填入红泥并清空勺头（1:1 复刻装盒3）
    const distBox = Math.hypot(tip.x - BOX_CENTER.x, tip.y - BOX_CENTER.y);
    if (spoonState.hasMud && distBox <= BOX_CENTER.r) {
      spoonState.filled = true;
      spoonState.hasMud = false;
      zhuangheSpoonRed.classList.remove('loaded');
      zhuangheBoxFill.classList.add('filled');

      // 短暂展示填满的印泥盒后自动平滑进入「完成制作1」
      addTimer(() => goToScene('finish-1'), 950);
    }
  }

  zhuangheSpoon.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    spoonState.dragging = true;
    zhuangheSpoon.setPointerCapture(e.pointerId);
    zhuangheSpoon.classList.add('is-dragging');
    const pt = clientToStage(e.clientX, e.clientY);
    spoonState.grabOffsetX = pt.x - spoonState.x;
    spoonState.grabOffsetY = pt.y - spoonState.y;
  });

  zhuangheSpoon.addEventListener('pointermove', (e) => {
    if (!spoonState.dragging) return;
    const pt = clientToStage(e.clientX, e.clientY);
    setSpoonPos(pt.x - spoonState.grabOffsetX, pt.y - spoonState.grabOffsetY);
    checkSpoonZones();
  });

  function endSpoonDrag(e) {
    if (!spoonState.dragging) return;
    spoonState.dragging = false;
    zhuangheSpoon.classList.remove('is-dragging');
    try {
      zhuangheSpoon.releasePointerCapture(e.pointerId);
    } catch (_) {}
    checkSpoonZones();
  }

  zhuangheSpoon.addEventListener('pointerup', endSpoonDrag);
  zhuangheSpoon.addEventListener('pointercancel', endSpoonDrag);

  /* =========================================================
     十三、印章定制（竖排最多6字实时输入 + 传统篆刻排布生成）
     ========================================================= */
  const customInputWrap = document.getElementById('custom-input-wrap');
  const customInputPlaceholder = document.getElementById('custom-input-placeholder');
  const customInputDisplay = document.getElementById('custom-input-display');
  const sealTextInput = document.getElementById('seal-text-input');
  const btnSealRegen = document.getElementById('btn-seal-regen');
  const customSealPreview = document.getElementById('custom-seal-preview');
  const customSealBase = document.getElementById('custom-seal-base');
  const customSealDefault = document.getElementById('custom-seal-default');
  const customSealCanvas = document.getElementById('custom-seal-canvas');

  let isComposing = false;

  /** 截取最多 6 个可见字符（去除空白与换行） */
  function sanitizeSealText(raw) {
    return Array.from((raw || '').replace(/\s+/g, '')).slice(0, 6).join('');
  }

  /**
   * 离屏高分辨率篆刻印章渲染器 (824 × 822)
   * 遵循中国传统印章从右到左、自上而下排布规则：
   *   1字：居中大字
   *   2字：单列竖排（上1下2）
   *   3字：右列2字（1、2），左列1字（3，居中舒展）
   *   4字：右列2字（1、2），左列2字（3、4）——与原稿「印龙/泥泉」完全一致
   *   5字：右列3字（1、2、3），左列2字（4、5）
   *   6字：右列3字（1、2、3），左列3字（4、5、6）
   */
  function drawCustomSealToCanvas(canvas, text, variant, forPaperImprint) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // 1. 绘制与原稿一致的圆角朱砂印面底板（圆角半径按原图 412px -> ~42px，即 @2x = 84px）
    const radius = Math.round(W * 0.102);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(radius, 0);
    ctx.lineTo(W - radius, 0);
    ctx.quadraticCurveTo(W, 0, W, radius);
    ctx.lineTo(W, H - radius);
    ctx.quadraticCurveTo(W, H, W - radius, H);
    ctx.lineTo(radius, H);
    ctx.quadraticCurveTo(0, H, 0, H - radius);
    ctx.lineTo(0, radius);
    ctx.quadraticCurveTo(0, 0, radius, 0);
    ctx.closePath();
    ctx.fillStyle = '#b5261a';
    ctx.fill();
    ctx.clip();

    // 2. 绘制精细传统右起竖排印文
    const chars = Array.from(text);
    const n = chars.length;
    const fontFamily = "'Ma Shan Zheng', 'STKaiTi', 'KaiTi', 'FZShuTi', 'LiSu', 'Noto Serif SC', serif";

    ctx.fillStyle = forPaperImprint ? '#e8e3cb' : '#e8e3ca';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 构造各字符网格位置 { ch, x, y, size, scaleY }
    const layout = [];
    if (n === 1) {
      layout.push({ ch: chars[0], x: W * 0.5, y: H * 0.51, size: W * 0.62, scaleY: 1.0 });
    } else if (n === 2) {
      // 单列大字或双列排布（根据变体奇偶也可微调，默认大气双列右左排布如古印，或竖排）
      if (variant % 2 === 0) {
        layout.push({ ch: chars[0], x: W * 0.5, y: H * 0.3, size: W * 0.4, scaleY: 1.0 });
        layout.push({ ch: chars[1], x: W * 0.5, y: H * 0.72, size: W * 0.4, scaleY: 1.0 });
      } else {
        layout.push({ ch: chars[0], x: W * 0.7, y: H * 0.51, size: W * 0.42, scaleY: 1.18 });
        layout.push({ ch: chars[1], x: W * 0.3, y: H * 0.51, size: W * 0.42, scaleY: 1.18 });
      }
    } else if (n === 3) {
      layout.push({ ch: chars[0], x: W * 0.71, y: H * 0.3, size: W * 0.37, scaleY: 1.02 });
      layout.push({ ch: chars[1], x: W * 0.71, y: H * 0.72, size: W * 0.37, scaleY: 1.02 });
      layout.push({ ch: chars[2], x: W * 0.29, y: H * 0.51, size: W * 0.42, scaleY: 1.16 });
    } else if (n === 4) {
      // 经典 2×2 田字：右列 0,1，左列 2,3
      layout.push({ ch: chars[0], x: W * 0.71, y: H * 0.305, size: W * 0.375, scaleY: 1.0 });
      layout.push({ ch: chars[1], x: W * 0.71, y: H * 0.715, size: W * 0.375, scaleY: 1.0 });
      layout.push({ ch: chars[2], x: W * 0.29, y: H * 0.305, size: W * 0.375, scaleY: 1.0 });
      layout.push({ ch: chars[3], x: W * 0.29, y: H * 0.715, size: W * 0.375, scaleY: 1.0 });
    } else if (n === 5) {
      // 右列3字、左列2字
      layout.push({ ch: chars[0], x: W * 0.71, y: H * 0.22, size: W * 0.275, scaleY: 1.0 });
      layout.push({ ch: chars[1], x: W * 0.71, y: H * 0.51, size: W * 0.275, scaleY: 1.0 });
      layout.push({ ch: chars[2], x: W * 0.71, y: H * 0.80, size: W * 0.275, scaleY: 1.0 });
      layout.push({ ch: chars[3], x: W * 0.29, y: H * 0.33, size: W * 0.33, scaleY: 1.06 });
      layout.push({ ch: chars[4], x: W * 0.29, y: H * 0.70, size: W * 0.33, scaleY: 1.06 });
    } else if (n >= 6) {
      // 右列3字、左列3字
      layout.push({ ch: chars[0], x: W * 0.71, y: H * 0.22, size: W * 0.275, scaleY: 1.0 });
      layout.push({ ch: chars[1], x: W * 0.71, y: H * 0.51, size: W * 0.275, scaleY: 1.0 });
      layout.push({ ch: chars[2], x: W * 0.71, y: H * 0.80, size: W * 0.275, scaleY: 1.0 });
      layout.push({ ch: chars[3], x: W * 0.29, y: H * 0.22, size: W * 0.275, scaleY: 1.0 });
      layout.push({ ch: chars[4], x: W * 0.29, y: H * 0.51, size: W * 0.275, scaleY: 1.0 });
      layout.push({ ch: chars[5], x: W * 0.29, y: H * 0.80, size: W * 0.275, scaleY: 1.0 });
    }

    layout.forEach((item) => {
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.scale(1, item.scaleY);
      ctx.font = `700 ${Math.round(item.size)}px ${fontFamily}`;
      // 略微加粗轮廓模拟刀刻篆意
      ctx.lineWidth = Math.max(2, item.size * 0.015);
      ctx.strokeStyle = forPaperImprint ? '#e8e3cb' : '#e8e3ca';
      ctx.strokeText(item.ch, 0, 0);
      ctx.fillText(item.ch, 0, 0);
      ctx.restore();
    });

    // 3. 微妙的金石斑驳颗粒（随 variant 确定性伪随机变化，不喧宾夺主）
    let seed = (variant + 1) * 9301 + chars.reduce((s, c) => s + c.charCodeAt(0), 0) * 49297;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const speckCount = forPaperImprint ? 260 : 120;
    for (let i = 0; i < speckCount; i++) {
      const sx = rand() * W;
      const sy = rand() * H;
      const sr = 1 + rand() * (forPaperImprint ? 2.6 : 1.8);
      ctx.fillStyle = rand() > 0.35
        ? `rgba(232, 227, 203, ${(0.06 + rand() * 0.14).toFixed(2)})`
        : `rgba(130, 20, 12, ${(0.08 + rand() * 0.12).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. 边沿极轻微古印残意（仅在 variant > 0 或落纸拓印时微微显现）
    if (forPaperImprint || variant > 0) {
      ctx.strokeStyle = 'rgba(232, 227, 203, 0.22)';
      ctx.lineWidth = 4;
      for (let i = 0; i < 14; i++) {
        const side = i % 4;
        const pos = rand() * W;
        const len = 6 + rand() * 16;
        ctx.beginPath();
        if (side === 0) { ctx.moveTo(pos, 2); ctx.lineTo(pos + len, 2); }
        else if (side === 1) { ctx.moveTo(pos, H - 2); ctx.lineTo(pos + len, H - 2); }
        else if (side === 2) { ctx.moveTo(2, pos); ctx.lineTo(2, pos + len); }
        else { ctx.moveTo(W - 2, pos); ctx.lineTo(W - 2, pos + len); }
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function updateSealVisual(animatePop = false) {
    const clean = state.sealText;

    // 左侧输入框视觉更新
    if (clean.length === 0) {
      customInputPlaceholder.style.opacity = '1';
      customInputDisplay.textContent = '';
    } else {
      customInputPlaceholder.style.opacity = '0';
      customInputDisplay.textContent = clean;
      // 根据字数自适应字号以完美容纳在 316px 竖框中
      const fs = clean.length <= 4 ? 38 : clean.length === 5 ? 34 : 30;
      customInputDisplay.style.fontSize = `${fs}px`;
    }

    // 中央印章展示更新：未输入自定义文字时严格显示 1:1 PSD 原生图像
    const useNativeDefault = clean.length === 0 || (clean === '龙泉印泥' && state.sealVariant === 0);
    if (useNativeDefault) {
      customSealBase.style.opacity = '1';
      customSealDefault.style.opacity = '1';
      customSealCanvas.classList.remove('active');
      state.sealDataUrl = null;
      state.sealStampDataUrl = null;
    } else {
      drawCustomSealToCanvas(customSealCanvas, clean, state.sealVariant, false);
      customSealBase.style.opacity = '0';
      customSealDefault.style.opacity = '0';
      customSealCanvas.classList.add('active');
      state.sealDataUrl = customSealCanvas.toDataURL('image/png');

      // 另生成一份带宣纸自然肌理的拓印专用图
      const tmp = document.createElement('canvas');
      tmp.width = 412;
      tmp.height = 411;
      drawCustomSealToCanvas(tmp, clean, state.sealVariant, true);
      state.sealStampDataUrl = tmp.toDataURL('image/png');
    }

    if (animatePop) {
      customSealPreview.classList.remove('regenerating');
      void customSealPreview.offsetWidth;
      customSealPreview.classList.add('regenerating');
    }
  }

  function syncCustomScene() {
    sealTextInput.value = state.sealText;
    updateSealVisual(false);
  }

  customInputWrap.addEventListener('click', () => {
    sealTextInput.focus();
  });

  sealTextInput.addEventListener('focus', () => {
    customInputWrap.classList.add('focused');
  });

  sealTextInput.addEventListener('blur', () => {
    customInputWrap.classList.remove('focused');
    const clean = sanitizeSealText(sealTextInput.value);
    sealTextInput.value = clean;
    if (clean !== state.sealText) {
      state.sealText = clean;
      updateSealVisual(false);
    }
  });

  sealTextInput.addEventListener('compositionstart', () => {
    isComposing = true;
  });

  sealTextInput.addEventListener('compositionend', () => {
    isComposing = false;
    const clean = sanitizeSealText(sealTextInput.value);
    sealTextInput.value = clean;
    state.sealText = clean;
    updateSealVisual(true);
  });

  sealTextInput.addEventListener('input', () => {
    if (isComposing) return;
    const clean = sanitizeSealText(sealTextInput.value);
    if (sealTextInput.value !== clean) {
      sealTextInput.value = clean;
    }
    state.sealText = clean;
    updateSealVisual(false);
  });

  // 绿色批注：删除输入新内容点击重新生成红章子生成新内容
  btnSealRegen.addEventListener('click', () => {
    const clean = sanitizeSealText(sealTextInput.value);
    sealTextInput.value = clean;
    state.sealText = clean;
    state.sealVariant += 1;
    // 如果输入框为空时点重新生成，先聚焦引导输入，并让默认印章刷新反馈
    if (!clean) {
      state.sealVariant = 0;
      sealTextInput.focus();
    }
    updateSealVisual(true);
  });

  // 等待网页字体就绪后重绘一次（若已有自定义文字）
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (state.sealText) updateSealVisual(false);
    });
  }

  /* =========================================================
     十四、拓印（同步定制印章 → 拖到红印泥蘸取 → 拖入黑框拓印）
     ========================================================= */
  const stampInkpad = document.getElementById('stamp-inkpad');
  const stampInkRipple = document.getElementById('stamp-ink-ripple');
  const stampPaperZone = document.getElementById('stamp-paper-zone');
  const stampImprintsLayer = document.getElementById('stamp-imprints-layer');
  const stampSealActor = document.getElementById('stamp-seal-actor');
  const stampSealImg = document.getElementById('stamp-seal-img');
  const btnStampClear = document.getElementById('btn-stamp-clear');
  const stampToast = document.getElementById('stamp-toast');

  const SEAL_INIT_POS = { x: 248, y: 397 };
  const INKPAD_GEO = { cx: 194, cy: 233, r: 148 };
  // 宣纸内框在舞台上的绝对边界 (568+20..568+660, 155+20..155+493)
  const PAPER_INNER = { x1: 588, y1: 175, x2: 1228, y2: 648 };

  const stampState = {
    x: SEAL_INIT_POS.x,
    y: SEAL_INIT_POS.y,
    inkCharges: 0, // 每次蘸取可浓润盖印 3 次，也可随时回印泥盒补蘸
    dragging: false,
    movedDist: 0,
    grabOffsetX: 0,
    grabOffsetY: 0,
    startX: 0,
    startY: 0,
    toastTimer: null,
  };

  function showStampToast(msg) {
    stampToast.textContent = msg;
    stampToast.classList.add('show');
    if (stampState.toastTimer) window.clearTimeout(stampState.toastTimer);
    stampState.toastTimer = window.setTimeout(() => {
      stampToast.classList.remove('show');
    }, 2000);
  }

  function setSealActorPos(x, y) {
    stampState.x = Math.max(0, Math.min(STAGE_W - 125, x));
    stampState.y = Math.max(0, Math.min(STAGE_H - 125, y));
    stampSealActor.style.left = `${stampState.x}px`;
    stampSealActor.style.top = `${stampState.y}px`;
  }

  function getSealCenter() {
    return { x: stampState.x + 62.5, y: stampState.y + 62.5 };
  }

  function isInInkpad(cx, cy) {
    return Math.hypot(cx - INKPAD_GEO.cx, cy - INKPAD_GEO.cy) <= INKPAD_GEO.r;
  }

  function isInPaper(cx, cy) {
    return cx >= PAPER_INNER.x1 && cx <= PAPER_INNER.x2 && cy >= PAPER_INNER.y1 && cy <= PAPER_INNER.y2;
  }

  function triggerDipInk() {
    stampState.inkCharges = 3;
    stampSealActor.classList.add('has-ink');

    // 蘸泥下压动效与印泥盒朱砂波纹
    stampSealActor.classList.remove('dipping');
    void stampSealActor.offsetWidth;
    stampSealActor.classList.add('dipping');

    stampInkRipple.classList.remove('active');
    void stampInkRipple.offsetWidth;
    stampInkRipple.classList.add('active');
  }

  /** 在画布舞台坐标 (cx, cy) 处钤印一枚朱砂印迹 */
  function placeImprintAt(cx, cy) {
    if (stampState.inkCharges <= 0) {
      showStampToast('请先将印章拖至红印泥盒蘸取印泥');
      stampInkpad.classList.add('hover-ready');
      window.setTimeout(() => stampInkpad.classList.remove('hover-ready'), 550);
      return false;
    }

    // 计算印迹在内框容器中的相对位置
    const relX = cx - PAPER_INNER.x1 - 62.5;
    const relY = cy - PAPER_INNER.y1 - 62.5;
    // 连续盖印时微弱递减浓度（真实印泥质感：95% -> 84% -> 72%）
    const opacityLevels = [0.72, 0.85, 0.96];
    const opacityVal = opacityLevels[Math.max(0, Math.min(2, stampState.inkCharges - 1))];
    // 极轻微手工落印倾角 (-1.2° ~ +1.2°)
    const tilt = ((Math.random() - 0.5) * 2.4).toFixed(2);

    const img = document.createElement('img');
    img.className = 'stamp-imprint';
    img.src = state.sealStampDataUrl || 'assets/stamp/seal_default_small.png';
    img.alt = '拓印印迹';
    img.draggable = false;
    img.style.left = `${relX}px`;
    img.style.top = `${relY}px`;
    img.style.setProperty('--imprint-opacity', String(opacityVal));
    img.style.rotate = `${tilt}deg`;

    stampImprintsLayer.appendChild(img);

    // 播放印章钤印下压回弹动作
    stampSealActor.classList.remove('stamping');
    void stampSealActor.offsetWidth;
    stampSealActor.classList.add('stamping');

    stampState.inkCharges -= 1;
    if (stampState.inkCharges <= 0) {
      stampSealActor.classList.remove('has-ink');
    }
    return true;
  }

  function syncStampScene() {
    // 绿色批注：这个章子变成上一步生成的内容
    stampSealImg.src = state.sealDataUrl || 'assets/stamp/seal_default_small.png';
    stampState.inkCharges = 0;
    stampState.dragging = false;
    stampSealActor.classList.remove('has-ink', 'is-dragging', 'dipping', 'stamping');
    stampInkpad.classList.remove('hover-ready');
    setSealActorPos(SEAL_INIT_POS.x, SEAL_INIT_POS.y);
  }

  stampSealActor.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    stampState.dragging = true;
    stampState.movedDist = 0;
    stampSealActor.setPointerCapture(e.pointerId);
    stampSealActor.classList.add('is-dragging');
    const pt = clientToStage(e.clientX, e.clientY);
    stampState.startX = pt.x;
    stampState.startY = pt.y;
    stampState.grabOffsetX = pt.x - stampState.x;
    stampState.grabOffsetY = pt.y - stampState.y;
  });

  stampSealActor.addEventListener('pointermove', (e) => {
    if (!stampState.dragging) return;
    const pt = clientToStage(e.clientX, e.clientY);
    stampState.movedDist = Math.hypot(pt.x - stampState.startX, pt.y - stampState.startY);
    setSealActorPos(pt.x - stampState.grabOffsetX, pt.y - stampState.grabOffsetY);

    const c = getSealCenter();
    const overPad = isInInkpad(c.x, c.y);
    stampInkpad.classList.toggle('hover-ready', overPad);

    // 拖经印泥盒中央时顺滑自动补蘸，防止玩家一路拖拽进画布却没点松手
    if (overPad && stampState.inkCharges === 0 && Math.hypot(c.x - INKPAD_GEO.cx, c.y - INKPAD_GEO.cy) < 92) {
      triggerDipInk();
    }
  });

  function endSealDrag(e) {
    if (!stampState.dragging) return;
    stampState.dragging = false;
    stampSealActor.classList.remove('is-dragging');
    stampInkpad.classList.remove('hover-ready');
    try {
      stampSealActor.releasePointerCapture(e.pointerId);
    } catch (_) {}

    const c = getSealCenter();
    if (isInInkpad(c.x, c.y)) {
      // 拖到印泥盒松手或点击 → 蘸取印泥
      triggerDipInk();
    } else if (isInPaper(c.x, c.y)) {
      // 拖入双线黑框宣纸内松手或点击 → 拓印落章
      placeImprintAt(c.x, c.y);
    }
  }

  stampSealActor.addEventListener('pointerup', endSealDrag);
  stampSealActor.addEventListener('pointercancel', endSealDrag);

  // 允许在蘸满印泥后，直接点击宣纸黑框内任意位置移动印章并拓印，提升连续盖章手感
  stampPaperZone.addEventListener('click', (e) => {
    const pt = clientToStage(e.clientX, e.clientY);
    if (!isInPaper(pt.x, pt.y)) return;
    if (stampState.inkCharges <= 0) {
      showStampToast('请先将印章拖至红印泥盒蘸取印泥');
      stampInkpad.classList.add('hover-ready');
      window.setTimeout(() => stampInkpad.classList.remove('hover-ready'), 550);
      return;
    }
    setSealActorPos(pt.x - 62.5, pt.y - 62.5);
    placeImprintAt(pt.x, pt.y);
  });

  // 绿色批注：点击清空黑框内全部内容
  btnStampClear.addEventListener('click', () => {
    const imprints = Array.from(stampImprintsLayer.querySelectorAll('.stamp-imprint'));
    if (imprints.length === 0) return;
    imprints.forEach((el) => el.classList.add('clearing'));
    window.setTimeout(() => {
      stampImprintsLayer.innerHTML = '';
    }, 320);
  });

  /* =========================================================
     十五、初始化：支持 URL Hash 直达任意页面（默认开启动画1）
     ========================================================= */
  const initialHash = window.location.hash.replace(/^#/, '');
  if (initialHash && scenesMap[initialHash]) {
    goToScene(initialHash, { force: true, silentHash: true });
  } else {
    onSceneEnter('splash1');
  }

  // 暴露只读调试句柄以便自动化测试核验
  window.__LONGQUAN__ = {
    goToScene,
    getState: () => ({
      currentScene: state.currentScene,
      sealText: state.sealText,
      inkCharges: stampState.inkCharges,
      introScrollX: introScroll.x,
    }),
  };
})();
