import React, { useEffect, useRef, useState } from 'react';
import avatarUrl from './assets/avatar.png';
import walkUrl from './assets/avatar-walk.png';
import walk2Url from './assets/avatar-walk-2.png';

// player sprites (native pixels), drawn 1:1 with smoothing off.
// front view when standing still; two-frame side-view walk (faces right):
// stride, then passing step.
const loadImg = src => (typeof Image !== 'undefined' ? Object.assign(new Image(), { src }) : null);
const SPRITES = {
  idle: { img: loadImg(avatarUrl), w: 34, h: 72 },
  walk: [
    { img: loadImg(walkUrl), w: 36, h: 72 },
    { img: loadImg(walk2Url), w: 36, h: 72 },
  ],
};
const WALK_TICKS = 8; // game frames per walk frame

// palette (matches App.jsx light "daytime" theme). bg = outline ink.
const P = {
  bg: '#2B2540', panel: '#FFFFFF', panel2: '#FFF0D4', line: '#EADBC0',
  border: '#2B2540', borderHi: '#9C8FC4', ink: '#2B2540', white: '#FFFFFF',
  sub: '#55506A', dim: '#8A839C', faint: '#C9C1DA',
  hi: '#1F1B2E', orange: '#FFA93B', yellow: '#FFD54A', yellowDeep: '#F2B92E',
  grass: '#7ACB6A', grassHi: '#8ED67D', grassDeep: '#3F9A4C',
  dirt: '#8A5532', dirtHi: '#94603C', dirtDark: '#5E3A22',
  brick: '#E58A52', brickDeep: '#B9612F', lava: '#FF6B4A', lavaDeep: '#D9412A',
};

const DISPLAY = "'Pixelify Sans', system-ui, sans-serif";
const MONO = "'Space Mono', 'Courier New', monospace";

const GRAV = 0.8;
const MOVE = 3.6;
const JUMP = -14;
const H = 360; // logical canvas height (css px) — tall enough for the avatar on the top ledge
const SAFE_X = 70; // start pad — the only safe ground when the floor is lava

// course settings per level. rise = [first, last] ledge height above ground,
// dip = how far every other ledge drops, moving = 1-based ledges that slide.
const LEVELS = {
  easy:   { label: 'EASY',   n: 5, rise: [60, 150], dip: 0,  minW: 70, maxW: 140, goalUp: 170, moving: [],     lava: false },
  medium: { label: 'MEDIUM', n: 7, rise: [66, 170], dip: 26, minW: 48, maxW: 120, goalUp: 190, moving: [],     lava: false },
  hard:   { label: 'HARD',   n: 9, rise: [70, 175], dip: 40, minW: 42, maxW: 70,  goalUp: 195, moving: [4, 6], lava: true },
};
const ORDER = ['easy', 'medium', 'hard'];

export default function PixelGame() {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const [coins, setCoins] = useState(0);
  const [total, setTotal] = useState(0);
  const [falls, setFalls] = useState(0);
  const [active, setActive] = useState(false);
  const [won, setWon] = useState(false);
  const [level, setLevel] = useState('easy');

  const keys = useRef({ left: false, right: false, jump: false });
  const activeRef = useRef(false);
  const wonRef = useRef(false);
  const levelRef = useRef(level);
  const api = useRef(null);

  useEffect(() => { activeRef.current = active; }, [active]);
  useEffect(() => { levelRef.current = level; api.current?.load(); }, [level]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const ctx = canvas.getContext('2d');

    let W = wrap.clientWidth;
    let raf;
    let t = 0; // frame counter (for bobbing)

    // hitbox is the body; the sprite's hair pokes a little above it
    const start = { x: 40, y: H - 46 - 62 };
    const player = { x: start.x, y: start.y, w: 22, h: 62, vx: 0, vy: 0, onGround: false, face: 1, squash: 0, on: null };

    let ledges = [];      // one-way platforms
    let pickups = [];     // collectible stars
    let particles = [];
    let goal = null;      // { x, y, w, h }
    const groundY = () => H - 46;

    function buildLevel() {
      const cfg = LEVELS[levelRef.current];
      const gy = groundY();
      ledges = [];
      pickups = [];
      player.on = null;

      // course spans from startX to just before the goal on the right
      const startX = 80;
      const endX = W - Math.max(150, W * 0.16);
      const N = cfg.n; // number of parkour ledges
      const stepX = (endX - startX) / N;
      const lw = Math.max(cfg.minW, Math.min(stepX * 0.62, cfg.maxW)); // ledge width < step → no overlap

      // ascending zig-zag heights (px above ground) — capped so ledges +
      // hovering stars stay inside the canvas (max ~175)
      const [lo, hi] = cfg.rise;
      const ups = [];
      for (let i = 1; i <= N; i++) {
        let up = lo + (i / N) * (hi - lo);
        if (i % 2 === 0) up -= cfg.dip;     // dips for challenge
        ups.push(up);
      }

      for (let i = 1; i <= N; i++) {
        const x = startX + stepX * (i - 0.5);
        const y = gy - ups[i - 1];
        const ledge = { x, y, w: lw, h: 18 };
        // sliding ledges swing around their home spot, staying clear of neighbours
        if (cfg.moving.includes(i)) {
          ledge.move = { base: x, amp: Math.min(30, (stepX - lw) * 0.45), speed: 0.03 + i * 0.002 };
        }
        ledges.push(ledge);
        // collectible star hovering above every other ledge
        if (i % 2 === 1) pickups.push({ x: x + lw / 2, y: y - 28, taken: false });
      }

      // final goal platform (long, top-right) + goal star on top.
      // gpY kept low enough that the star + glow + "GOAL" label clear the top.
      const gpW = Math.max(150, W * 0.14);
      const gpX = Math.min(endX + stepX * 0.4, W - gpW - 12);
      const gpY = gy - cfg.goalUp;
      ledges.push({ x: gpX, y: gpY, w: gpW, h: 18, goalPlat: true });
      goal = { x: gpX + gpW / 2 - 15, y: gpY - 40, w: 30, h: 34, cx: gpX + gpW / 2, cy: gpY - 22 };

      setTotal(pickups.length);
    }

    function resize() {
      W = wrap.clientWidth;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      buildLevel();
      if (player.x > W - 40) player.x = W - 40;
    }

    function respawn() {
      player.x = start.x; player.y = start.y; player.vx = 0; player.vy = 0; player.on = null;
    }

    function reset() {
      respawn();
      particles = [];
      pickups.forEach(p => (p.taken = false));
      wonRef.current = false; setWon(false); setCoins(0); setFalls(0);
    }

    function load() { buildLevel(); reset(); }
    api.current = { reset, load };

    function overlaps(a, b) {
      return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    }

    function burst(x, y) {
      for (let i = 0; i < 22; i++) {
        particles.push({
          x, y, vx: (Math.random() - 0.5) * 7, vy: -Math.random() * 8 - 1,
          life: 46, kind: 'star',
        });
      }
    }

    function step() {
      t++;
      // slide moving ledges, carrying the player if they're standing on one
      for (const l of ledges) {
        if (!l.move) continue;
        const nx = l.move.base + Math.sin(t * l.move.speed) * l.move.amp;
        if (player.on === l) player.x += nx - l.x;
        l.x = nx;
      }

      const { left, right, jump } = keys.current;
      player.vx = (right ? MOVE : 0) - (left ? MOVE : 0);
      if (right) player.face = 1; if (left) player.face = -1;
      if (jump && player.onGround) { player.vy = JUMP; player.onGround = false; player.squash = -6; }

      player.x += player.vx;
      player.x = Math.max(2, Math.min(W - player.w - 2, player.x));

      const prevBottom = player.y + player.h;
      player.vy += GRAV;
      if (player.vy > 16) player.vy = 16;
      player.y += player.vy;
      player.onGround = false;
      player.on = null;
      const newBottom = player.y + player.h;

      // one-way ledges — land only when falling onto the top edge
      for (const l of ledges) {
        if (player.vy >= 0 &&
            player.x + player.w > l.x + 3 && player.x < l.x + l.w - 3 &&
            prevBottom <= l.y + 4 && newBottom >= l.y) {
          player.y = l.y - player.h;
          if (player.vy > 6) player.squash = Math.min(player.vy, 10);
          player.vy = 0; player.onGround = true; player.on = l;
        }
      }
      // solid ground — or lava past the start pad on levels that have it
      if (player.y + player.h >= groundY()) {
        if (LEVELS[levelRef.current].lava && !wonRef.current && player.x + player.w / 2 > SAFE_X) {
          for (let i = 0; i < 8; i++) particles.push({ x: player.x + player.w / 2, y: groundY(), vx: (Math.random() - 0.5) * 5, vy: -Math.random() * 5 - 1, life: 26, kind: 'star' });
          respawn();
          setFalls(f => f + 1);
        } else {
          player.y = groundY() - player.h;
          if (player.vy > 6) player.squash = Math.min(player.vy, 10);
          player.vy = 0; player.onGround = true;
        }
      }

      if (player.squash > 0) player.squash -= 0.8;
      if (player.squash < 0) player.squash += 0.8;

      // collect pickups
      for (const pk of pickups) {
        if (pk.taken) continue;
        if (pk.x > player.x - 12 && pk.x < player.x + player.w + 12 &&
            pk.y > player.y - 18 && pk.y < player.y + player.h + 8) {
          pk.taken = true;
          setCoins(c => c + 1);
          for (let i = 0; i < 6; i++) particles.push({ x: pk.x, y: pk.y, vx: (Math.random() - 0.5) * 4, vy: -Math.random() * 4 - 1, life: 26, kind: 'star' });
        }
      }

      // reach the goal
      if (goal && !wonRef.current && overlaps(player, goal)) {
        wonRef.current = true; setWon(true);
        burst(goal.cx, goal.cy);
      }

      particles = particles.filter(p => p.life > 0);
      for (const p of particles) { p.x += p.vx || 0; p.y += p.vy; p.vy += 0.32; p.life -= 1; }
    }

    // ── drawing ─────────────────────────────────────────
    function drawGround(gy) {
      const s = 46, cols = Math.ceil(W / s);
      for (let i = 0; i < cols; i++) {
        ctx.fillStyle = i % 2 === 0 ? P.dirtHi : P.dirt;
        ctx.fillRect(i * s, gy, s, H - gy);
        // dirt specks
        ctx.fillStyle = P.dirtDark;
        ctx.fillRect(i * s + 9, gy + 24, 4, 4);
        ctx.fillRect(i * s + 30, gy + 34, 4, 4);
        ctx.fillStyle = i % 2 === 0 ? P.grassHi : P.grass;
        ctx.fillRect(i * s, gy, s, 12);
      }
      ctx.fillStyle = P.grassDeep; ctx.fillRect(0, gy + 12, W, 3);
      ctx.fillStyle = P.bg; ctx.fillRect(0, gy, W, 3);

      // lava: diagonal hazard stripes past the start pad
      if (LEVELS[levelRef.current].lava) {
        ctx.save();
        ctx.beginPath(); ctx.rect(SAFE_X, gy, W - SAFE_X, H - gy); ctx.clip();
        ctx.fillStyle = P.lavaDeep; ctx.fillRect(SAFE_X, gy, W - SAFE_X, H - gy);
        ctx.strokeStyle = P.lava; ctx.lineWidth = 6;
        ctx.beginPath();
        const shift = (t * 0.6) % 24;
        for (let x = SAFE_X - 60 + shift; x < W + 60; x += 24) { ctx.moveTo(x, gy); ctx.lineTo(x - 46, H); }
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = P.yellow; ctx.fillRect(SAFE_X, gy, W - SAFE_X, 3);
      }
    }

    function drawLedge(l) {
      ctx.fillStyle = l.goalPlat ? P.yellow : P.brick;
      ctx.fillRect(l.x, l.y, l.w, l.h);
      ctx.strokeStyle = P.border;
      ctx.lineWidth = 2; ctx.strokeRect(l.x + 1, l.y + 1, l.w - 2, l.h - 2);
      // brick seams
      ctx.strokeStyle = l.goalPlat ? P.yellowDeep : P.brickDeep; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = l.x + 17; x < l.x + l.w; x += 17) { ctx.moveTo(x, l.y); ctx.lineTo(x, l.y + l.h); }
      ctx.moveTo(l.x, l.y + l.h / 2); ctx.lineTo(l.x + l.w, l.y + l.h / 2);
      ctx.stroke();
      // top highlight
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(l.x + 2, l.y + 2, l.w - 4, 2);
    }

    function starPath(cx, cy, spikes, outer, inner) {
      ctx.beginPath();
      let rot = -Math.PI / 2;
      const step = Math.PI / spikes;
      for (let i = 0; i < spikes; i++) {
        ctx.lineTo(cx + Math.cos(rot) * outer, cy + Math.sin(rot) * outer); rot += step;
        ctx.lineTo(cx + Math.cos(rot) * inner, cy + Math.sin(rot) * inner); rot += step;
      }
      ctx.closePath();
    }

    function drawGoal() {
      if (!goal) return;
      const bob = Math.sin(t * 0.08) * 4;
      const cx = goal.cx, cy = goal.cy + bob;
      // glow
      ctx.globalAlpha = 0.18 + Math.abs(Math.sin(t * 0.08)) * 0.12;
      ctx.fillStyle = P.yellow;
      starPath(cx, cy, 5, 26, 11); ctx.fill();
      ctx.globalAlpha = 1;
      // star
      ctx.fillStyle = P.yellow;
      starPath(cx, cy, 5, 16, 7); ctx.fill();
      ctx.strokeStyle = P.bg; ctx.lineWidth = 1.5;
      starPath(cx, cy, 5, 16, 7); ctx.stroke();
      // "GOAL" label
      ctx.fillStyle = P.sub; ctx.font = `700 10px ${MONO}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('GOAL', cx, cy - 30);
    }

    function drawPickups() {
      for (const pk of pickups) {
        if (pk.taken) continue;
        const bob = Math.sin(t * 0.1 + pk.x) * 3;
        ctx.fillStyle = P.yellow;
        starPath(pk.x, pk.y + bob, 5, 8, 3.4); ctx.fill();
        ctx.strokeStyle = P.bg; ctx.lineWidth = 1;
        starPath(pk.x, pk.y + bob, 5, 8, 3.4); ctx.stroke();
      }
    }

    function drawPlayer() {
      const sq = player.squash * 0.6;
      const moving = Math.abs(player.vx) > 0.5;
      // walk cycle on the ground; hold the stride pose in the air
      const step = moving && player.onGround ? Math.floor(t / WALK_TICKS) % 2 : 0;
      const sp = moving ? SPRITES.walk[step] : SPRITES.idle;
      if (!sp.img?.complete || !sp.img.naturalWidth) return;
      const dw = sp.w + sq, dh = sp.h - sq;
      // body rises a little on the passing step
      const bob = step === 1 ? 2 : 0;
      const dx = Math.round(player.x + player.w / 2 - dw / 2);
      const dy = Math.round(player.y + player.h - dh - bob);
      ctx.imageSmoothingEnabled = false;
      ctx.save();
      // the walk sprite faces right; mirror it when heading left
      if (moving && player.face < 0) { ctx.translate(dx + dw, dy); ctx.scale(-1, 1); ctx.drawImage(sp.img, 0, 0, dw, dh); }
      else ctx.drawImage(sp.img, dx, dy, dw, dh);
      ctx.restore();
    }

    function drawParticles() {
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / 46);
        ctx.fillStyle = P.yellow;
        starPath(p.x, p.y, 5, 6, 2.6); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    function render() {
      ctx.clearRect(0, 0, W, H);
      drawGround(groundY());
      for (const l of ledges) drawLedge(l);
      drawPickups();
      drawGoal();
      drawParticles();
      drawPlayer();
    }

    function loop() { step(); render(); raf = requestAnimationFrame(loop); }

    resize();
    window.addEventListener('resize', resize);
    loop();

    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, []);

  // keyboard — only captures game keys while hovering/active (won't hijack scroll otherwise)
  useEffect(() => {
    const isGameKey = (k) => ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'a', 'd', 'w', 'A', 'D', 'W', ' '].includes(k);
    const down = (e) => {
      if (!activeRef.current || !isGameKey(e.key)) return;
      e.preventDefault();
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.current.right = true;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') keys.current.jump = true;
    };
    const up = (e) => {
      if (!isGameKey(e.key)) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.current.right = false;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') keys.current.jump = false;
    };
    window.addEventListener('keydown', down, { passive: false });
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  const hold = (k, v) => (e) => { e.preventDefault(); keys.current[k] = v; };
  const next = ORDER[ORDER.indexOf(level) + 1];

  return (
    <div
      ref={wrapRef}
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => { setActive(false); keys.current.left = keys.current.right = keys.current.jump = false; }}
      style={{ position: 'relative', width: '100%', zIndex: 2, userSelect: 'none', touchAction: 'none' }}
    >
      {/* HUD */}
      <div style={{
        position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', zIndex: 3,
        display: 'flex', gap: '16px', alignItems: 'center',
        fontFamily: MONO, fontSize: '11px', color: active ? P.sub : P.dim,
        letterSpacing: '0.1em', pointerEvents: 'none', whiteSpace: 'nowrap',
      }}>
        <span style={{ color: P.hi, fontFamily: DISPLAY, fontSize: '16px' }}>★ {coins}/{total}</span>
        {LEVELS[level].lava && <span>FALLS: {falls}</span>}
        <span>{active ? '← → MOVE · SPACE JUMP · REACH THE ★' : 'HOVER TO PLAY'}</span>
      </div>

      {/* level picker */}
      <div style={{ position: 'absolute', top: 8, left: 14, zIndex: 3, display: 'flex', gap: '6px' }}>
        {ORDER.map(k => (
          <LevelBtn key={k} on={level === k}
            onClick={(e) => { e.currentTarget.blur(); setLevel(k); }}>
            {LEVELS[k].label}
          </LevelBtn>
        ))}
      </div>

      <canvas ref={canvasRef} style={{ display: 'block', width: '100%', height: H }} />

      {/* win overlay */}
      {won && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 4,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          gap: '14px', background: 'rgba(255,246,229,0.82)', backdropFilter: 'blur(2px)',
        }}>
          <div style={{ fontFamily: DISPLAY, fontSize: '40px', color: P.hi, textShadow: `3px 3px 0 ${P.orange}` }}>
            ★ LEVEL CLEAR ★
          </div>
          <div style={{ fontFamily: MONO, fontSize: '12px', color: P.sub, letterSpacing: '0.1em' }}>
            {LEVELS[level].label} · STARS COLLECTED: {coins}/{total}
            {LEVELS[level].lava && ` · FALLS: ${falls}`}
          </div>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              onClick={(e) => { e.currentTarget.blur(); api.current?.reset(); }}
              style={{
                fontFamily: DISPLAY, fontSize: '18px', color: P.hi, background: P.panel,
                border: `3px solid ${P.border}`, padding: '10px 22px', cursor: 'pointer',
                boxShadow: `4px 4px 0 ${P.border}`,
              }}
            >↺ PLAY AGAIN</button>
            {next && (
              <button
                onClick={(e) => { e.currentTarget.blur(); setLevel(next); }}
                style={{
                  fontFamily: DISPLAY, fontSize: '18px', color: P.hi, background: P.orange,
                  border: `3px solid ${P.border}`, padding: '10px 22px', cursor: 'pointer',
                  boxShadow: `4px 4px 0 ${P.border}`,
                }}
              >▶ NEXT: {LEVELS[next].label}</button>
            )}
          </div>
        </div>
      )}

      {/* touch controls */}
      <div className="game-touch" style={{
        display: 'none', position: 'absolute', bottom: 12, left: 0, right: 0, zIndex: 3,
        justifyContent: 'space-between', padding: '0 14px', pointerEvents: 'none',
      }}>
        <div style={{ display: 'flex', gap: '10px', pointerEvents: 'auto' }}>
          <TouchBtn onDown={hold('left', true)} onUp={hold('left', false)}>◀</TouchBtn>
          <TouchBtn onDown={hold('right', true)} onUp={hold('right', false)}>▶</TouchBtn>
        </div>
        <div style={{ pointerEvents: 'auto' }}>
          <TouchBtn onDown={hold('jump', true)} onUp={hold('jump', false)}>⤒</TouchBtn>
        </div>
      </div>

      <style>{`
        @media (hover: none), (max-width: 720px) {
          .game-touch { display: flex !important; }
        }
      `}</style>
    </div>
  );
}

function LevelBtn({ children, on, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        fontFamily: MONO, fontSize: '10px', fontWeight: 700, letterSpacing: '0.12em',
        color: P.hi, background: on ? P.orange : P.white,
        border: `2px solid ${P.border}`, padding: '5px 9px', cursor: 'pointer',
        boxShadow: `2px 2px 0 ${P.border}`,
      }}
    >{children}</button>
  );
}

function TouchBtn({ children, onDown, onUp }) {
  return (
    <button
      onTouchStart={onDown} onTouchEnd={onUp}
      onMouseDown={onDown} onMouseUp={onUp} onMouseLeave={onUp}
      style={{
        width: 54, height: 54, fontFamily: DISPLAY, fontSize: '22px',
        color: P.hi, background: 'rgba(255,255,255,0.92)',
        border: `2px solid ${P.border}`, boxShadow: `3px 3px 0 ${P.border}`,
        cursor: 'pointer',
      }}
    >{children}</button>
  );
}
