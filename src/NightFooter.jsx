import React, { useEffect, useRef, useState } from 'react';
import { Climber } from './ScrollLadder';

// Night-time footer: a field of pixel stars that scatter away from the
// cursor and spring back, a big pixel name, and the avatar resting by a
// campfire on the ground strip.

export const NIGHT = '#16121F';
const N = {
  ground: '#2B2540', groundLine: '#4A3F6B', star: [185, 174, 240],
  name: '#FFA93B', nameShadow: '#E5533D', text: '#CFC8E4',
  log: '#7B4A2D', logDark: '#5E3A22',
  flame: ['#E5533D', '#FF8A3D', '#FFD54A', '#FFF3C4'],
};
const DISPLAY = "'Pixelify Sans', system-ui, sans-serif";
const MONO = "'Space Mono', 'Courier New', monospace";

function Starfield() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const mouse = { x: -9999, y: -9999 };
    let stars = [];
    let w = 0, h = 0, dpr = 1, raf = 0, t = 0;

    const build = () => {
      const rect = canvas.parentElement.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width; h = rect.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // a loose grid with jitter keeps stars evenly spread but not regular
      stars = [];
      const gap = 34;
      for (let y = gap / 2; y < h - 40; y += gap) {
        for (let x = gap / 2; x < w; x += gap) {
          if (Math.random() < 0.45) continue;
          const hx = x + (Math.random() - 0.5) * gap;
          const hy = y + (Math.random() - 0.5) * gap;
          stars.push({
            hx, hy, x: hx, y: hy, vx: 0, vy: 0,
            s: Math.random() < 0.15 ? 3 : 2,
            ph: Math.random() * Math.PI * 2, sp: 0.02 + Math.random() * 0.03,
          });
        }
      }
    };

    const R = 110;
    const draw = () => {
      t += 1;
      ctx.clearRect(0, 0, w, h);
      for (const st of stars) {
        if (!reduce) {
          const dx = st.x - mouse.x, dy = st.y - mouse.y;
          const d = Math.hypot(dx, dy);
          if (d < R && d > 0.01) {
            const f = (1 - d / R) * 1.6;
            st.vx += (dx / d) * f; st.vy += (dy / d) * f;
          }
          st.vx += (st.hx - st.x) * 0.03; st.vy += (st.hy - st.y) * 0.03;
          st.vx *= 0.86; st.vy *= 0.86;
          st.x += st.vx; st.y += st.vy;
        }
        const tw = reduce ? 0.8 : 0.45 + 0.55 * Math.abs(Math.sin(t * st.sp + st.ph));
        const moving = Math.min(1, Math.hypot(st.vx, st.vy) / 3);
        const [r, g, b] = N.star;
        ctx.fillStyle = `rgba(${r},${g},${b},${Math.min(1, tw + moving * 0.5)})`;
        ctx.fillRect(Math.round(st.x), Math.round(st.y), st.s, st.s);
      }
      raf = requestAnimationFrame(draw);
    };

    const onMove = e => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left; mouse.y = e.clientY - rect.top;
    };
    const onLeave = () => { mouse.x = mouse.y = -9999; };

    build();
    draw();
    const host = canvas.parentElement;
    host.addEventListener('mousemove', onMove);
    host.addEventListener('mouseleave', onLeave);
    const ro = new ResizeObserver(build);
    ro.observe(host);
    return () => {
      cancelAnimationFrame(raf);
      host.removeEventListener('mousemove', onMove);
      host.removeEventListener('mouseleave', onLeave);
      ro.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, display: 'block' }} />;
}

// three hand-placed flame frames, each a list of [x, y, w, h, colorIndex]
const FLAMES = [
  [[8, 14, 16, 12, 0], [6, 18, 4, 6, 0], [22, 16, 4, 8, 0], [12, 8, 4, 6, 0], [18, 10, 4, 4, 0],
   [10, 16, 12, 10, 1], [14, 12, 4, 4, 1], [12, 20, 8, 6, 2], [14, 22, 4, 3, 3]],
  [[8, 14, 16, 12, 0], [4, 16, 4, 6, 0], [24, 18, 4, 6, 0], [14, 6, 4, 8, 0], [20, 12, 4, 4, 0],
   [10, 15, 12, 11, 1], [16, 10, 4, 5, 1], [12, 19, 8, 7, 2], [15, 21, 4, 4, 3]],
  [[8, 15, 16, 11, 0], [6, 17, 4, 6, 0], [22, 14, 4, 8, 0], [10, 10, 4, 6, 0], [16, 8, 4, 7, 0],
   [10, 17, 12, 9, 1], [12, 13, 4, 4, 1], [12, 20, 8, 6, 2], [13, 22, 4, 3, 3]],
];

function Campfire() {
  const [f, setF] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => setF(v => (v + 1) % FLAMES.length), 160);
    return () => clearInterval(id);
  }, []);
  return (
    <div style={{ position: 'relative', width: 48, height: 48 }}>
      <div className="fire-glow" style={{
        position: 'absolute', left: '50%', bottom: -10, width: 180, height: 120,
        transform: 'translateX(-50%)', pointerEvents: 'none',
        background: 'radial-gradient(ellipse at 50% 80%, rgba(255,138,61,0.28), rgba(255,138,61,0) 65%)',
      }} />
      <svg width="48" height="48" viewBox="0 0 32 32" shapeRendering="crispEdges"
        style={{ position: 'relative', display: 'block' }}>
        {FLAMES[f].map(([x, y, w, h, c], i) => <rect key={i} x={x} y={y} width={w} height={h} fill={N.flame[c]} />)}
        <rect x={4} y={26} width={24} height={4} fill={N.log} />
        <rect x={8} y={28} width={16} height={4} fill={N.logDark} />
        <rect x={4} y={26} width={4} height={4} fill={N.logDark} />
        <rect x={24} y={26} width={4} height={4} fill={N.logDark} />
      </svg>
    </div>
  );
}

const NAME_LINES = ['HIMANSHU', 'SEERVI'];

// The name drawn as a grid of pixel dots (orange, with a red drop-shadow
// layer). Dots near the cursor scatter and spring back home.
function NameDots({ lines }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const host = canvas.closest('footer');
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const mouse = { x: -9999, y: -9999 };
    let dots = [], w = 0, h = 0, step = 6, shadow = 6, raf = 0, alive = true;

    const build = () => {
      if (!alive) return;
      const box = canvas.parentElement.getBoundingClientRect();
      const fs = Math.max(44, Math.min(140, window.innerWidth * 0.1));
      step = Math.max(4, Math.round(fs / 20));
      shadow = Math.max(step, Math.round((fs * 0.06) / step) * step);
      const lineH = Math.round(fs * 0.95);
      w = Math.round(box.width);
      h = lineH * lines.length + shadow + step;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // rasterise the text offscreen, then sample it on a grid
      const off = document.createElement('canvas');
      off.width = w; off.height = h;
      const o = off.getContext('2d');
      o.fillStyle = '#000';
      o.font = `700 ${fs}px ${DISPLAY}`;
      o.textBaseline = 'top';
      if ('letterSpacing' in o) o.letterSpacing = `${fs * 0.02}px`;
      lines.forEach((t, i) => o.fillText(t, 0, i * lineH));
      const px = o.getImageData(0, 0, w, h).data;
      dots = [];
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const a = px[((y + (step >> 1)) * w + x + (step >> 1)) * 4 + 3];
          if (a > 128) dots.push({ hx: x, hy: y, x, y, vx: 0, vy: 0 });
        }
      }
    };

    const R = 80;
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const size = step - 1;
      for (const d of dots) {
        if (!reduce) {
          const dx = d.x - mouse.x, dy = d.y - mouse.y;
          const dist = Math.hypot(dx, dy);
          if (dist < R && dist > 0.01) {
            const f = (1 - dist / R) * 2.4;
            d.vx += (dx / dist) * f; d.vy += (dy / dist) * f;
          }
          d.vx += (d.hx - d.x) * 0.05; d.vy += (d.hy - d.y) * 0.05;
          d.vx *= 0.84; d.vy *= 0.84;
          d.x += d.vx; d.y += d.vy;
        }
      }
      ctx.fillStyle = N.nameShadow;
      for (const d of dots) ctx.fillRect(Math.round(d.x) + shadow, Math.round(d.y) + shadow, size, size);
      ctx.fillStyle = N.name;
      for (const d of dots) ctx.fillRect(Math.round(d.x), Math.round(d.y), size, size);
      raf = requestAnimationFrame(draw);
    };

    const onMove = e => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
    };
    const onLeave = () => { mouse.x = mouse.y = -9999; };

    // wait for the pixel font, or the dots trace the fallback font
    (document.fonts?.load(`700 100px ${DISPLAY}`) ?? Promise.resolve()).finally(() => {
      if (!alive) return;
      build();
      draw();
    });
    host.addEventListener('mousemove', onMove);
    host.addEventListener('mouseleave', onLeave);
    const ro = new ResizeObserver(build);
    ro.observe(canvas.parentElement);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      host.removeEventListener('mousemove', onMove);
      host.removeEventListener('mouseleave', onLeave);
      ro.disconnect();
    };
  }, [lines]);

  return (
    <div>
      <h2 style={{
        position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', margin: 0,
      }}>{lines.join(' ')}</h2>
      <canvas ref={canvasRef} aria-hidden="true" style={{ display: 'block' }} />
    </div>
  );
}

export default function NightFooter() {
  return (
    <footer data-ladder-end style={{ position: 'relative', background: NIGHT, overflow: 'hidden' }}>
      <div style={{ position: 'relative', minHeight: 420 }}>
        <Starfield />

        <div style={{
          position: 'relative', zIndex: 1, pointerEvents: 'none',
          maxWidth: 1040, margin: '0 auto', padding: '100px 20px 40px',
        }}>
          <NameDots lines={NAME_LINES} />
        </div>

        {/* the climber, resting by the fire */}
        <div style={{
          position: 'absolute', zIndex: 1, bottom: 0, right: 'clamp(90px, 16vw, 300px)',
          display: 'flex', alignItems: 'flex-end', gap: 22,
          pointerEvents: 'none',
        }}>
          <div>
            <Climber frame={0} climbing={false} />
          </div>
          <Campfire />
        </div>
      </div>

      {/* ground strip */}
      <div style={{
        position: 'relative', zIndex: 1, background: N.ground, borderTop: `4px solid ${N.groundLine}`,
        padding: '14px 20px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8,
        fontFamily: MONO, fontSize: 11, letterSpacing: '0.12em', color: N.text,
      }}>
        <span>© {new Date().getFullYear()} HIMANSHU SEERVI</span>
        <span>INSERT COIN TO CONTINUE</span>
      </div>
      <style>{`
        @keyframes fireGlow { 0%,100% { opacity: .85 } 50% { opacity: 1 } }
        .fire-glow { animation: fireGlow 1.2s steps(3) infinite; }
      `}</style>
    </footer>
  );
}
