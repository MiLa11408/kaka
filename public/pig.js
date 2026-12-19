'use strict';
/* 祝雪溪 · GIF 猪 + 装扮贴图
 *
 * 底图用原版 GIF（站立待机 / 走路 / 趴睡 / 翻倒打滚），保留原来的画风和动作；
 * 装扮是 AI 生成的透明贴图，按锚点叠在猪身上，猪做动作时一起动。
 * 锚点用「内容高度 ch 为单位的相对坐标」，所以换姿势（走路帧）也能对齐。
 *
 * 用法：
 *   const rig = PigRig.create(el, { height: 104 });          // 主场景猪
 *   const prev = PigRig.create(el2, { height: 120, auto: true }); // 衣柜预览
 *   rig.setMode('walk'); rig.setSpeed(50); rig.setDir(-1);
 *   rig.play('roll'); rig.setEquipped({ hat: 'straw_hat' });
 */
const PigRig = (() => {
  const SLOT_ORDER = ['hat', 'face', 'neck', 'body', 'back', 'tail'];
  const SLOT_LABEL = { hat: '头饰', face: '面部', neck: '颈部', body: '衣服', back: '背包', tail: '尾饰' };
  const Z_ORDER = { body: 1, tail: 2, neck: 3, face: 4, hat: 5 };   // 前层里的绘制顺序（大的盖小的）

  /* 装扮库：id 与后端 / 旧数据保持一致，只换美术素材。
     u/v/w 都按「内容高度」归一化：x = cx + u*ch，y = cy + v*ch，宽 = w*ch。
     walk 是走路帧的额外偏移（走路 GIF 的猪身包围盒更宽，头的位置相对靠右）。 */
  const COSTUMES = {
    straw_hat:        { name: '草帽',       slot: 'hat',  u: 0.393, v: 0.115, w: 0.578, rot: -3,  walk: [0.16, -0.04] },
    party_hat:        { name: '派对帽',     slot: 'hat',  u: 0.370, v: 0.005, w: 0.231, rot: -5,  walk: [0.16, -0.04] },
    crown:            { name: '小皇冠',     slot: 'hat',  u: 0.393, v: 0.055, w: 0.231, rot: -3,  walk: [0.16, -0.04] },
    flower:           { name: '小黄花',     slot: 'hat',  u: 0.197, v: 0.170, w: 0.150, rot: -10, walk: [0.16, -0.04] },
    glasses:          { name: '圆框眼镜',   slot: 'face', u: 0.318, v: 0.455, w: 0.485, rot: 11,  walk: [0.16, -0.04] },
    sunglasses:       { name: '墨镜',       slot: 'face', u: 0.318, v: 0.455, w: 0.485, rot: 11,  walk: [0.16, -0.04] },
    scarf:            { name: '红围巾',     slot: 'neck', u: 0.231, v: 0.740, w: 0.439, rot: 0,   walk: [0.17, -0.09] },
    bell:             { name: '铃铛项圈',   slot: 'neck', u: 0.243, v: 0.720, w: 0.393, rot: 0,   walk: [0.17, -0.09] },
    bowtie:           { name: '蝴蝶结领结', slot: 'neck', u: 0.243, v: 0.770, w: 0.231, rot: 8,   walk: [0.17, -0.09] },
    overalls:         { name: '背带裤',     slot: 'body', u: 0.393, v: 0.700, w: 0.370, rot: 0,   walk: [0.10, -0.03] },
    apron:            { name: '草莓围裙',   slot: 'body', u: 0.370, v: 0.700, w: 0.370, rot: 0,   walk: [0.10, -0.03] },
    backpack:         { name: '小书包',     slot: 'back', u: 1.029, v: 0.250, w: 0.416, rot: 10,  behind: true, walk: [0.10, 0] },
    wings:            { name: '小翅膀',     slot: 'back', u: 0.671, v: 0.210, w: 0.694, rot: 0,   walk: [0.10, -0.02] },
    cape:             { name: '小披风',     slot: 'back', u: 0.994, v: 0.430, w: 0.601, rot: 0,   behind: true, walk: [0.12, 0] },
    tail_bow:         { name: '尾巴蝴蝶结', slot: 'tail', u: 1.029, v: 0.080, w: 0.185, rot: -8,  walk: [0.12, 0] },
  };
  const COSTUME_LIST = Object.keys(COSTUMES).map((id) => ({ id, name: COSTUMES[id].name, slot: COSTUMES[id].slot }));

  /* 每种姿势的底图与内容框（与原版 0.5 的 PIG_METRICS 一致，保证猪脚贴地、大小不跳） */
  const MODES = {
    idle:  { src: 'assets/pig_stand.gif', w: 512, h: 512, cx: 21, cy: 65, cw: 482, ch: 417 },
    walk:  { src: 'assets/walk.gif',      w: 347, h: 304, cx: 26, cy: 72, cw: 307, ch: 219 },
    sleep: { src: 'assets/pig_sleep.gif', w: 512, h: 512, cx: 21, cy: 65, cw: 482, ch: 417 },
    roll:  { src: 'assets/pig_flop.gif',  w: 512, h: 512, cx: 21, cy: 65, cw: 482, ch: 417 },
  };

  const DURATION = {
    hop: 800, roll: 1770, pet: 1350, sit: 2700, eat: 2900,
    sniff: 2500, stretch: 2100, dance: 2600, look: 2400, shake: 950,
  };

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const easeOut = (t) => 1 - (1 - t) * (1 - t);
  const easeInOut = (t) => t * t * (3 - 2 * t);
  const env = (k, edge) => Math.min(1, k * edge, (1 - k) * edge);   // 首尾渐入渐出

  /* 预加载底图和装扮，切姿势/换装时不闪 */
  (function preload() {
    if (typeof Image === 'undefined') return;
    for (const k in MODES) { const im = new Image(); im.src = MODES[k].src; }
    for (const id in COSTUMES) { const im = new Image(); im.src = 'assets/costumes/' + id + '.png'; }
  })();

  /* 动作的整身变换（% / 度 / 倍率）；装扮和底图都在 stage 里，一起动 */
  function actionPose(name, k) {
    switch (name) {
      case 'hop': {
        if (k < 0.18) { const e = easeOut(k / 0.18); return { sy: 1 - 0.14 * e, sx: 1 + 0.08 * e }; }
        if (k < 0.52) {
          const u = (k - 0.18) / 0.34;
          const lift = Math.sin(Math.PI * u);
          return { ty: -26 * lift, sy: 1 + 0.07 * lift, sx: 1 - 0.04 * lift };
        }
        if (k < 0.68) { const e = Math.sin(Math.PI * (k - 0.52) / 0.16); return { sy: 1 - 0.10 * e, sx: 1 + 0.06 * e }; }
        return {};
      }
      case 'pet': {
        const e = Math.sin(Math.PI * k);
        return {
          rot: Math.sin(k * Math.PI * 5) * 6 * e,
          sy: 1 + 0.05 * e, sx: 1 + 0.03 * e,
          ty: -1.5 * Math.abs(Math.sin(k * Math.PI * 3)) * e,
        };
      }
      case 'sit': {
        const down = k < 0.14 ? easeOut(k / 0.14) : (k > 0.86 ? 1 - easeInOut((k - 0.86) / 0.14) : 1);
        return { sy: 1 - 0.16 * down, sx: 1 + 0.09 * down };
      }
      case 'eat': {
        const e = env(k, 8);
        const bob = 0.5 - 0.5 * Math.cos(k * Math.PI * 12);
        return { sy: 1 - 0.06 * bob * e, sx: 1 + 0.03 * bob * e, rot: -2 * bob * e };
      }
      case 'sniff': {
        const e = Math.sin(Math.PI * k);
        const bob = Math.abs(Math.sin(k * Math.PI * 7));
        return { rot: -3.5 * e, sy: 1 - 0.035 * bob * e, tx: 1.5 * e };
      }
      case 'stretch': {
        const up = k < 0.35 ? easeOut(k / 0.35) : (k < 0.62 ? 1 : 1 - easeInOut((k - 0.62) / 0.38));
        return { sy: 1 + 0.11 * up, sx: 1 - 0.045 * up };
      }
      case 'dance': {
        const e = env(k, 6);
        const s = Math.sin(k * Math.PI * 6);
        return { rot: s * 9 * e, ty: -4.5 * Math.abs(s) * e, sy: 1 + 0.03 * Math.abs(s) * e };
      }
      case 'look': {
        const e = env(k, 5);
        const s = Math.sin(k * Math.PI * 4);
        return { rot: s * 3.5 * e, tx: s * 3 * e };
      }
      case 'shake': {
        const e = Math.sin(Math.PI * k);
        const s = Math.sin(k * Math.PI * 10);
        return { rot: s * 4 * e, sx: 1 - 0.02 * e };
      }
      default:
        return {};
    }
  }

  function markup() {
    return `<div class="pg-stage">
  <div class="pg-layer pg-back"></div>
  <img class="pg-pig" alt="" draggable="false">
  <div class="pg-layer pg-front"></div>
</div>`;
  }

  function create(container, opts = {}) {
    container.classList.add('pig-rig');
    container.innerHTML = markup();
    const stage = container.querySelector('.pg-stage');
    const pigImg = container.querySelector('.pg-pig');
    const backLayer = container.querySelector('.pg-back');
    const frontLayer = container.querySelector('.pg-front');

    const state = {
      mode: 'idle', height: opts.height || 104, speed: 0, dir: 1,
      t: 0, phase: 0, action: null, equipped: {}, eqKey: null,
      items: [], raf: 0, last: 0, destroyed: false,
    };
    let metrics = { ox: 0, oy: 0 };

    function applySize() {
      const m = MODES[state.mode] || MODES.idle;
      const s = state.height / m.ch;
      container.style.width = (m.w * s).toFixed(1) + 'px';
      container.style.height = (m.h * s).toFixed(1) + 'px';
      metrics = {
        ox: -((m.cx + m.cw / 2) - m.w / 2) * s,
        oy: (m.h - (m.cy + m.ch)) * s - 3,
      };
    }

    function layout() {
      const m = MODES[state.mode] || MODES.idle;
      const isWalk = state.mode === 'walk';
      for (const it of state.items) {
        const a = it.anchor;
        let u = a.u, v = a.v;
        if (isWalk && a.walk) { u += a.walk[0]; v += a.walk[1]; }
        it.el.style.left = ((m.cx + u * m.ch) / m.w * 100).toFixed(2) + '%';
        it.el.style.top = ((m.cy + v * m.ch) / m.h * 100).toFixed(2) + '%';
        it.el.style.width = (a.w * m.ch / m.w * 100).toFixed(2) + '%';
        it.el.style.transform = `translate(-50%,-50%) rotate(${a.rot || 0}deg)`;
      }
    }

    function syncLayers() {
      const hide = state.mode === 'sleep' || (state.action && state.action.name === 'roll');
      backLayer.classList.toggle('pg-hide', hide);
      frontLayer.classList.toggle('pg-hide', hide);
    }

    function setHeight(h) {
      state.height = h || state.height;
      applySize();
      layout();
      return { ...metrics };
    }

    function setEquipped(map) {
      const raw = map || {};
      const next = {};
      for (const slot of SLOT_ORDER) {
        const id = raw[slot];
        if (id && COSTUMES[id] && COSTUMES[id].slot === slot) next[slot] = id;
      }
      const key = SLOT_ORDER.map((s) => next[s] || '').join('|');
      if (key === state.eqKey) return;
      state.eqKey = key;
      state.equipped = next;
      frontLayer.innerHTML = '';
      backLayer.innerHTML = '';
      state.items = [];
      const front = [];
      for (const slot of SLOT_ORDER) {
        const id = next[slot];
        if (!id) continue;
        const a = COSTUMES[id];
        const img = document.createElement('img');
        img.className = 'pg-item';
        img.src = 'assets/costumes/' + id + '.png';
        img.alt = '';
        img.draggable = false;
        const rec = { el: img, anchor: a, slot };
        state.items.push(rec);
        if (a.behind) backLayer.appendChild(img);
        else front.push(rec);
      }
      front.sort((x, y) => (Z_ORDER[x.slot] || 0) - (Z_ORDER[y.slot] || 0));
      for (const rec of front) frontLayer.appendChild(rec.el);
      layout();
    }

    function setMode(mode) {
      if (!MODES[mode] || state.mode === mode) return;
      state.mode = mode;
      applySize();
      if (!(state.action && state.action.name === 'roll')) pigImg.src = MODES[mode].src;
      layout();
      syncLayers();
    }

    function setSpeed(v) { state.speed = Math.max(0, Number(v) || 0); }

    function setDir(d) {
      const dir = d < 0 ? -1 : 1;
      if (dir === state.dir) return;
      state.dir = dir;
      container.style.setProperty('--dir', String(dir));
    }

    function play(name) {
      const ms = DURATION[name];
      if (!ms) return 0;
      state.action = { name, t: 0, dur: ms / 1000 };
      if (name === 'roll') pigImg.src = MODES.roll.src;
      syncLayers();
      return ms;
    }

    function isBusy() { return !!state.action; }
    function actionName() { return state.action ? state.action.name : ''; }

    function update(dt) {
      if (state.destroyed) return;
      const step = clamp(dt || 0.016, 0, 0.06);
      state.t += step;
      let tx = 0, ty = 0, sx = 1, sy = 1, rot = 0;

      const rolling = state.action && state.action.name === 'roll';
      if (!rolling) {
        if (state.mode === 'walk') {
          state.phase += Math.max(40, state.speed) * step * 0.085;
          const s = Math.sin(state.phase);
          ty = -2.4 * Math.abs(s);
          rot = s * 1.4;
          sy = 1 + 0.015 * Math.sin(state.phase * 2);
          sx = 1 - 0.008 * Math.sin(state.phase * 2);
        } else if (state.mode === 'sleep') {
          const b = Math.sin(state.t * 1.3);
          sy = 1 + 0.008 * b;
          sx = 1 - 0.004 * b;
        } else if (state.mode === 'idle') {
          const b = Math.sin(state.t * 2.0);
          sy = 1 + 0.010 * b;
          sx = 1 - 0.006 * b;
          rot = Math.sin(state.t * 0.8) * 0.6;
        }
      }

      if (state.action) {
        state.action.t += step;
        const k = clamp(state.action.t / state.action.dur, 0, 1);
        const a = actionPose(state.action.name, k);
        tx += a.tx || 0; ty += a.ty || 0; rot += a.rot || 0;
        sx *= a.sx || 1; sy *= a.sy || 1;
        if (state.action.t >= state.action.dur) {
          const wasRoll = state.action.name === 'roll';
          state.action = null;
          if (wasRoll) { pigImg.src = MODES[state.mode].src; syncLayers(); }
        }
      }

      stage.style.transform = `translate(${tx.toFixed(2)}%, ${ty.toFixed(2)}%) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
    }

    pigImg.src = MODES.idle.src;
    container.style.setProperty('--dir', '1');
    applySize();

    if (opts.auto) {
      const step = (ts) => {
        if (state.destroyed) return;
        const last = state.last || ts;
        state.last = ts;
        update((ts - last) / 1000);
        state.raf = requestAnimationFrame(step);
      };
      state.raf = requestAnimationFrame(step);
    }

    function destroy() {
      state.destroyed = true;
      if (state.raf) cancelAnimationFrame(state.raf);
      container.innerHTML = '';
      container.classList.remove('pig-rig');
    }

    return {
      el: container, setHeight, setEquipped, setMode, setSpeed, setDir,
      play, isBusy, actionName, update, destroy, metrics: () => ({ ...metrics }),
    };
  }

  return { create, COSTUMES, COSTUME_LIST, SLOT_ORDER, SLOT_LABEL };
})();
