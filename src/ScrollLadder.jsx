import React, { useEffect, useRef, useState } from 'react';
import avatarUrl from './assets/avatar.png';
import climbUrl from './assets/avatar-climb.png';

// palette (matches App.jsx light "daytime" theme). bg = outline ink.
const P = {
  bg: '#2B2540', panel: '#FFFFFF', line: '#C58B57', border: '#8A5532',
  borderHi: '#7ACB6A', white: '#FFFFFF', sub: '#55506A', dim: '#8A839C',
  orange: '#FFA93B', grassDeep: '#3F9A4C',
};
const MONO = "'Space Mono', 'Courier New', monospace";

const WIDTH = 48;        // ladder width
const RUNG = 22;         // rung spacing
const SPRITE_W = 34;     // avatar sprite, native pixels
const SPRITE_H = 72;
const CLIMB_W = 27;      // back-view climbing sprite
const CLIMB_H = 63;
const STEP_PX = 36;      // page scroll distance per climbing frame
const IDLE_MS = 450;     // settle back to the still pose after this long
const VIEW_AT = 0.5;     // where in the viewport the climber rides (0 top, 1 bottom)

// A pixel ladder that is part of the page: it starts at the hero game's floor
// ([data-ladder-start]) and runs down to the footer ([data-ladder-end]), so it
// scrolls with the content. The climber rides it, kept near the middle of the
// screen, swapping arm/leg frames per step and turning to face you when idle.
// Ticks on the rail sit level with each section and are clickable.
// Must be rendered inside a position: relative page wrapper.
export default function ScrollLadder({ sections = [], onJump }) {
  const [frame, setFrame] = useState(0);
  const [climbing, setClimbing] = useState(false);
  const [box, setBox] = useState({ top: 0, height: 0 });
  const [marks, setMarks] = useState([]);

  const climberRef = useRef(null);
  const geo = useRef({ top: 0, height: 0 });
  const lastY = useRef(0);
  const travelled = useRef(0);
  const idleTimer = useRef(null);

  // place the climber on the ladder, level with the viewport's middle
  const place = () => {
    const { top, height } = geo.current;
    const ih = window.innerHeight;
    // over the last part of the page the anchor slides to the viewport bottom,
    // so at max scroll the climber lands on the ground block
    const maxScroll = document.documentElement.scrollHeight - ih;
    const tail = ih * (1 - VIEW_AT);
    const extra = Math.min(tail, Math.max(0, window.scrollY - (maxScroll - tail)));
    const target = window.scrollY + ih * VIEW_AT + extra - SPRITE_H / 2 - top;
    const y = Math.min(Math.max(0, height - SPRITE_H), Math.max(0, target));
    if (climberRef.current) climberRef.current.style.transform = `translateY(${y}px)`;
  };

  // ladder extent + section ticks — recomputed when layout changes (images load late)
  useEffect(() => {
    const pageY = el => el.getBoundingClientRect().top + window.scrollY;
    const measure = () => {
      const start = document.querySelector('[data-ladder-start]');
      const end = document.querySelector('[data-ladder-end]');
      if (!start || !end) return;
      const top = pageY(start) + start.offsetHeight;
      const height = Math.max(0, pageY(end) - top);
      geo.current = { top, height };
      setBox(b => (b.top === top && b.height === height ? b : { top, height }));
      setMarks(sections.map(([id, label]) => {
        const el = document.getElementById(id);
        return el ? { id, label, y: pageY(el) - top + 110 } : null; // level with the heading
      }).filter(Boolean));
      place();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, [sections]);

  // scroll → climber position and frame
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let raf = 0;
    lastY.current = window.scrollY;

    const update = () => {
      raf = 0;
      place();
      const y = window.scrollY;
      const dy = y - lastY.current;
      lastY.current = y;
      if (dy === 0 || reduce) return;

      // only animate while actually moving along the ladder
      const { top } = geo.current;
      if (y + window.innerHeight * VIEW_AT < top) return;

      setClimbing(true);
      travelled.current += Math.abs(dy);
      if (travelled.current >= STEP_PX) {
        const steps = Math.floor(travelled.current / STEP_PX);
        travelled.current -= steps * STEP_PX;
        setFrame(f => (f + steps) % 2);
      }
      clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(() => setClimbing(false), IDLE_MS);
    };

    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
      clearTimeout(idleTimer.current);
    };
  }, []);

  if (!box.height) return null;

  return (
    <div aria-hidden="true" className="scroll-ladder" style={{
      position: 'absolute', top: box.top, height: box.height, right: 28,
      width: WIDTH + 70, zIndex: 30, pointerEvents: 'none',
    }}>
      {/* the ladder: two rails + repeating rungs */}
      <div style={{
        position: 'absolute', top: 0, bottom: 0, right: 0, width: WIDTH,
        borderLeft: `4px solid ${P.border}`, borderRight: `4px solid ${P.border}`,
        backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${RUNG - 5}px, ${P.line} ${RUNG - 5}px ${RUNG}px)`,
      }} />
      {/* grass block at the foot of the ladder */}
      <div style={{
        position: 'absolute', bottom: -12, right: -10, width: WIDTH + 20, height: 12,
        background: P.borderHi, border: `2px solid ${P.bg}`, boxShadow: `inset 0 -3px 0 ${P.grassDeep}`,
      }} />

      {/* section ticks */}
      {marks.map(m => (
        <button key={m.id} type="button" tabIndex={-1} className="ladder-mark"
          onClick={() => onJump?.(m.id)}
          style={{
            position: 'absolute', right: WIDTH - 2, top: m.y - 6, height: 12,
            display: 'flex', alignItems: 'center', gap: 6, padding: 0,
            background: 'none', border: 'none', cursor: 'pointer', pointerEvents: 'auto',
          }}>
          <span className="ladder-label" style={{
            fontFamily: MONO, fontSize: 10, letterSpacing: '0.12em', color: P.bg,
            background: P.panel, border: `2px solid ${P.bg}`, padding: '1px 6px',
            boxShadow: `2px 2px 0 ${P.bg}`,
          }}>{m.label}</span>
          <span style={{ width: 8, height: 4, background: P.border, display: 'block' }} />
        </button>
      ))}

      {/* the climber */}
      <div ref={climberRef} style={{
        position: 'absolute', right: (WIDTH - SPRITE_W) / 2, top: 0, willChange: 'transform',
      }}>
        <Climber frame={frame} climbing={climbing} />
      </div>

      <style>{`
        .ladder-mark .ladder-label { opacity: 0; transform: translateX(6px); transition: opacity 120ms, transform 120ms; }
        .ladder-mark:hover .ladder-label { opacity: 1; transform: none; }
        .ladder-mark:hover span:last-child { background: ${P.orange} !important; }
        @media (max-width: 1239px), (hover: none) { .scroll-ladder { display: none; } }
      `}</style>
    </div>
  );
}

// The avatar. While climbing it shows the back view, mirrored every other
// step (one frame per STEP_PX of scroll) so the raised hand and knee swap
// sides, with a small hop. When still it turns to face the viewer.
export function Climber({ frame, climbing }) {
  const alt = climbing && frame === 1;
  return (
    <div style={{ width: SPRITE_W, height: SPRITE_H, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      {climbing ? (
        <img src={climbUrl} alt="" width={CLIMB_W} height={CLIMB_H} draggable={false}
          style={{
            display: 'block', imageRendering: 'pixelated',
            transform: `scaleX(${alt ? -1 : 1}) translateY(${alt ? -3 : 0}px)`,
          }} />
      ) : (
        <img src={avatarUrl} alt="" width={SPRITE_W} height={SPRITE_H} draggable={false}
          style={{ display: 'block', imageRendering: 'pixelated' }} />
      )}
    </div>
  );
}
