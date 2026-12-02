import React, { useMemo } from 'react';

// Pixel-art scenery for the light theme: the hero's landscape backdrop,
// the dark hint strip under the game floor, and stepped section dividers.

const S = {
  ink: '#2B2540',
  mtn: '#B4A6EE', mtnShade: '#8E7FD6', mtnSnow: '#E4DDFF',
  hillBack: '#9ADB8A', hillFront: '#7ACB6A', hillLine: '#3F9A4C',
  grassA: '#6DBE5E', grassB: '#5AAE4E',
  wall: '#FFF8EC', roof: '#E5533D', glass: '#5DB6E6', door: '#8A5532',
  leaf: '#3F9A4C', leafHi: '#5DB45A', trunk: '#7B4A2D', fruit: '#FFA93B',
  fence: '#CDEFC0',
  dirtDark: '#8A5532', // dither against the game's dirt
};

const VB_W = 1600;
const VB_H = 320;
const STEP = 8;

// deterministic pseudo-random so the scene is identical on every render
function rng(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const q = (v, n = 4) => Math.round(v / n) * n;

// one path made of 8px-tall rows → stair-stepped mountain
function mountainPaths(cx, peak, half) {
  let lit = '', shade = '', snow = '';
  const span = VB_H - peak;
  for (let y = peak, row = 0; y < VB_H; y += STEP, row++) {
    const w = Math.max(STEP, q(((y - peak + STEP) / span) * half, STEP));
    const r = `M${cx - w} ${y}h${w}v${STEP}h-${w}z`;
    if (row < 3) snow += r; else lit += r;
    shade += `M${cx} ${y}h${w}v${STEP}h-${w}z`;
  }
  return { lit, shade, snow };
}

// stair-stepped rolling hill: returns [fillPath, heightAt(x)]
function hill(base, a1, f1, a2, f2, phase) {
  const h = x => q(base + a1 * Math.sin(x / f1 + phase) + a2 * Math.sin(x / f2 + phase * 2));
  let d = `M0 ${VB_H}`;
  for (let x = 0; x <= VB_W; x += STEP) d += `L${x} ${h(x)}L${x + STEP} ${h(x)}`;
  d += `L${VB_W} ${VB_H}z`;
  return [d, h];
}

function House({ x, y }) {
  // y = ground under the house
  const w = 36, h = 24, top = y - h;
  const roof = [];
  for (let i = 0; i < 5; i++) {
    const rw = 44 - i * 8;
    roof.push(<rect key={i} x={x + (w - rw) / 2} y={top - 4 * (i + 1)} width={rw} height={4} fill={S.roof} />);
  }
  return (
    <g>
      {roof}
      <rect x={x} y={top} width={w} height={h} fill={S.wall} stroke={S.ink} strokeWidth={2} />
      <rect x={x + 6} y={top + 6} width={7} height={7} fill={S.glass} />
      <rect x={x + 22} y={top + 10} width={8} height={14} fill={S.door} />
    </g>
  );
}

function Tree({ x, y, r }) {
  // y = ground; crown made of stepped rows
  const rows = [12, 20, 24, 24, 24, 20, 12];
  const top = y - 10 - rows.length * 4;
  return (
    <g>
      <rect x={x - 2} y={y - 12} width={4} height={12} fill={S.trunk} />
      {rows.map((w, i) => (
        <rect key={i} x={x - w / 2} y={top + i * 4} width={w} height={4} fill={S.leaf} />
      ))}
      <rect x={x - 6} y={top + 4} width={6} height={4} fill={S.leafHi} />
      <rect x={x - 8} y={top + 8} width={4} height={4} fill={S.leafHi} />
      <rect x={x - 6 + q(r() * 8, 2)} y={top + 12} width={3} height={3} fill={S.fruit} />
      <rect x={x + 3 - q(r() * 6, 2)} y={top + 18} width={3} height={3} fill={S.fruit} />
    </g>
  );
}

// Backdrop behind the hero game. Its bottom edge sits on the game's floor.
export function Landscape({ bottom = 0, height = VB_H }) {
  const scene = useMemo(() => {
    const r = rng(7);
    const mountains = [
      [180, 120, 210], [520, 70, 260], [760, 140, 170],
      [1080, 90, 240], [1360, 60, 230], [1560, 130, 180],
    ].map(([cx, peak, half]) => mountainPaths(cx, peak, half));
    const [backD, backH] = hill(206, 20, 170, 10, 63, 0.4);
    const [frontD, frontH] = hill(246, 14, 130, 8, 51, 1.7);
    const houses = [130, 340, 1170, 1330, 1490].map(x => ({ x, y: backH(x + 18) + 2 }));
    const treeXs = [60, 250, 470, 560, 650, 780, 900, 1010, 1100, 1260, 1420, 1570];
    const trees = treeXs.map(x => ({ x, y: frontH(x) + 6 }));
    return { mountains, backD, frontD, houses, trees, r };
  }, []);

  const posts = [];
  for (let x = 24; x < VB_W; x += 96) posts.push(x);

  return (
    <div aria-hidden="true" style={{
      position: 'absolute', left: 0, right: 0, bottom, height,
      zIndex: 1, pointerEvents: 'none',
    }}>
      <svg width="100%" height="100%" viewBox={`0 0 ${VB_W} ${VB_H}`}
        preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges">
        <defs>
          <pattern id="grass-dither" width="8" height="8" patternUnits="userSpaceOnUse">
            <rect width="8" height="8" fill={S.grassA} />
            <rect width="4" height="4" fill={S.grassB} />
            <rect x="4" y="4" width="4" height="4" fill={S.grassB} />
          </pattern>
        </defs>

        {scene.mountains.map((m, i) => (
          <g key={i}>
            <path d={m.lit} fill={S.mtn} />
            <path d={m.snow} fill={S.mtnSnow} />
            <path d={m.shade} fill={S.mtnShade} />
          </g>
        ))}

        <g transform="translate(0,-4)"><path d={scene.backD} fill={S.hillLine} /></g>
        <path d={scene.backD} fill={S.hillBack} />
        {scene.houses.map((h, i) => <House key={i} {...h} />)}

        <g transform="translate(0,-4)"><path d={scene.frontD} fill={S.hillLine} /></g>
        <path d={scene.frontD} fill={S.hillFront} />
        {scene.trees.map((t, i) => <Tree key={i} {...t} r={scene.r} />)}

        {/* dithered meadow + fence right above the game floor */}
        <rect x="0" y={VB_H - 44} width={VB_W} height="44" fill="url(#grass-dither)" />
        <rect x="0" y={VB_H - 12} width={VB_W} height="12" fill={S.hillLine} />
        <rect x="0" y={VB_H - 26} width={VB_W} height="4" fill={S.fence} />
        <rect x="0" y={VB_H - 22} width={VB_W} height="2" fill={S.hillLine} />
        {posts.map(x => (
          <g key={x}>
            <rect x={x} y={VB_H - 32} width="6" height="32" fill={S.fence} />
            <rect x={x + 4} y={VB_H - 32} width="2" height="32" fill={S.hillLine} />
          </g>
        ))}
      </svg>
    </div>
  );
}

// Dark strip under the game floor with a dithered top edge.
export function HintStrip({ left, right, onRight }) {
  return (
    <div style={{
      position: 'relative', zIndex: 2, background: S.ink, height: 44,
      backgroundImage: `conic-gradient(${S.dirtDark} 25%, transparent 0 50%, ${S.dirtDark} 0 75%, transparent 0)`,
      backgroundSize: '8px 8px', backgroundRepeat: 'repeat-x',
    }}>
      <div style={{
        position: 'absolute', inset: '8px 0 0', background: S.ink,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 clamp(16px, 3vw, 44px)',
        fontFamily: "'Space Mono', 'Courier New', monospace", fontSize: 11,
        letterSpacing: '0.14em', color: '#CFC8E4',
      }}>
        <span>{left}</span>
        {right && (
          <button type="button" onClick={onRight} style={{
            background: 'none', border: 'none', padding: 0, cursor: 'pointer',
            font: 'inherit', letterSpacing: 'inherit', color: '#FFFFFF',
          }}>{right}</button>
        )}
      </div>
    </div>
  );
}

// Stepped pixel edge between two colors: `top` hangs down with a jagged
// bottom, `bottom` rises into it as a skyline of small peaks.
const PROFILE = [0, 0, 1, 1, 2, 3, 4, 4, 3, 2, 1, 1, 1, 2, 2, 2, 1, 0, 0, 0, 1, 2, 3, 3, 2, 1, 1, 0, 0, 0, 0, 0];
const PX = 6;
const EDGE_H = PX * 6;

export function PixelEdge({ top, bottom, flip = false }) {
  const url = useMemo(() => {
    const w = PROFILE.length * PX;
    const rects = PROFILE.map((h, i) =>
      `<rect x="${i * PX}" y="0" width="${PX}" height="${EDGE_H - PX - h * PX}" fill="${top}"/>`
    ).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${EDGE_H}" shape-rendering="crispEdges">${rects}</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }, [top]);
  return (
    <div aria-hidden="true" style={{
      height: EDGE_H, background: bottom, backgroundImage: url,
      backgroundRepeat: 'repeat-x', backgroundSize: `${PROFILE.length * PX}px ${EDGE_H}px`,
      transform: flip ? 'scaleX(-1)' : undefined, position: 'relative', zIndex: 2,
    }} />
  );
}
