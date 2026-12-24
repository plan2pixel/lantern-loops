import { generate, isSolved, sideMatches, rotate, parTaps, DIRS, N, E, S, W, type Board } from "./board";
import { store } from "./store";
import { sfx, unlockAudio, isMuted, setMuted } from "./sound";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $("cv") as HTMLCanvasElement;
const g = cv.getContext("2d")!;

type Mode = "levels" | "daily";
let mode: Mode = "levels";
let level = store.get<number>("level", 1); // next level to play
let current = level;
let board: Board | null = null;
let anim: number[] = []; // per-tile visual rotation lag, in quarter turns
let taps = 0;
let state: "menu" | "play" | "paused" | "won" = "menu";
let wonAt = 0;
let lastMatched = 0;
let par = 0;

const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const sizeFor = (lvl: number) => Math.min(10, 4 + Math.floor((lvl - 1) / 3));
const LANTERN_COLOURS = ["#ff7a59", "#ff5d8f", "#ffb347", "#9b7bff", "#4fd1c5", "#ffd166"];

function begin(m: Mode, lvl = level) {
  mode = m;
  current = lvl;
  const today = todayKey();
  const seed = m === "daily" ? Number(today.replace(/-/g, "")) * 7 + 3 : lvl * 7919 + 17;
  const size = m === "daily" ? 8 : sizeFor(lvl);
  const h = size, w = size;
  board = generate(w, h, seed);
  anim = new Array(w * h).fill(0);
  par = parTaps(board);
  taps = 0;
  state = "play";
  lastMatched = countMatched();
  $("start").hidden = true; $("win").hidden = true; $("pause").hidden = true; $("hud").hidden = false;
  $("h-title").textContent = m === "daily" ? `Daily Loop · ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : `Lantern ${lvl}`;
  paintTaps();
}

function paintTaps() { $("h-taps").textContent = `${taps} tap${taps === 1 ? "" : "s"} · ${w()}×${h()}`; }
const w = () => board?.w ?? 0, h = () => board?.h ?? 0;

function countMatched() {
  if (!board) return 0;
  let n = 0;
  for (let i = 0; i < board.tiles.length; i++) for (const d of DIRS) if ((board.tiles[i] & d.bit) && sideMatches(board, i, d)) n++;
  return n;
}

function tap(i: number) {
  if (!board || state !== "play") return;
  board.tiles[i] = rotate(board.tiles[i], 1);
  anim[i] -= 1; // draw lags behind by a quarter turn, then eases to 0
  taps++;
  sfx.turn();
  const m = countMatched();
  if (m > lastMatched) sfx.link();
  lastMatched = m;
  paintTaps();
  if (isSolved(board)) win();
}

function win() {
  if (!board) return;
  state = "won";
  wonAt = performance.now();
  sfx.win();
  const stars = taps <= par ? 3 : taps <= par * 1.5 + 2 ? 2 : 1;
  $("w-taps").textContent = String(taps);
  $("w-par").textContent = String(par);
  $("w-stars").textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
  if (mode === "levels") {
    if (current >= level) { level = current + 1; store.set("level", level); }
    const solved = store.get<number>("solved", 0) + 1;
    store.set("solved", solved);
    $("w-kicker").textContent = "All lit up";
    $("w-title").textContent = `Lantern ${current}`;
    $("w-extra-label").textContent = "Lit so far";
    $("w-extra").textContent = String(solved);
    $("btn-next").hidden = false;
    $("btn-next").textContent = `Next: Lantern ${current + 1}`;
  } else {
    const today = todayKey();
    const last = store.get<string>("dailyLast", "");
    let streak = store.get<number>("streak", 0);
    if (last !== today) {
      const y = new Date(); y.setDate(y.getDate() - 1);
      const yKey = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
      streak = last === yKey ? streak + 1 : 1;
      store.set("streak", streak);
      store.set("dailyLast", today);
    }
    const best = store.get<number>(`daily:${today}`, 0);
    if (!best || taps < best) store.set(`daily:${today}`, taps);
    $("w-kicker").textContent = "Daily Loop done";
    $("w-title").textContent = "See you tomorrow";
    $("w-extra-label").textContent = "Day streak";
    $("w-extra").textContent = `${streak} 🔥`;
    $("btn-next").hidden = false;
    $("btn-next").textContent = `Play Lantern ${level}`;
  }
  setTimeout(() => { if (state === "won") $("win").hidden = false; }, 1500);
}

// ---------- Layout and input ----------
let dpr = 1;
function layout() {
  const W = cv.width / dpr, H = cv.height / dpr;
  const top = 64, pad = 14;
  const landscape = W > H * 1.2;
  const availW = W - pad * 2, availH = H - top - pad - (landscape ? 0 : 24);
  const cell = Math.floor(Math.min(availW / (w() || 1), availH / (h() || 1), 92));
  const bw = cell * w(), bh = cell * h();
  return { W, H, cell, x: Math.round((W - bw) / 2), y: Math.round(top + (availH - bh) / 2) };
}
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(innerWidth * dpr);
  cv.height = Math.round(innerHeight * dpr);
}
addEventListener("resize", resize);
resize();

cv.addEventListener("pointerdown", (e) => {
  if (state !== "play" || !board) return;
  unlockAudio();
  const L = layout();
  const cx = Math.floor((e.clientX - L.x) / L.cell), cy = Math.floor((e.clientY - L.y) / L.cell);
  if (cx >= 0 && cy >= 0 && cx < board.w && cy < board.h) tap(cy * board.w + cx);
});

// ---------- Drawing ----------
const stars = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random() * 0.8, r: Math.random() * 1.4 + 0.3, p: Math.random() * 6 }));

function backdrop(L: ReturnType<typeof layout>, t: number) {
  const grd = g.createLinearGradient(0, 0, 0, L.H);
  grd.addColorStop(0, "#0e0b26"); grd.addColorStop(0.6, "#1f1a4f"); grd.addColorStop(1, "#2c1f4f");
  g.fillStyle = grd; g.fillRect(0, 0, L.W, L.H);
  for (const s of stars) {
    g.globalAlpha = 0.4 + 0.4 * Math.sin(t * 1.5 + s.p);
    g.fillStyle = "#fff"; g.beginPath(); g.arc(s.x * L.W, s.y * L.H, s.r, 0, 6.28); g.fill();
  }
  g.globalAlpha = 1;
  // rooftops of the night market
  g.fillStyle = "#120e30";
  g.beginPath(); g.moveTo(0, L.H);
  const step = Math.max(60, L.W / 10);
  for (let x = 0, k = 0; x <= L.W + step; x += step, k++) {
    const hh = 40 + ((k * 37) % 50);
    g.lineTo(x, L.H - hh); g.lineTo(x + step * 0.5, L.H - hh - 22); g.lineTo(x + step, L.H - hh);
  }
  g.lineTo(L.W, L.H); g.closePath(); g.fill();
}

function drawTile(i: number, L: ReturnType<typeof layout>, t: number, lit: number) {
  if (!board) return;
  const x = i % board.w, y = Math.floor(i / board.w);
  const cx = L.x + x * L.cell + L.cell / 2, cy = L.y + y * L.cell + L.cell / 2;
  const m = board.tiles[i];
  const deg = [N, E, S, W].filter((b) => m & b).length;
  // tile plate
  g.fillStyle = "rgba(255,255,255,0.035)";
  g.beginPath(); g.roundRect(cx - L.cell / 2 + 2, cy - L.cell / 2 + 2, L.cell - 4, L.cell - 4, L.cell * 0.18); g.fill();
  g.save();
  g.translate(cx, cy);
  g.rotate(anim[i] * Math.PI / 2);
  const half = L.cell / 2;
  // which of this tile's arms are joined up (in the unrotated frame we need matches for the real mask)
  const arms = DIRS.filter((d) => m & d.bit);
  for (const d of arms) {
    const ok = sideMatches(board, i, d);
    const on = lit > 0 ? 1 : ok ? 0.85 : 0.28;
    g.strokeStyle = `rgba(255,207,107,${on})`;
    g.lineWidth = Math.max(3, L.cell * 0.07);
    g.lineCap = "round";
    if (on > 0.5) { g.shadowColor = "rgba(255,170,70,0.9)"; g.shadowBlur = lit > 0 ? 14 : 8; }
    g.beginPath(); g.moveTo(0, 0); g.lineTo(d.dx * half, d.dy * half); g.stroke();
    g.shadowBlur = 0;
    // little bulbs along the string
    g.fillStyle = on > 0.5 ? (lit > 0 ? LANTERN_COLOURS[(i + d.bit) % LANTERN_COLOURS.length] : "#ffe3a3") : "rgba(255,227,163,0.3)";
    g.beginPath(); g.arc(d.dx * half * 0.55, d.dy * half * 0.55, Math.max(2, L.cell * 0.045), 0, 6.28); g.fill();
  }
  g.restore();
  // centre knot or lantern (lanterns don't rotate, they hang)
  const b = board;
  const allOk = arms.every((d) => sideMatches(b, i, d));
  if (deg === 1) {
    const col = LANTERN_COLOURS[i % LANTERN_COLOURS.length];
    const glow = lit > 0 ? 1 : allOk ? 0.75 : 0.25;
    const sway = Math.sin(t * 1.6 + i) * 0.08;
    g.save(); g.translate(cx, cy); g.rotate(sway);
    if (glow > 0.5) {
      const rg = g.createRadialGradient(0, 0, 2, 0, 0, L.cell * 0.55);
      rg.addColorStop(0, `rgba(255,190,100,${0.55 * glow})`); rg.addColorStop(1, "rgba(255,190,100,0)");
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, L.cell * 0.55, 0, 6.28); g.fill();
    }
    g.globalAlpha = 0.35 + glow * 0.65;
    g.fillStyle = col;
    g.beginPath(); g.ellipse(0, 0, L.cell * 0.2, L.cell * 0.25, 0, 0, 6.28); g.fill();
    g.fillStyle = "#3a2a1a"; g.fillRect(-L.cell * 0.11, -L.cell * 0.28, L.cell * 0.22, L.cell * 0.06); g.fillRect(-L.cell * 0.11, L.cell * 0.22, L.cell * 0.22, L.cell * 0.06);
    g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 1;
    for (const k of [-0.1, 0, 0.1]) { g.beginPath(); g.ellipse(0, 0, L.cell * Math.abs(k) * 2 + 0.5, L.cell * 0.25, 0, 0, 6.28); g.stroke(); }
    g.globalAlpha = 1;
    g.restore();
  } else if (deg > 1) {
    g.fillStyle = lit > 0 || allOk ? "#ffcf6b" : "rgba(255,207,107,0.35)";
    g.beginPath(); g.arc(cx, cy, Math.max(2.5, L.cell * 0.06), 0, 6.28); g.fill();
  }
}

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const L = layout();
  backdrop(L, t);
  if (board) {
    for (let i = 0; i < anim.length; i++) if (anim[i] !== 0) { anim[i] += Math.sign(-anim[i]) * Math.min(Math.abs(anim[i]), dt * 9); }
    const lit = state === "won" ? Math.min(1, (now - wonAt) / 600) : 0;
    for (let i = 0; i < board.tiles.length; i++) drawTile(i, L, t, lit);
    if (state === "won") {
      // a soft warm wash as everything lights up
      g.globalAlpha = 0.18 * (1 - Math.min(1, (now - wonAt) / 1200));
      g.fillStyle = "#ffcf6b"; g.fillRect(0, 0, L.W, L.H);
      g.globalAlpha = 1;
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- Menus ----------
function showMenu() {
  state = "menu";
  board = null;
  $("hud").hidden = true; $("win").hidden = true; $("pause").hidden = true; $("start").hidden = false;
  $("next-note").textContent = level > 1 ? `Lantern ${level}` : "Start with a small 4×4";
  const best = store.get<number>(`daily:${todayKey()}`, 0);
  const streak = store.get<number>("streak", 0);
  $("daily-note").textContent = best ? `Done today in ${best} taps · streak ${streak}` : "Same board for everyone today";
}
function setPaused(p: boolean) {
  if (state !== "play" && state !== "paused") return;
  state = p ? "paused" : "play";
  $("pause").hidden = !p;
}
$("btn-play").addEventListener("click", () => { unlockAudio(); begin("levels", level); });
$("btn-daily").addEventListener("click", () => { unlockAudio(); begin("daily"); });
$("btn-pause").addEventListener("click", () => setPaused(state === "play"));
$("btn-menu").addEventListener("click", () => setPaused(true));
$("btn-resume").addEventListener("click", () => setPaused(false));
$("btn-restart").addEventListener("click", () => begin(mode, current));
$("btn-quit").addEventListener("click", showMenu);
$("btn-next").addEventListener("click", () => begin("levels", level));
$("btn-again").addEventListener("click", () => begin(mode, current));
$("btn-home").addEventListener("click", showMenu);
addEventListener("blur", () => setPaused(true));
document.addEventListener("visibilitychange", () => { if (document.hidden) setPaused(true); });
addEventListener("keydown", (e) => { if (e.key === "p" || e.key === "P" || e.key === "Escape") { setPaused(state === "play"); e.preventDefault(); } });

const muteBtns = document.querySelectorAll<HTMLButtonElement>(".mute");
const paintMute = () => muteBtns.forEach((b) => { b.textContent = isMuted() ? "🔇" : "🔊"; b.setAttribute("aria-label", isMuted() ? "Sound off" : "Sound on"); });
muteBtns.forEach((b) => b.addEventListener("click", () => { unlockAudio(); setMuted(!isMuted()); paintMute(); }));
paintMute();
showMenu();

declare global { interface Window { __game: unknown } }
window.__game = {
  get state() { return state; },
  get board() { return board; },
  tap,
  begin,
  solve() { if (!board) return; for (let i = 0; i < board.tiles.length; i++) { while (state === "play" && board.tiles[i] !== board.solved[i]) tap(i); } },
  solveAllBut(n: number) { if (!board) return; let left = 0; for (let i = 0; i < board.tiles.length; i++) { if (board.tiles[i] === board.solved[i]) continue; if (left++ < n) continue; while (state === "play" && board.tiles[i] !== board.solved[i]) tap(i); } },
};
