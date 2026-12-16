'use strict';
/* 祝雪溪 · 矢量骨架猪
 *
 * 把原来两张 GIF 换成可按部件驱动的 SVG：
 *   - 动作是部件关键帧（呼吸、眨眼、耳朵抖、走路腿交替、趴睡、打滚……）
 *   - 装扮是挂在锚点上的图层，跟着部件一起变换，所以天然适配所有动作
 *   - 只用 requestAnimationFrame + transform，不依赖 Web Animations API
 *
 * 用法：
 *   const rig = PigRig.create(el, { height: 104 });   // 主场景猪
 *   const prev = PigRig.create(el2, { height: 120, auto: true }); // 衣柜预览
 *   rig.setMode('walk'); rig.setSpeed(50); rig.setDir(-1);
 *   rig.play('roll'); rig.setEquipped({ hat: 'straw_hat' });
 */
const PigRig = (() => {
  const BODY = '#FFD2B1';
  const BODY_TAIL = '#F2BC9C';
  const PINK = '#E6508F';
  const SNOUT = '#FF9FA8';
  const NOSTRIL = '#E6508F';
  const EYE = '#2D2D2B';

  const SLOT_ORDER = ['hat', 'face', 'neck', 'body', 'back', 'tail'];
  const SLOT_LABEL = { hat: '头饰', face: '面部', neck: '颈部', body: '衣服', back: '背包', tail: '尾饰' };

  /* 装扮库：坐标都按猪的 240×190 画布画，猪朝左。
     slot 决定挂在哪里：hat/face 跟头，neck 跟身体前侧，body 跟身体，back 在身后，tail 跟尾巴。 */
  const COSTUMES = {
    straw_hat: {
      name: '草帽', slot: 'hat',
      svg: `<g transform="translate(0 4)">
        <ellipse cx="82" cy="52" rx="47" ry="10" fill="#E7C57C"/>
        <path d="M57 52 C57 30 68 18 82 18 C96 18 107 30 107 52 Z" fill="#F0D28F"/>
        <path d="M57 46 C66 42 98 42 107 46 L107 52 C98 48 66 48 57 52 Z" fill="#D96A86"/>
        <path d="M70 34 C76 30 88 30 94 34" stroke="#E2BE74" stroke-width="2" fill="none" stroke-linecap="round"/>
      </g>`,
    },
    party_hat: {
      name: '派对帽', slot: 'hat',
      svg: `<g transform="translate(0 4)">
        <path d="M92 54 L84 14 L118 54 Z" fill="#74BFEA"/>
        <ellipse cx="101" cy="53" rx="22" ry="6" fill="#5AA9D6"/>
        <circle cx="84" cy="14" r="6" fill="#FFD35C"/>
        <circle cx="93" cy="34" r="2.6" fill="#FFF6C9"/>
        <circle cx="102" cy="43" r="2.6" fill="#FFF6C9"/>
      </g>`,
    },
    flower: {
      name: '小黄花', slot: 'hat',
      svg: `<g transform="translate(52 54) rotate(-18)">
        <circle cx="0" cy="-8" r="6" fill="#FF86AC"/><circle cx="8" cy="-2" r="6" fill="#FF86AC"/>
        <circle cx="5" cy="7" r="6" fill="#FF86AC"/><circle cx="-5" cy="7" r="6" fill="#FF86AC"/>
        <circle cx="-8" cy="-2" r="6" fill="#FF86AC"/><circle cx="0" cy="0" r="4" fill="#FFD35C"/>
      </g>`,
    },
    crown: {
      name: '小皇冠', slot: 'hat',
      svg: `<g transform="translate(0 2)">
        <path d="M58 58 L54 28 L70 41 L82 22 L94 41 L110 28 L106 58 Z" fill="#FFD35C" stroke="#D9A93A" stroke-width="2" stroke-linejoin="round"/>
        <rect x="58" y="50" width="48" height="9" rx="4.5" fill="#F2C044"/>
        <circle cx="82" cy="21" r="4" fill="#FF7FA8"/>
        <circle cx="54" cy="27" r="3.5" fill="#FF7FA8"/>
        <circle cx="110" cy="27" r="3.5" fill="#FF7FA8"/>
        <circle cx="82" cy="54" r="3" fill="#E4576B"/>
      </g>`,
    },
    glasses: {
      name: '圆框眼镜', slot: 'face',
      svg: `<g fill="none" stroke="#4A3B33" stroke-width="3">
        <circle cx="58" cy="106" r="13" fill="#FFFFFF" fill-opacity=".3"/>
        <circle cx="90" cy="118" r="13" fill="#FFFFFF" fill-opacity=".3"/>
        <path d="M71 108 Q 77 112 78 115" stroke-linecap="round"/>
      </g>`,
    },
    sunglasses: {
      name: '墨镜', slot: 'face',
      svg: `<g>
        <path d="M43 96 C49 92 65 92 70 98 L70 110 C64 116 48 116 43 110 Z" fill="#33333A"/>
        <path d="M77 108 C83 104 99 104 104 110 L104 122 C98 128 82 128 77 122 Z" fill="#33333A"/>
        <path d="M70 102 L77 110" stroke="#33333A" stroke-width="4"/>
        <path d="M47 99 L53 97" stroke="#FFFFFF" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/>
      </g>`,
    },
    scarf: {
      name: '红围巾', slot: 'neck',
      svg: `<g>
        <path d="M100 140 C118 132 148 134 166 146 C172 151 170 160 162 162 C140 168 112 162 100 154 C94 149 94 143 100 140 Z" fill="#E4576B"/>
        <path d="M158 148 L176 156 L172 169 L156 162 Z" fill="#D94861"/>
        <path d="M170 158 L181 176 L169 173 L162 160 Z" fill="#D94861"/>
        <path d="M176 170 L171 164 M180 171 L176 165" stroke="#B93C54" stroke-width="3" stroke-linecap="round"/>
        <path d="M104 143 C120 137 144 139 160 148" stroke="#F07A8A" stroke-width="3" fill="none" stroke-linecap="round"/>
      </g>`,
    },
    bell: {
      name: '铃铛项圈', slot: 'neck',
      svg: `<g>
        <path d="M100 143 C118 136 146 138 162 148" stroke="#6B5140" stroke-width="8" fill="none" stroke-linecap="round"/>
        <circle cx="158" cy="161" r="9.5" fill="#FFD35C" stroke="#C9A23C" stroke-width="2"/>
        <path d="M154 161 L162 161" stroke="#9A7523" stroke-width="2" stroke-linecap="round"/>
      </g>`,
    },
    bowtie: {
      name: '蝴蝶结领结', slot: 'neck',
      svg: `<g transform="translate(150 158)">
        <path d="M0 0 L-26 -13 L-26 13 Z" fill="#5B8FD6"/>
        <path d="M0 0 L26 -13 L26 13 Z" fill="#5B8FD6"/>
        <circle cx="0" cy="0" r="7" fill="#4A7CC0"/>
      </g>`,
    },
    overalls: {
      name: '背带裤', slot: 'body',
      svg: `<g>
        <path d="M126 116 C148 110 178 114 196 126 L198 164 C176 172 146 172 128 164 Z" fill="#5B8FD6"/>
        <rect x="126" y="114" width="70" height="11" rx="5.5" fill="#4A7CC0"/>
        <path d="M150 116 L146 92" stroke="#5B8FD6" stroke-width="8" stroke-linecap="round"/>
        <path d="M182 116 L186 96" stroke="#5B8FD6" stroke-width="8" stroke-linecap="round"/>
        <rect x="158" y="136" width="24" height="18" rx="5" fill="#4A7CC0"/>
        <circle cx="150" cy="121" r="3" fill="#FFD35C"/>
        <circle cx="186" cy="121" r="3" fill="#FFD35C"/>
        <path d="M132 165 L132 174 M186 165 L186 174" stroke="#4A7CC0" stroke-width="6" stroke-linecap="round"/>
      </g>`,
    },
    apron: {
      name: '草莓围裙', slot: 'body',
      svg: `<g>
        <path d="M124 118 C148 112 178 116 196 128 L192 168 C168 176 142 174 126 166 Z" fill="#FF9CB4"/>
        <rect x="124" y="116" width="72" height="10" rx="5" fill="#FFC1D0"/>
        <path d="M190 124 C198 128 200 136 194 142" stroke="#FFC1D0" stroke-width="6" fill="none" stroke-linecap="round"/>
        <rect x="148" y="138" width="28" height="22" rx="7" fill="#FFF3F5"/>
        <circle cx="162" cy="149" r="6" fill="#E4576B"/>
        <path d="M158 144 L162 139 L166 144" fill="#5FA96B"/>
        <path d="M130 164 C152 170 172 170 190 164" stroke="#FFFFFF" stroke-width="3" fill="none" stroke-opacity=".7"/>
      </g>`,
    },
    backpack: {
      name: '小书包', slot: 'back',
      svg: `<g>
        <rect x="176" y="64" width="42" height="56" rx="14" fill="#7FAE6B"/>
        <rect x="182" y="88" width="30" height="24" rx="8" fill="#6C9A59"/>
        <rect x="190" y="58" width="14" height="10" rx="4" fill="#5C874B"/>
        <circle cx="208" cy="100" r="3.6" fill="#FFD35C"/>
        <path d="M184 74 C196 70 208 70 218 74" stroke="#8FBE7A" stroke-width="3" fill="none"/>
      </g>`,
    },
    wings: {
      name: '小翅膀', slot: 'back',
      svg: `<g>
        <path d="M198 66 C218 40 240 50 234 72 C230 88 210 92 198 86 Z" fill="#FFFFFF" stroke="#EADFD2" stroke-width="2"/>
        <path d="M200 88 C218 80 230 88 224 102 C219 112 204 108 198 98 Z" fill="#FFF4E8" stroke="#EADFD2" stroke-width="2"/>
      </g>`,
    },
    cape: {
      name: '小披风', slot: 'back',
      svg: `<g>
        <path d="M132 74 C168 70 206 88 214 114 C218 136 210 156 198 168 L176 154 C186 136 180 110 150 100 Z" fill="#E4576B"/>
        <path d="M144 80 C170 78 198 92 206 112" stroke="#F07A8A" stroke-width="3" fill="none" stroke-linecap="round"/>
        <circle cx="136" cy="77" r="5" fill="#FFD35C"/>
      </g>`,
    },
    tail_bow: {
      name: '尾巴蝴蝶结', slot: 'tail',
      svg: `<g transform="translate(222 68) rotate(-10)">
        <path d="M0 2 C-12 -8 -20 6 -8 12 C-3 14 0 8 0 2 Z" fill="#FF7FA8"/>
        <path d="M0 2 C12 -8 20 6 8 12 C3 14 0 8 0 2 Z" fill="#FF7FA8"/>
        <circle cx="0" cy="5" r="3.6" fill="#E4576B"/>
      </g>`,
    },
  };

  const COSTUME_LIST = Object.keys(COSTUMES).map((id) => ({ id, name: COSTUMES[id].name, slot: COSTUMES[id].slot }));

  const DURATION = {
    hop: 800, roll: 1150, pet: 1350, sit: 2700, eat: 2900,
    sniff: 2500, stretch: 2100, dance: 2600, look: 2400, shake: 950,
  };
  const CONTENT_H = 157;          // 从耳尖到脚底的设计高度
  const PIVOT_X = 120, PIVOT_Y = 186;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const ease = (t) => t * t * (3 - 2 * t);

  /* 猪的画布。所有部件都要能单独变换，所以不用一整张图。
     造型尽量贴近原来的 GIF：头身连成一块圆滚滚的豆形，粉耳朵是粗线条勾出来的，
     四条短腿、卷尾巴，鼻头微微歪着。 */
  function markup() {
    return `<svg class="pr-svg" viewBox="0 0 240 190" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <ellipse class="pr-shadow" cx="120" cy="185" rx="64" ry="6.5" fill="#2D4623" fill-opacity=".16"/>
  <g class="pr-root">
    <g class="pr-slot-back"></g>
    <g class="pr-tail">
      <path d="M198 86 C206 72 218 62 228 68 C238 75 235 92 224 92 C216 92 213 83 221 79" fill="none" stroke="${BODY_TAIL}" stroke-width="5.5" stroke-linecap="round"/>
      <g class="pr-slot-tail"></g>
    </g>
    <g class="pr-leg pr-leg-3"><rect x="144" y="140" width="24" height="46" rx="12" fill="${BODY}"/></g>
    <g class="pr-leg pr-leg-4"><rect x="180" y="144" width="22" height="42" rx="11" fill="${BODY}"/></g>
    <rect class="pr-udder" x="108" y="146" width="16" height="32" rx="8" fill="#F8A6A6"/>
    <path class="pr-body" d="M106 54 C146 46 186 58 202 82 C214 100 212 130 196 148 C182 163 158 168 136 164 C122 162 110 156 102 148 Z" fill="${BODY}"/>
    <ellipse cx="142" cy="150" rx="56" ry="14" fill="#F3B997" fill-opacity=".38"/>
    <g class="pr-slot-body"></g>
    <g class="pr-leg pr-leg-1"><rect x="36" y="140" width="24" height="46" rx="12" fill="${BODY}"/></g>
    <g class="pr-leg pr-leg-2"><rect x="74" y="144" width="22" height="42" rx="11" fill="${BODY}"/></g>
    <g class="pr-slot-neck"></g>
    <g class="pr-head">
      <g class="pr-ear pr-ear-back">
        <path d="M56 76 C38 68 34 46 50 39 C64 33 77 44 73 60" fill="none" stroke="${PINK}" stroke-width="9.5" stroke-linecap="round"/>
      </g>
      <path d="M22 112 C20 84 42 61 73 59 C102 57 125 74 126 102 C127 130 106 153 76 154 C48 155 26 138 22 112 Z" fill="${BODY}"/>
      <ellipse cx="38" cy="128" rx="10" ry="6" fill="#FFA39A" fill-opacity=".42"/>
      <g class="pr-ear pr-ear-front">
        <path d="M104 86 C99 70 113 59 126 67 C137 75 134 92 120 95" fill="none" stroke="${PINK}" stroke-width="9.5" stroke-linecap="round"/>
      </g>
      <g class="pr-eye pr-eye-1"><ellipse cx="58" cy="106" rx="6.2" ry="7.2" fill="${EYE}" transform="rotate(-8 58 106)"/></g>
      <g class="pr-eye pr-eye-2"><ellipse cx="90" cy="118" rx="6.2" ry="7.2" fill="${EYE}" transform="rotate(-8 90 118)"/></g>
      <g class="pr-snout" transform="rotate(-12 64 144)">
        <ellipse cx="64" cy="144" rx="26" ry="17" fill="${SNOUT}"/>
        <ellipse cx="55" cy="142" rx="3.8" ry="5.6" fill="${NOSTRIL}"/>
        <ellipse cx="74" cy="146" rx="3.8" ry="5.6" fill="${NOSTRIL}"/>
      </g>
      <g class="pr-slot-face"></g>
      <g class="pr-slot-hat"></g>
    </g>
  </g>
</svg>`;
  }

  function create(container, opts = {}) {
    container.classList.add('pig-rig');
    container.innerHTML = markup();
    const svg = container.querySelector('.pr-svg');
    const q = (s) => svg.querySelector(s);
    const parts = {
      root: q('.pr-root'),
      shadow: q('.pr-shadow'),
      head: q('.pr-head'),
      earB: q('.pr-ear-back'),
      earF: q('.pr-ear-front'),
      eye1: q('.pr-eye-1'),
      eye2: q('.pr-eye-2'),
      tail: q('.pr-tail'),
      legs: [q('.pr-leg-1'), q('.pr-leg-2'), q('.pr-leg-3'), q('.pr-leg-4')],
      slots: {
        back: q('.pr-slot-back'), body: q('.pr-slot-body'), neck: q('.pr-slot-neck'),
        tail: q('.pr-slot-tail'), face: q('.pr-slot-face'), hat: q('.pr-slot-hat'),
      },
    };

    const LEG_PIVOT = [[48, 142], [85, 146], [156, 142], [191, 146]];
    const state = {
      mode: 'idle', speed: 0, dir: 1, t: 0, phase: 0,
      action: null, blink: 0, blinkIn: rand(2, 5), earTwitch: 0, earIn: rand(2, 6),
      equipped: {}, raf: 0, last: 0, destroyed: false,
    };

    const height = opts.height || 104;
    let metrics = { ox: 0, oy: 0 };

    function setHeight(h) {
      const s = h / CONTENT_H;
      const w = 240 * s, ht = 190 * s;
      container.style.width = w.toFixed(1) + 'px';
      container.style.height = ht.toFixed(1) + 'px';
      svg.setAttribute('width', w.toFixed(1));
      svg.setAttribute('height', ht.toFixed(1));
      metrics = { ox: -3 * s, oy: -2 * s };
      return metrics;
    }

    function setEquipped(map) {
      const raw = map || {};
      const next = {};
      for (const slot of SLOT_ORDER) {
        const id2 = raw[slot];
        if (id2 && COSTUMES[id2] && COSTUMES[id2].slot === slot) next[slot] = id2;
      }
      const key = SLOT_ORDER.map((s) => next[s] || '').join('|');
      if (key === SLOT_ORDER.map((s) => state.equipped[s] || '').join('|')) return;
      state.equipped = next;
      for (const slot of SLOT_ORDER) {
        parts.slots[slot].innerHTML = next[slot] ? COSTUMES[next[slot]].svg : '';
      }
    }

    function setMode(mode) {
      if (mode === 'idle' || mode === 'walk' || mode === 'sleep') state.mode = mode;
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
      return ms;
    }
    function isBusy() { return !!state.action; }
    function actionName() { return state.action ? state.action.name : ''; }

    function ambient() {
      const t = state.t;
      if (state.mode === 'sleep') {
        const b = Math.sin(t * 1.25);
        return {
          ty: 15, sx: 1.06, sy: 0.72 + 0.012 * b, rot: 0,
          headRot: 8, headY: 10, eye: 0.05, tail: -8,
          legs: [62, 66, -58, -62], earB: -14, earF: 12, shadow: 1.12,
        };
      }
      if (state.mode === 'walk') {
        const s = Math.sin(state.phase);
        return {
          ty: -1.2 * Math.abs(s), sx: 1, sy: 1 + 0.008 * Math.sin(state.phase * 2),
          rot: s * 1.2, headRot: s * 2, headY: Math.sin(state.phase * 2) * 1.2,
          tail: Math.sin(state.phase * 2.4) * 14,
          legs: [s * 20, -s * 20, -s * 18, s * 18],
          earB: 3, earF: -3, shadow: 1,
        };
      }
      const b = Math.sin(t * 2.1);
      const tw = state.earTwitch > 0 ? Math.sin(t * 34) * 11 : 0;
      return {
        ty: 0, sx: 1 - 0.004 * b, sy: 1 + 0.008 * b,
        rot: Math.sin(t * 0.7) * 0.7,
        headRot: Math.sin(t * 1.05) * 1.6, headY: 0,
        tail: Math.sin(t * 2.4) * 7,
        legs: [0, 0, 0, 0],
        earB: tw, earF: -tw * 0.6, shadow: 1,
      };
    }

    function actionPose(k) {
      const a = state.action;
      const base = { legs: [0, 0, 0, 0], earB: 0, earF: 0, shadow: 1 };
      if (!a) return null;
      if (a.name === 'hop') {
        let ty = 0, sx = 1, sy = 1, legs = [0, 0, 0, 0], eye = 1, shadow = 1, shadowAlpha = 1;
        if (k < 0.18) {
          const q = k / 0.18;
          sy = 1 - 0.18 * ease(q); sx = 1 + 0.12 * ease(q);
          legs = [-12, 12, -10, 10];
        } else if (k < 0.62) {
          const q = (k - 0.18) / 0.44, air = Math.sin(q * Math.PI);
          ty = -56 * air; sy = 1 + 0.06 * air; sx = 1 - 0.03 * air;
          legs = [-28, -28, 24, 24]; eye = 0.85;
          shadow = 1 - 0.3 * air; shadowAlpha = 1 - 0.5 * air;
        } else if (k < 0.8) {
          const q = (k - 0.62) / 0.18, s = Math.sin(q * Math.PI);
          sy = 1 - 0.14 * s; sx = 1 + 0.1 * s;
        } else {
          const q = (k - 0.8) / 0.2;
          sy = 1 - 0.03 * (1 - q);
        }
        return { ...base, ty, sx, sy, rot: 0, legs, eye, shadow, shadowAlpha, headRot: 0, headY: 0, tail: 0 };
      }
      if (a.name === 'roll') {
        const e = ease(k);
        return {
          ...base,
          ty: -10 * Math.sin(k * Math.PI), rot: -360 * e, sx: 1, sy: 1,
          pivotX: 120, pivotY: 140,
          legs: [45, 55, -45, -55], eye: 0.3, headRot: 0, headY: 0, tail: 0,
        };
      }
      if (a.name === 'pet') {
        return {
          ...base,
          ty: -3 * Math.abs(Math.sin(k * Math.PI * 2)),
          rot: Math.sin(k * Math.PI * 6) * 1.5,
          headRot: -7 + Math.sin(k * Math.PI * 4) * 4, headY: 0,
          eye: 0.2, tail: 20 * Math.sin(state.t * 9),
          legs: [-6, 6, 4, -4], earB: -6, earF: 8,
        };
      }
      if (a.name === 'sit') {
        const e = k < 0.15 ? ease(k / 0.15) : k > 0.85 ? 1 - ease((k - 0.85) / 0.15) : 1;
        return {
          ...base,
          ty: 12 * e, sx: 1 + 0.03 * e, sy: 1 - 0.14 * e, rot: -10 * e,
          legs: [0, 0, 78 * e, 78 * e], headRot: -5 * e, headY: 0,
          eye: 1 - 0.2 * e, tail: 6, shadow: 1 + 0.1 * e,
        };
      }
      if (a.name === 'eat') {
        const e = k < 0.2 ? ease(k / 0.2) : k > 0.8 ? 1 - ease((k - 0.8) / 0.2) : 1;
        return {
          ...base,
          ty: 0, rot: 4 * e, sx: 1, sy: 1,
          headRot: 22 * e + Math.sin(k * Math.PI * 8) * 3 * e, headY: 13 * e,
          eye: 0.55, tail: Math.sin(state.t * 5) * 10 * e, legs: [0, 0, -4 * e, 4 * e],
        };
      }
      if (a.name === 'sniff') {
        const e = k < 0.18 ? ease(k / 0.18) : k > 0.82 ? 1 - ease((k - 0.82) / 0.18) : 1;
        const scratch = Math.sin(k * Math.PI * 12) * 22 * e;
        return {
          ...base,
          ty: 0, rot: 3 * e, sx: 1, sy: 1,
          headRot: 18 * e + Math.sin(k * Math.PI * 6) * 2, headY: 15 * e,
          legs: [scratch, -scratch, 8 * e, -8 * e],
          eye: 0.8, tail: Math.sin(state.t * 6) * 14,
        };
      }
      if (a.name === 'stretch') {
        const e = k < 0.22 ? ease(k / 0.22) : k > 0.75 ? 1 - ease((k - 0.75) / 0.25) : 1;
        return {
          ...base,
          ty: -2 * e, rot: -4 * e, sx: 1 + 0.06 * e, sy: 1 - 0.06 * e,
          headRot: -14 * e, headY: -2 * e,
          legs: [-38 * e, -30 * e, 8 * e, 5 * e],
          eye: 0.5, tail: 12 * Math.sin(state.t * 2.5),
        };
      }
      if (a.name === 'dance') {
        const s = Math.sin(k * Math.PI * 6);
        return {
          ...base,
          ty: -3 * Math.abs(s), rot: s * 6, sx: 1 + 0.02 * Math.abs(s), sy: 1 - 0.01 * Math.abs(s),
          headRot: -s * 5, headY: 0,
          legs: [s * 16, -s * 16, -s * 12, s * 12],
          eye: 0.85, tail: 22 * Math.sin(state.t * 9), earB: -s * 5, earF: s * 5,
        };
      }
      if (a.name === 'look') {
        const e = k < 0.12 ? ease(k / 0.12) : k > 0.88 ? 1 - ease((k - 0.88) / 0.12) : 1;
        const turn = Math.sin(k * Math.PI * 4) * e;            // 左看右看两次
        return {
          ...base,
          ty: 0, rot: 0, sx: 1, sy: 1,
          headRot: turn * 8, headY: -Math.abs(turn) * 2,
          eye: 0.95, tail: Math.sin(state.t * 3.5) * 9,
          legs: [turn * 3, -turn * 3, 0, 0],
          earB: turn * 5, earF: -turn * 5,
        };
      }
      if (a.name === 'shake') {
        const s = Math.sin(k * Math.PI * 18) * (1 - k * 0.7);
        return {
          ...base,
          ty: -2 * Math.abs(s), rot: s * 3.5, sx: 1 + 0.02 * Math.abs(s), sy: 1 - 0.012 * Math.abs(s),
          headRot: s * 4, headY: 0,
          legs: [s * 4, -s * 4, -s * 3, s * 3],
          eye: 0.7, tail: s * 20, earB: -s * 11, earF: s * 11,
        };
      }
      return null;
    }

    function applyPose(p) {
      const px = p.pivotX == null ? PIVOT_X : p.pivotX;
      const py = p.pivotY == null ? PIVOT_Y : p.pivotY;
      const f = (v) => (Number(v) || 0).toFixed(2);
      parts.root.setAttribute('transform',
        `translate(${px} ${py}) translate(0 ${f(p.ty)}) rotate(${f(p.rot)}) scale(${(p.sx || 1).toFixed(3)} ${(p.sy || 1).toFixed(3)}) translate(${-px} ${-py})`);
      parts.head.setAttribute('transform', `translate(0 ${f(p.headY)}) rotate(${f(p.headRot)} 108 130)`);
      parts.earB.setAttribute('transform', `rotate(${f(p.earB)} 58 66)`);
      parts.earF.setAttribute('transform', `rotate(${f(p.earF)} 110 88)`);
      parts.tail.setAttribute('transform', `rotate(${f(p.tail)} 200 86)`);
      const eye = clamp(p.eye == null ? 1 : p.eye, 0.04, 1);
      parts.eye1.setAttribute('transform', `translate(58 106) scale(1 ${eye.toFixed(2)}) translate(-58 -106)`);
      parts.eye2.setAttribute('transform', `translate(90 118) scale(1 ${eye.toFixed(2)}) translate(-90 -118)`);
      for (let i = 0; i < 4; i++) {
        const a = p.legs ? p.legs[i] : 0;
        const [lx, ly] = LEG_PIVOT[i];
        parts.legs[i].setAttribute('transform', `rotate(${f(a)} ${lx} ${ly})`);
      }
      const sh = p.shadow == null ? 1 : p.shadow;
      parts.shadow.setAttribute('transform', `translate(120 184) scale(${sh.toFixed(2)} 1) translate(-120 -184)`);
      const alpha = 0.18 * (p.shadowAlpha == null ? 1 : p.shadowAlpha);
      parts.shadow.setAttribute('fill-opacity', alpha.toFixed(3));
    }

    function update(dt) {
      if (state.destroyed) return;
      const step = clamp(dt || 0.016, 0, 0.06);
      state.t += step;
      if (state.mode === 'walk') state.phase += Math.max(40, state.speed) * step * 0.075;
      if (state.blinkIn > 0) {
        state.blinkIn -= step;
        if (state.blinkIn <= 0) { state.blink = 0.13; state.blinkIn = rand(2.4, 6); }
      }
      if (state.blink > 0) state.blink -= step;
      if (state.earIn > 0) {
        state.earIn -= step;
        if (state.earIn <= 0) { state.earTwitch = 0.35; state.earIn = rand(2.5, 6.5); }
      }
      if (state.earTwitch > 0) state.earTwitch -= step;

      const base = ambient();
      let pose = base;
      if (state.action) {
        state.action.t += step;
        const k = clamp(state.action.t / state.action.dur, 0, 1);
        const ap = actionPose(k);
        if (ap) pose = { ...base, ...ap };
        if (k >= 1) state.action = null;
      }
      if (pose.eye == null) pose.eye = state.blink > 0 ? 0.08 : 1;
      if (state.mode === 'sleep' && !state.action) pose.eye = 0.05;
      applyPose(pose);
    }

    setHeight(height);
    container.style.setProperty('--dir', '1');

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
      el: container, svg, setHeight, setEquipped, setMode, setSpeed, setDir,
      play, isBusy, actionName, update, destroy, metrics: () => metrics,
    };
  }

  return { create, COSTUMES, COSTUME_LIST, SLOT_ORDER, SLOT_LABEL, PALETTE: { BODY, PINK, SNOUT, EYE } };
})();
