// A board of tiles. Each tile's string leaves through some of its four sides.
// Sides as bits: N = 1, E = 2, S = 4, W = 8.
export const N = 1, E = 2, S = 4, W = 8;
export const DIRS = [
  { bit: N, dx: 0, dy: -1, opp: S },
  { bit: E, dx: 1, dy: 0, opp: W },
  { bit: S, dx: 0, dy: 1, opp: N },
  { bit: W, dx: -1, dy: 0, opp: E },
];

export const rotate = (m: number, turns = 1) => {
  let r = m;
  for (let i = 0; i < ((turns % 4) + 4) % 4; i++) r = ((r << 1) | (r >> 3)) & 15;
  return r;
};

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Board = { w: number; h: number; solved: number[]; tiles: number[]; turns: number[] };

// Build a solved board by joining neighbours at random. Any set of joins is a valid answer,
// because every join is shared by two tiles. Ends of a string become lanterns.
export function generate(w: number, h: number, seed: number): Board {
  const r = rng(seed);
  for (let attempt = 0; attempt < 50; attempt++) {
    const solved = new Array(w * h).fill(0);
    const density = 0.5 + r() * 0.12;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (x < w - 1 && r() < density) { solved[y * w + x] |= E; solved[y * w + x + 1] |= W; }
      if (y < h - 1 && r() < density) { solved[y * w + x] |= S; solved[(y + 1) * w + x] |= N; }
    }
    // Avoid empty tiles where we can: join an empty tile to a neighbour.
    for (let i = 0; i < solved.length; i++) {
      if (solved[i]) continue;
      const x = i % w, y = Math.floor(i / w);
      const opts = DIRS.filter((d) => x + d.dx >= 0 && x + d.dx < w && y + d.dy >= 0 && y + d.dy < h);
      const d = opts[Math.floor(r() * opts.length)];
      solved[i] |= d.bit;
      solved[(y + d.dy) * w + x + d.dx] |= d.opp;
    }
    // Scramble, making sure plenty of tiles start out wrong.
    const tiles = solved.slice();
    const turns = new Array(w * h).fill(0);
    let wrong = 0;
    for (let i = 0; i < tiles.length; i++) {
      const t = Math.floor(r() * 4);
      tiles[i] = rotate(solved[i], t);
      if (tiles[i] !== solved[i]) wrong++;
    }
    if (wrong >= tiles.length * 0.5 && !isSolved({ w, h, solved, tiles, turns })) return { w, h, solved, tiles, turns };
  }
  // Fallback (practically never reached)
  const solved = new Array(w * h).fill(0);
  return { w, h, solved, tiles: solved.slice(), turns: new Array(w * h).fill(0) };
}

export function sideMatches(b: Board, i: number, d: (typeof DIRS)[number]) {
  const x = i % b.w, y = Math.floor(i / b.w);
  const nx = x + d.dx, ny = y + d.dy;
  const open = (b.tiles[i] & d.bit) !== 0;
  if (nx < 0 || ny < 0 || nx >= b.w || ny >= b.h) return !open;
  const other = (b.tiles[ny * b.w + nx] & d.opp) !== 0;
  return open === other;
}

// Solved when no string ends at a side that has nothing to meet it.
export function isSolved(b: Board) {
  for (let i = 0; i < b.tiles.length; i++) for (const d of DIRS) if (!sideMatches(b, i, d)) return false;
  return true;
}

// The fewest taps needed (each tile turns one way only, a quarter at a time).
export function parTaps(b: Board) {
  let n = 0;
  for (let i = 0; i < b.tiles.length; i++) {
    const m = b.tiles[i], s = b.solved[i];
    let best = 4;
    for (let t = 0; t < 4; t++) if (rotate(m, t) === s) { best = t; break; }
    // symmetric tiles may also match another rotation of the answer that's equally valid
    n += best === 4 ? 0 : best;
  }
  return n;
}
