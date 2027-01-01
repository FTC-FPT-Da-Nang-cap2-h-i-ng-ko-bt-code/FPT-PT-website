/* Mô phỏng tập lái robot - 23321 FPT Đà Nẵng
   Đơn vị: mét, giây, kg. Gốc toạ độ ở tâm sân; x sang phải, y ra xa khán giả, z hướng lên.
   Hướng robot (th) là hướng đầu hút bóng. Phần 1: hằng số, 2: vật lý, 3: điều khiển, 4: bài tập, 5: hình 3D, 6: giao diện. */
'use strict';
(() => {
const $ = id => document.getElementById(id), IN = .0254, D = Math.PI / 180;
const cl = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());

/* ---------- 1. Hằng số ---------- */
const HALF = 1.795, WALL_Z = .297, G = 9.81;
const POL = { r: .0355, m: .0249 }, NEC = { r: .046, m: .0413 };
const HV = { z: 1.1163, x: 12.75 * IN, a0: 9.24 * IN, a1: 21.457 * IN, w: 10.04 * IN, b0: -1.43 * IN, bs: 6.33 * IN, bt: 12.63 * IN };
// Static load in kg. Angular impulses decay over the damper response time.
const TIP_MASS=.196, HIVE_ARM=.34, DAMP_TIME=.24, TIP_HOLD=.04;
const FLOWER_INTERVAL=.16;
function hiveLoad(h){
  return h.tip?'HIVE đang lật':('CELL trên · '+Math.round(1000*(h.mass||0))+' g / 196 g'+
    (h.kick>.004?' · Đang chịu lực va chạm':''));
}
const FLOW = [[-23.392, 68.042, 0, -1], [68.042, 23.392, -1, 0], [23.392, -68.042, 0, 1], [-68.042, -23.392, 1, 0]].map(f => ({ x: f[0] * IN, y: f[1] * IN, nx: f[2], ny: f[3] }));
const LEGS = []; for (const sx of [-1, 1]) for (const sy of [-1, 1]) LEGS.push([sx * 23.9 * IN, sy * 18.55 * IN, .014, sx * 12.64 * IN, sy * .515 * IN, 1.043]);
const LOADZ = { R: [-HALF, -HALF+11*IN, .8955-11.5*IN, .8955+11.5*IN], B: [HALF-11*IN, HALF, -.8955-11.5*IN, -.8955+11.5*IN] };
const RB = { hl: .18, hw: .174, nose: .232, tx: -.0515, ex: .049, ez: .317, lensZ: .4167, cap: 4, path: .6 };
// đường tâm bóng trong robot (tiến, cao), lấy từ mô phỏng máng của đội
const BP = [[.206, .036], [.137, .052], [.082, .052], [.04, .056], [.012, .072], [-.009, .097], [-.026, .118], [-.044, .144], [-.06, .17], [-.068, .191], [-.072, .212], [-.054, .244], [-.035, .275], [-.008, .31]];
const set = Object.assign({ rpm: 312, acc: 5, fc: true, snd: true, shd: true, al: 'R', cam: 0, lv: 'm', mate: 'own', op1: 'mov', op2: 'fast' }, load('cfg'));
function load(k) { try { return JSON.parse(localStorage.getItem('ftc23321.' + k)) || {}; } catch (e) { return {}; } }
function save(k, v) { try { localStorage.setItem('ftc23321.' + k, JSON.stringify(v)); } catch (e) { } }
const best = load('best');

/* ---------- 2. Vật lý ---------- */
const S = { t: 0, run: false, balls: [], rb: null, rbs: [], hive: null, st: null };
const mir = () => set.al === 'R' ? 1 : -1;
function newRobot(x, y, th) { return { x, y, th, al: set.al, ai: { s: 'go', t: 0 }, n: { sh: 0, in: 0, c: 0 }, vx: 0, vy: 0, w: 0, tu: 0, tilt: 35 * D, hood: 59 * D, fly: 0, flyT: 0, flyOn: true, aim: true, arm: 0, armUp: false, held: [], q: 0, pf: 0, alignedTime: 0, tags: 0, need: null, hit: 0, roll: 0, cd: 0, wh: [0, 0, 0, 0] }; }
let bid = 0; function ball(k, x, y, z) { return { id: bid = (bid + 1) % 4096, k, r: k ? NEC.r : POL.r, m: k ? NEC.m : POL.m, x, y, z, vx: 0, vy: 0, vz: 0, fl: -1, shot: 0, q: 0 }; }
const toBody = (h, x, y, z) => { const c = Math.cos(h.phi), s = Math.sin(h.phi); z -= HV.z; return [x - h.x, y * c + z * s, -y * s + z * c]; };
const toWorld = (h, w, a, b) => { const c = Math.cos(h.phi), s = Math.sin(h.phi); return [w + h.x, a * c - b * s, a * s + b * c + HV.z]; };
function reset(opt = {}) {
  S.pinWarnings={R:0,B:0};
  S.pin=BioRules.pins(al=>{
    S.pinWarnings[al]++;
    if(al===set.al)toast('G421 · Nhả đối thủ trước khi bị phạt!', 'bad');
  }); S.fouls={R:{G410:0,G421:0},B:{G410:0,G421:0}}; S.settled=false;
  S.t = 0; S.balls = []; S.st = { shots: 0, in: 0, tips: 0, hits: 0, coll: 0, dist: 0 };
  S.hive = { R: { x: -HV.x, phi: -30 * D, side: -1, tip: 0, tips: 0, c: 'R' }, B: { x: HV.x, phi: 30 * D, side: 1, tip: 0, tips: 0, c: 'B' } };
  const m = mir(), p = opt.pose || [-.45, -1.5, 90 * D];
  S.rb = newRobot(p[0] * m, p[1] * m, p[2] + (m < 0 ? Math.PI : 0)); S.rbs = [S.rb];
  for (let i = 0; i < (opt.pre ?? 4); i++) S.rb.held.push(RB.path - .1 - i * .075);
  if (opt.empty) return;
  FLOW.forEach((f, k) => { for (let i = 0; i < 4; i++) { const b = ball(0, f.x, f.y, .036 + i * .072); b.fl = k; S.balls.push(b); } });
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) S.balls.push(ball(0, -s * (1.755 - i * .075), -s * 1.755, .036));
  for (const h of [S.hive.R, S.hive.B]) for (let i = 0; i < 3; i++) { const q = toWorld(h, (i - 1) * .11, h.side * .3, HV.b0 + .05); S.balls.push(ball(h.c === 'R' ? 1 : 2, ...q)); }
  for (let i = 0; i < (opt.loose || 0); i++) { let x, y; do { x = rnd(-1.5, 1.5); y = rnd(-1.5, 1.5); } while (Math.abs(x) < .8 && Math.abs(y) < .7 || Math.hypot(x - S.rb.x, y - S.rb.y) < .45); S.balls.push(ball(0, x, y, .036)); }
}
// đẩy robot (hộp chữ nhật có hướng) ra khỏi một đường tròn
function pushCircle(r, cx, cy, cr) {
  const c = Math.cos(r.th), s = Math.sin(r.th), dx = cx - r.x, dy = cy - r.y, f = dx * c + dy * s, l = -dx * s + dy * c;
  const F = r.arm < .5 ? RB.nose : RB.hl, qf = cl(f, -RB.hl, F), ql = cl(l, -RB.hw, RB.hw); let ex = f - qf, ey = l - ql, d = Math.hypot(ex, ey);
  if (d >= cr) return 0;
  let nf, nl, pen;
  if (d > 1e-6) { nf = -ex / d; nl = -ey / d; pen = cr - d; }
  else { const a = [[F - f, -1, 0], [f + RB.hl, 1, 0], [RB.hw - l, 0, -1], [l + RB.hw, 0, 1]].sort((p, q) => p[0] - q[0])[0]; pen = a[0] + cr; nf = a[1]; nl = a[2]; }
  return bump(r, nf * c - nl * s, nf * s + nl * c, pen, qf * c - ql * s, qf * s + ql * c);
}
function bump(r, nx, ny, pen, px, py) {
  r.x += nx * pen; r.y += ny * pen;
  const vx = r.vx - r.w * py, vy = r.vy + r.w * px, vn = vx * nx + vy * ny; if (vn >= 0) return 0;
  const rn = px * ny - py * nx, k = 1 / (1 + rn * rn / .022), j = -1.1 * vn * k; r.vx += j * nx; r.vy += j * ny; r.w += j * rn / .022;
  return -vn;
}
const corners = r => { const c = Math.cos(r.th), s = Math.sin(r.th), F = r.arm < .5 ? RB.nose : RB.hl; return [[F, .15], [F, -.15], [RB.hl, RB.hw], [RB.hl, -RB.hw], [-RB.hl, RB.hw], [-RB.hl, -RB.hw]].map(p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c]); };
const FEET = []; for (const s of [-1, 1]) for (let i = -8; i <= 8; i++) FEET.push([s * .603, i * .06, .026]);
for (const L of LEGS) for (let i = 1; i < 10; i++) { const t = i * .043; FEET.push([L[0] + (L[3] - L[0]) * t, L[1] + (L[4] - L[1]) * t, .018]); }
for (const f of FLOW) FEET.push([f.x, f.y, .075]);
let posts = [];
function stepRobot(r, u, dt) {
  // lái mecanum
  const me = r === S.rb, sp = spec(r), lx = r.k && !r.hum ? LV[r.lv] : ONE, fk = Math.max(1, .1 / (r.iv = Math.max(.05, (sp.t4 * lx.t4 - .08) / 3))), ACC = sp.acc * lx.sp;
  const vm = sp.rpm * lx.sp / 60 * Math.PI * .104 * (u.slow ? .35 : 1), wm = Math.min(vm / .27, 7) * .85;
  let f = u.f, l = u.l; if ((me ? set.fc : u.fc) && !u.raw) { const a = (r.al === 'R' ? 0 : Math.PI) - r.th, c = Math.cos(a), s = Math.sin(a), q = f; f = q * c - l * s; l = q * s + l * c; }
  const sum = Math.max(1, Math.abs(f) + Math.abs(l) + Math.abs(u.w)); f = f / sum * vm; l = l / sum * vm * .85; const w = u.w / sum * wm;
  const c = Math.cos(r.th), s = Math.sin(r.th), tx = f * c - l * s, ty = f * s + l * c, ex = tx - r.vx, ey = ty - r.vy, e = Math.hypot(ex, ey), mx = ACC * dt;
  r.cmdX=tx;r.cmdY=ty;
  if (e > mx) { r.vx += ex / e * mx; r.vy += ey / e * mx; } else { r.vx = tx; r.vy = ty; }
  r.w += cl(w - r.w, -ACC * 5 * dt, ACC * 5 * dt); r.x += r.vx * dt; r.y += r.vy * dt; r.th = wrap(r.th + r.w * dt); if (me) S.st.dist += Math.hypot(r.vx, r.vy) * dt;
  const bf = r.vx * c + r.vy * s, bl = -r.vx * s + r.vy * c; [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach((p, i) => r.wh[i] += (bf - p[0] * p[1] * bl - p[1] * r.w * .26) / .052 * dt);
  // va chạm
  let hit = 0, post = false;
  for (const p of corners(r)) for (const [nx, ny, d] of [[1, 0, r.x + p[0] + HALF], [-1, 0, HALF - r.x - p[0]], [0, 1, r.y + p[1] + HALF], [0, -1, HALF - r.y - p[1]]]) if (d < 0) hit = Math.max(hit, bump(r, nx, ny, -d, p[0], p[1]));
  for (const o of FEET) if (Math.hypot(o[0] - r.x, o[1] - r.y) < .36) hit = Math.max(hit, pushCircle(r, ...o));
  for (const o of posts) { const h = pushCircle(r, o[0], o[1], .025); if (h > .05) post = true; hit = Math.max(hit, h); }
  r.cd -= dt; if (me && hit > .35 && r.cd < 0) { r.cd = .7; S.st.hits++; sfx('hit', hit); if (post && mode && mode.post) mode.post(); }
  // cơ cấu
  r.arm = cl(r.arm + (r.armUp ? 1 : -1) * dt * 2.5, 0, 1);
  vision(r, u, dt);
  // bấm bắn: tự quay bánh bắn, bấm một cái ra số quả ghi trong bảng thông số, giữ thì bắn liên tục
  if (u.fire && !r.pf) { if (r.held.length) r.q = Math.min(r.held.length, r.q + (r.k && !r.hum ? 1 : SPEC.own.tap)); else if (me && !u.intake && mode && !mode.demo) toast('Chưa có bóng, hút bóng trước', 'bad'); }
  r.pf = u.fire; if (u.rev || !r.held.length) r.q = 0; const fire = !u.rev && (u.fire || r.q) && r.held.length > 0, spin = fire || r.flyOn && r.held.length > 0;
  r.flyT = spin ? (r.aim && r.need ? r.need.v : r.man || 6) : 0;
  r.sc = (r.sc || 0) - dt; r.fly += (r.flyT - r.fly) * (1 - Math.exp(-dt / (r.flyT > r.fly ? (r.flyT - r.fly < 1 ? Math.min(.12, r.iv * .3) : SPEC.own.spin / 3) : spin ? .3 : 1.4)));
  const er = Math.abs(r.fly - r.flyT), ready = spin && er < .15; r.ready = ready && r.lock;
  const ok = fire && r.sc <= .08 / fk && r.ready;
  // con lăn và bóng trong máng
  const inn = u.intake && !u.rev, go = inn || fire, dir = u.rev ? -1 : go ? 1 : 0; r.roll = dir; if (NET.cl) return; // máy khách: bóng do máy chủ phòng tính
  if (dir) for (let i = 0; i < r.held.length; i++) {
    const top = i ? r.held[i - 1] - .073 : RB.path; let q = r.held[i] + dir * 1.25 * fk * dt;
    if (dir > 0) { const lim = i ? top : (ok ? RB.path : RB.path - .1); q = Math.min(q, Math.max(lim, r.held[i])); }
    r.held[i] = q;
  }
  if (r.held.length && r.held[r.held.length - 1] < 0) { r.held.pop(); const b = ball(0, r.x + c * (RB.nose + .06), r.y + s * (RB.nose + .06), .04); b.vx = r.vx + c * .8; b.vy = r.vy + s * .8; b.q = .6; S.balls.push(b); }
  if (ok && r.sc <= 0 && r.held.length && r.held[0] >= RB.path - .001) { shoot(r); r.q = Math.max(0, r.q - 1); r.sc = r.iv; }
}
function shoot(r) {
  const me = r === S.rb, G2 = spec(r).sg * (r.k && !r.hum ? LV[r.lv].sg : 1); r.held.shift(); const a = r.th + r.tu + gauss() * .8 * D * G2, el = r.hood + gauss() * .7 * D * G2, v = r.fly * (1 + gauss() * .012 * G2), c = Math.cos(a), s = Math.sin(a), cx = r.x + Math.cos(r.th) * RB.tx, cy = r.y + Math.sin(r.th) * RB.tx;
  const b = ball(0, cx + c * RB.ex, cy + s * RB.ex, RB.ez); b.vx = v * Math.cos(el) * c + r.vx; b.vy = v * Math.cos(el) * s + r.vy; b.vz = v * Math.sin(el); b.shot = 1; b.by = r; b.q = .4; S.balls.push(b); r.n.sh++; if (me) { S.st.shots++; sfx('shot', v); } r.fly *= 1 - SPEC.own.drop / 100;
}
// Limelight: thấy tag nào của HIVE mình không, rồi tính góc mâm, góc bắn và tốc độ
const TW = [6.5, 2.75, -2.75, -6.5].map(v => v * IN), TA = (21.457 - 9.938 + 2.75) * IN;
const TURRET_STOP = Math.PI;
// Góc đích đã chuẩn hóa. Hai đầu hành trình là hai điểm chặn riêng.
function turretError(position, target) {
  if (Math.abs(Math.abs(target) - TURRET_STOP) < 1e-9)
    target = position < 0 ? -TURRET_STOP : TURRET_STOP;
  return target - position;
}
function vision(r, u, dt) {
  const fx = r.sp && r.sp.fix, h = S.hive[r.al], cx = r.x + Math.cos(r.th) * RB.tx, cy = r.y + Math.sin(r.th) * RB.tx, a = r.th + r.tu, sd = h.side;
  const lx = cx + Math.cos(a) * -.03, ly = cy + Math.sin(a) * -.03, lz = RB.lensZ + .01; let n = 0;
  const N = toWorld({ x: 0, phi: h.phi }, 0, 0, -1), nz = N[2] - HV.z, F = [Math.cos(a) * Math.cos(r.tilt), Math.sin(a) * Math.cos(r.tilt), Math.sin(r.tilt)], R = [Math.sin(a), -Math.cos(a), 0], U = [-Math.cos(a) * Math.sin(r.tilt), -Math.sin(a) * Math.sin(r.tilt), Math.cos(r.tilt)];
  for (const w of TW) { const p = toWorld(h, w, sd * TA, -1.5 * IN), d = [p[0] - lx, p[1] - ly, p[2] - lz], L = Math.hypot(...d), z = d[0] * F[0] + d[1] * F[1] + d[2] * F[2], fc = -(d[1] * N[1] + d[2] * nz) / L;
    if (z > .1 && Math.abs((d[0] * R[0] + d[1] * R[1]) / z) < .5 && Math.abs((d[0] * U[0] + d[1] * U[1] + d[2] * U[2]) / z) < .37 && fc > .37 && 621 * .0825 * fc / L > 16 && !h.tip) n++; }
  r.tags = n;
  const m = toWorld(h, 0, sd * (HV.a0 + .19), HV.b0 + .13); if (r.sp && r.sp.mov) { m[0] -= r.vx * .72; m[1] -= r.vy * .72; } const dx = m[0] - cx, dy = m[1] - cy, dd = Math.hypot(dx, dy), want = wrap(Math.atan2(dy, dx) - r.th); r.dist = dd; r.want = want;
  const tg = toWorld(h, 0, sd * TA, 0), te = Math.atan2(tg[2] - lz, Math.hypot(tg[0] - lx, tg[1] - ly));
  if (r.aim) r.tilt += cl(cl(te, 0, 60 * D) - r.tilt, -3 * dt, 3 * dt);
  // tự ngắm: camera lia theo hướng HIVE, chỉ khoá và tính tốc độ khi thật sự thấy tag
  r.lt = (r.lt || 0) - dt;
  if (r.aim && !u.tl) { const tv = SPEC.own.tur * D * dt; if (!fx) r.tu += cl(turretError(r.tu, want), -tv, tv); if (n && (r.lt <= 0 || r.sideSeen!==sd || Math.abs(dd-r.lastDist)>.035)) { r.sideSeen=sd; r.lastDist=dd; r.lt = .06; const g = q => [dd * Math.abs((q[1] - cy) / dy) - RB.ex, q[2] - RB.ez], out = (m[1] - cy) * sd < 0; r.need = out ? solve(dd - RB.ex, m[2] - RB.ez, g(toWorld(h, 0, sd * HV.a1, HV.b0)), g(toWorld(h, 0, sd * HV.a1, HV.bt - .03))) : null; } if (!n) { r.need=null; r.lt=0; } }
  else { r.tu += u.tl * 2.7 * dt; if (!r.aim) r.need = null; }
  r.tu = cl(r.tu, -TURRET_STOP, TURRET_STOP); if (r.aim && r.need) r.hood += cl(r.need.el - r.hood, -1.5 * dt, 1.5 * dt);
  // Không nạp bóng qua cửa bắn khi chưa giữ được góc, kể cả khi giữ cò liên tục.
  const aligned = !h.tip && Math.abs(turretError(r.tu,want)) <= 1.5*D &&
    (r.aim ? n>0 && !!r.need && Math.abs(r.hood-r.need.el)<=D : !u.tl && (m[1]-cy)*sd<0);
  r.alignedTime=aligned?(r.alignedTime||0)+dt:0;
  r.lock=r.alignedTime>=.04;
}
const DRAG = .5 * 1.2 * .45 * Math.PI * POL.r ** 2 / POL.m;
function fly2(v, el, d) { let x = 0, z = 0, vx = v * Math.cos(el), vz = v * Math.sin(el); const h = .008; while (x < d && z > -1) { const k = DRAG * Math.hypot(vx, vz); vx -= k * vx * h; vz -= (G + k * vz) * h; x += vx * h; z += vz * h; if (vx < .2) return [-9, 0]; } return [z, Math.atan2(vz, vx)]; }
// lip: mép dưới, roof: mép nắp phía trước của CELL [khoảng cách, độ cao] mà bóng phải lọt qua
function solve(d, h, lip, roof) { let bst = null; if (d < .15) return null; for (let e = 48; e <= 72; e += 2) { let a = 3, b = 10; if (fly2(b, e * D, d)[0] < h) continue; for (let i = 0; i < 13; i++) { const m = (a + b) / 2; fly2(m, e * D, d)[0] < h ? a = m : b = m; } if (lip && (fly2(b, e * D, lip[0])[0] < lip[1] + .05 || roof[0] > .02 && fly2(b, e * D, roof[0])[0] > roof[1] - .055)) continue; const an = fly2(b, e * D, d)[1], q = Math.abs(an + 22 * D) + b * .02; if (!bst || q < bst.q) bst = { q, v: b, el: e * D }; } return bst; }

// 6 tấm của mỗi CELL trong hệ gắn với HIVE: [điểm, pháp tuyến vào trong, nửa biên]
const slope = (() => { const w = HV.w, h = HV.bt - HV.bs, L = Math.hypot(w, h); return [h / L, w / L, L]; })();
function hitCell(b, h, dt) {
  const p = toBody(h, b.x, b.y, b.z), sd = p[1] > 0 ? 1 : -1, a = Math.abs(p[1]); if (a < HV.a0 - .06 || a > HV.a1 + .06 || Math.abs(p[0]) > HV.w + .07 || p[2] < HV.b0 - .07 || p[2] > HV.bt + .07) { b.o = null; return; }
  const c = Math.cos(h.phi), s = Math.sin(h.phi), r = b.r, inA = a > HV.a0 - .01 && a < HV.a1;
  let v = [b.vx, (b.vy + h.om * (b.z - HV.z)) * c + (b.vz - h.om * b.y) * s, -(b.vy + h.om * (b.z - HV.z)) * s + (b.vz - h.om * b.y) * c];
  const rf = HV.bs + (1 - Math.abs(p[0]) / HV.w) * (HV.bt - HV.bs);
  const inside = b.o ? b.o.i : (Math.abs(p[0]) < HV.w && p[2] > HV.b0 && p[2] < rf && a > HV.a0); b.o = { i: a < HV.a1 ? inside : (Math.abs(p[0]) < HV.w && p[2] > HV.b0 && p[2] < rf) };
  const pl = (nx, na, nb, dist) => { // dist: khoảng cách tới tấm, dương ở phía trong
    const g = inside ? 1 : -1, q = dist * g; if (q > r || q < -.05 && !inside) return; const pen = r - q; nx *= g; na *= g; nb *= g; p[0] += nx * pen; p[1] += na * sd * pen; p[2] += nb * pen;
    const vn = v[0] * nx + v[1] * na * sd + v[2] * nb; if (vn < 0) { const e = vn < -.35 ? 1.3 : 1, tx = v[0] - vn * nx, ty = v[1] - vn * na * sd, tz = v[2] - vn * nb, tv = Math.hypot(tx, ty, tz), fr = Math.max(0, 1 - .22 * -vn * e / (tv + 1e-6) - .12 * dt); // Normal reaction on the panel about the pivot, projected onto the tipping direction.
      // Exclude resting solver contacts, exterior faces and impacts during a tip.
      if(inside && inA && sd===h.side && !h.tip && vn<-.35){
        const impulse=b.m*(-vn)*e;
        const torqueImpulse=impulse*(a*nb-p[2]*na);
        h.kick=cl((h.kick||0)+torqueImpulse/(HIVE_ARM*G*DAMP_TIME),-.043,.043);
      }
      v = [tx * fr + nx * vn * (1 - e), ty * fr + na * sd * vn * (1 - e), tz * fr + nb * vn * (1 - e)]; } };
  if (inside || inA) {
    if (inside) { pl(0, 0, 1, p[2] - HV.b0); pl(1, 0, 0, p[0] + HV.w); pl(-1, 0, 0, HV.w - p[0]); const g = p[0] > 0 ? 1 : -1; pl(-slope[0] * g, 0, -slope[1], (HV.bs - p[2]) * slope[1] + (HV.w - Math.abs(p[0])) * slope[0]); pl(0, 1, 0, a - HV.a0); }
    else { const q = [[p[2] - HV.b0, 0, 0, 1], [HV.w - Math.abs(p[0]), p[0] > 0 ? -1 : 1, 0, 0], [(HV.bs - p[2]) * slope[1] + (HV.w - Math.abs(p[0])) * slope[0], -slope[0] * Math.sign(p[0]), 0, -slope[1]], [a - HV.a0, 0, 1, 0]].sort((i, j) => i[0] - j[0])[0]; if (q[0] > -r) pl(q[1], q[2], q[3], q[0]); }
    const W = toWorld(h, p[0], p[1], p[2]); b.x = W[0]; b.y = W[1]; b.z = W[2]; const y = v[1] * c - v[2] * s, z = v[1] * s + v[2] * c; b.vx = v[0]; b.vy = y - h.om * (b.z - HV.z); b.vz = z + h.om * b.y;
    if (inside && sd === h.side && a < HV.a1 - .05 && b.shot === 1 && !h.tip) { b.shot = 2; if (b.by && h.c === b.by.al) { b.by.n.in++; if (b.by === S.rb) { S.st.in++; sfx('in'); } } }
  }
}
function hitCap(b, x0, y0, z0, x1, y1, z1, R) { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, t = cl(((b.x - x0) * dx + (b.y - y0) * dy + (b.z - z0) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); let nx = b.x - x0 - t * dx, ny = b.y - y0 - t * dy, nz = b.z - z0 - t * dz; const d = Math.hypot(nx, ny, nz); if (d >= R + b.r || d < 1e-6) return; nx /= d; ny /= d; nz /= d; const p = R + b.r - d; b.x += nx * p; b.y += ny * p; b.z += nz * p; const vn = b.vx * nx + b.vy * ny + b.vz * nz; if (vn < 0) { b.vx -= 1.4 * vn * nx; b.vy -= 1.4 * vn * ny; b.vz -= 1.4 * vn * nz; } }
let necT = 0;
function stepBalls(dt) {
  for (const r of S.rbs) { r._c = Math.cos(r.th); r._s = Math.sin(r.th); r._on = !S.settled && r.roll > 0 && r.arm < .3; }
  for (const b of S.balls) {
    if (b.fl >= 0) continue; if (b.q > 0) b.q -= dt;
    const sp = Math.hypot(b.vx, b.vy, b.vz), fc = b.z - b.r < .004;
    if (sp > .01 || !fc) { const k = .5 * 1.2 * .45 * Math.PI * b.r * b.r / b.m * sp; b.vx -= k * b.vx * dt; b.vy -= k * b.vy * dt; b.vz -= (G + k * b.vz) * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; }
    if (b.z < b.r) { b.z = b.r; if (b.vz < -.25) { b.vz *= -.36; b.vx *= .8; b.vy *= .8; } else b.vz = 0; const h = Math.hypot(b.vx, b.vy), f = h > .02 ? Math.max(0, 1 - .55 * dt / h - .25 * dt) : 0; b.vx *= f; b.vy *= f; }
    const lim = 1.795 - b.r; if (b.z < WALL_Z + .02 || Math.abs(b.x) < 1.79 && Math.abs(b.y) < 1.79 && b.z < WALL_Z) for (const k of ['x', 'y']) if (Math.abs(b[k]) > lim && Math.abs(b[k]) < 1.86) { const g = Math.sign(b[k]); b[k] = g * lim; if (b['v' + k] * g > 0) b['v' + k] *= -.45; }
    if (Math.abs(b.x) > 1.9 || Math.abs(b.y) > 1.9) if (b.z < .06) { b.out = (b.out || 0) + dt; if (b.out > 1.5) { b.x = cl(b.x, -1.7, 1.7); b.y = cl(b.y, -1.7, 1.7); b.vx = b.vy = 0; b.z = .05; b.out = 0; b.shot = 0; } }
    if (b.z > .7) { hitCell(b, S.hive.R, dt); hitCell(b, S.hive.B, dt); }
    if (Math.abs(b.x) < .72 && Math.abs(b.y) < .56) { for (const L of LEGS) hitCap(b, ...L, .013); hitCap(b, -.32, 0, 1.06, .32, 0, 1.06, .03); if (b.z < .1) for (const g of [-1, 1]) hitCap(b, g * .603, -.49, .028, g * .603, .49, .028, .027); }
    for (const [k,f] of FLOW.entries()) {
      const radial=Math.hypot(b.x-f.x,b.y-f.y);
      if(radial>.13)continue;
      const rim=.546+b.r;
      if(b.vz<0 && b.z<=rim && b.z-b.vz*dt>=rim && radial+b.r<=.0508){
        const stack=S.balls.filter(o=>o.fl===k);
        const z=stack.reduce((top,o)=>Math.max(top,o.z+o.r),0)+b.r;
        if(z<=rim){
          Object.assign(b,{fl:k,x:f.x,y:f.y,z,vx:0,vy:0,vz:0});
          if(b.k && b.by && limit-clock>60 && BioRules.inFlower(b,f))major(b.by.al,'G410');
          break;
        }
      }
      hitCap(b,f.x,f.y,0,f.x,f.y,.476,.07);
    }
    if(b.fl>=0)continue;
    for (const p of posts) hitCap(b, p[0], p[1], 0, p[0], p[1], .3, .02);
    // robot
    if (b.z < .46) for (const r of S.rbs) { const c = r._c, s = r._s, on = r._on, me = r === S.rb, bo = r.sp && r.sp.both, dx = b.x - r.x, dy = b.y - r.y; if (b.z < .46 && Math.abs(dx) < .34 && Math.abs(dy) < .34) {
      const f = dx * c + dy * s, l = -dx * s + dy * c;
      if (on && !(b.q > 0) && (bo ? Math.abs(f) : f) > .13 && (bo ? Math.abs(f) : f) < .295 && Math.abs(l) < .16 && b.z < .12) {
        if (b.k) { if (me && S.t > necT) { necT = S.t + 4; toast('NECTAR to 92 mm, máng chỉ vừa POLLEN 71 mm', 'bad'); } }
        else if (r.held.length < RB.cap && (!r.held.length || r.held[r.held.length - 1] > .07)) { b.dead = 1; r.held.push(0); r.n.c++; if (me) { S.st.coll++; sfx('pick'); } break; }
      }
      const F = r.arm < .5 && !(on && !b.k && r.held.length < RB.cap) ? RB.nose : RB.hl, H = Math.abs(f) < RB.hl ? .3 : .2; if (b.z > H + b.r || b.shot === 1 && b.q > 0) continue;
      const qf = cl(f, -RB.hl, F), ql = cl(l, -RB.hw, RB.hw), ef = f - qf, el = l - ql, d = Math.hypot(ef, el);
      if (d < b.r) { let nf, nl, p; if (d > 1e-6) { nf = ef / d; nl = el / d; p = b.r - d; } else { const q = [[F - f, 1, 0], [f + RB.hl, -1, 0], [RB.hw - l, 0, 1], [l + RB.hw, 0, -1]].sort((i, j) => i[0] - j[0])[0]; nf = q[1]; nl = q[2]; p = q[0] + b.r; }
        const nx = nf * c - nl * s, ny = nf * s + nl * c; b.x += nx * p; b.y += ny * p; const vn = (b.vx - r.vx + r.w * dy) * nx + (b.vy - r.vy - r.w * dx) * ny; if (vn < 0) { b.by=r; b.vx -= 1.2 * vn * nx; b.vy -= 1.2 * vn * ny; } }
    } }
  }
  const B = S.balls; for (let i = 0; i < B.length; i++) { const a = B[i]; if (a.fl >= 0) continue; for (let j = i + 1; j < B.length; j++) { const b = B[j]; if (b.fl >= 0) continue; const x = b.x - a.x, R = a.r + b.r; if (x > R || x < -R) continue; const y = b.y - a.y; if (y > R || y < -R) continue; const z = b.z - a.z, d = Math.hypot(x, y, z); if (d >= R || d < 1e-6) continue;
    const nx = x / d, ny = y / d, nz = z / d, p = (R - d) / 2; a.x -= nx * p; a.y -= ny * p; a.z -= nz * p; b.x += nx * p; b.y += ny * p; b.z += nz * p; const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz; if (vn < 0) { const J = -1.35 * vn / (1 / a.m + 1 / b.m); a.vx -= J / a.m * nx; a.vy -= J / a.m * ny; a.vz -= J / a.m * nz; b.vx += J / b.m * nx; b.vy += J / b.m * ny; b.vz += J / b.m * nz; } } }
  if (B.some(b => b.dead)) S.balls = B.filter(b => !b.dead);
  // lấy POLLEN ở chân FLOWER
  for(const r of S.rbs){
    r.fd=Math.max(0,(r.fd||0)-dt);
    if(S.settled||r.roll<=0||r.arm>=.42||r.fd>0||r.held.length>=RB.cap||r.held.at(-1)<.073)continue;
    for(const [k,f] of FLOW.entries()){
      const x=f.x-r.x,y=f.y-r.y,forward=x*r._c+y*r._s,side=-x*r._s+y*r._c;
      // Contact with the 75 mm Flower base, allowing 6 mm of roller compliance.
      if(forward<.19||Math.abs(side)>.155||
         Math.hypot(Math.max(0,forward-RB.nose),Math.max(0,Math.abs(side)-.15))>.081)continue;
      const stack=S.balls.filter(b=>b.fl===k).sort((a,b)=>a.z-b.z);
      if(!stack.length||stack[0].k)continue;
      S.balls.splice(S.balls.indexOf(stack[0]),1);
      for(const b of stack.slice(1))b.z-=2*POL.r;
      r.held.push(0);r.fd=FLOWER_INTERVAL;r.n.c++;
      if(r===S.rb){S.st.coll++;sfx('pick')}
      break;
    }
  }
}
function stepHive(dt) {
  for (const h of [S.hive.R, S.hive.B]) {
    h.om = 0;
    if (h.tip) { const t0 = h.tip; h.tip = Math.max(0, h.tip - dt / 1.1); const e = t => { t = 1 - t; return t * t * (3 - 2 * t); }, p = h.phi; h.phi = h.from + (h.to - h.from) * e(h.tip); h.om = (h.phi - p) / dt; if (!h.tip) { h.mass=h.kick=0; h.side *= -1; h.tips++; if (h.c === set.al) { S.st.tips++; toast('HIVE lật, +20 điểm', 'good'); } else if (S.rbs.length > 1) toast('Đối thủ lật HIVE, +20 điểm', 'bad'); sfx('tip'); } continue; }
    let mass=0;
    for(const b of S.balls){
      if(b.fl>=0||b.z<.8)continue;
      const [x,y,z]=toBody(h,b.x,b.y,b.z),a=y*h.side;
      if(a>HV.a0&&a<HV.a1&&Math.abs(x)<HV.w&&z>HV.b0&&z<HV.bt&&Math.hypot(b.vx,b.vy,b.vz)<.5)mass+=b.m;
    }
    h.mass=mass;
    h.kick=(h.kick||0)*Math.exp(-dt/DAMP_TIME);
    h.ok=mass+h.kick>=TIP_MASS?(h.ok||0)+dt:0;
    if(h.ok>=TIP_HOLD){
      h.ok=0;h.tip=1;h.from=h.phi;h.to=-h.phi;h.kick=0;
    }
  }
}
const IDLE = { raw: 1, f: 0, l: 0, w: 0, tl: 0 };
function step(u, dt) {
  S.t += dt; stepHive(dt); stepRobot(S.rb, u, dt); const L = S.rbs; for (let i = 1; i < L.length; i++) stepRobot(L[i], S.run && !over ? (L[i].peer ? NET.input(L[i], dt) : drive(L[i], dt)) : IDLE, dt);
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a=L[i],b=L[j],contact=clash(a,b);
    if(S.run&&!over&&mode?.vs&&a.al!==b.al){
      const dir=contact||0;
      if(S.pin(a,b,dir,dt))major(a.al,'G421');
      if(S.pin(b,a,-dir,dt))major(b.al,'G421');
    }
  }
  stepBalls(dt);
}
const cellBalls = (al = set.al) => { const h = S.hive[al]; let n = 0; for (const b of S.balls) if (b.fl < 0 && b.z > .7) { const p = toBody(h, b.x, b.y, b.z), a = p[1]*h.side; if (a > HV.a0 && a < HV.a1 && Math.abs(p[0]) < HV.w && p[2] > HV.b0 && p[2] < HV.bt) n++; } return n; };
const parked=(r=S.rb)=>BioRules.overlap(r,LOADZ[r.al],RB);
function major(al,rule){
  if(!mode?.vs && !['match','ranked'].includes(mode?.id))return;
  S.fouls[al][rule]++;
  toast(rule+' · '+(al===set.al?'Đối thủ':'Đội bạn')+' +20',al===set.al?'bad':'good');
}
const foulPoints=al=>20*(S.fouls[al].G421+S.fouls[al].G410);
function tally(al,field=BioRules.field(S.balls,FLOW)){
  const {garden,flower,bottom}=field[al],cell=cellBalls(al),park=S.rbs.filter(r=>r.al===al&&parked(r)).length;
  const bonus=garden+flower+bottom;
  return {garden,flower,bottom,cell,park,bonus,points:S.hive[al].tips*20+cell*2+park*5+bonus+foulPoints(foe(al))};
}
// Stop motors at the horn. Finish airborne balls and the bistable HIVE motion.
function settle(){
  if(S.settled||NET.cl)return;
  S.settled=true;
  for(const r of S.rbs)r.vx=r.vy=r.w=r.roll=0;
  let quiet=0;
  for(let i=0;i<1440&&quiet<84;i++){
    stepHive(DT);stepBalls(DT);
    const active=S.hive.R.tip||S.hive.B.tip||S.balls.some(b=>b.fl<0&&Math.hypot(b.vx,b.vy,b.vz)>.055);
    quiet=active?0:quiet+1;
  }
}


/* ---------- 2b. Robot khác trên sân ---------- */
// Thông số theo kiểu thiết kế mạnh của mùa, không phải bản sao CAD của đội nào. sg: độ tản khi bắn, feed: tốc độ chuyền
const SPEC = {
  own: { n: 'FPT 23321', d: 'Khung đen vàng, tháp xoay và một bánh bắn.', rpm: 312, acc: 5, t4: .95, sg: 1, m: 1, spin: .8, drop: 5, tur: 300, tap: 4 },
  mov: { n: 'Bắn khi đang chạy', d: 'Đầu hút rộng, mâm xoay tự bù vận tốc nên vừa chạy vừa bắn. Lấy ý từ 21229 Quality Control.', rpm: 400, acc: 6.5, t4: 1.2, sg: .9, m: 1, mov: 1 },
  fast: { n: 'Chuyền siêu nhanh', d: 'Khung gầm nhẹ, xả 4 bóng rất nhanh. Lấy ý từ 16010 Astra Machina.', rpm: 470, acc: 7.5, t4: .8, sg: 1.05, m: .9 },
  low: { n: 'Mâm xoay thấp', d: 'Cụm bắn thấp, đầu hút nâng được, lấy bóng ở FLOWER tốt. Lấy ý từ 16095 FatDragon.', rpm: 420, acc: 6.5, t4: 1, sg: .85, m: 1, fl: 1 },
  dual: { n: 'Hai đầu hút', d: 'Hút cả trước lẫn sau, không có mâm xoay nên ngắm bằng thân, bắn rất chụm. Lấy ý từ dự án mở biobuzz-robot-2026.', rpm: 390, acc: 6, t4: 1.1, sg: .55, m: 1.05, both: 1, fix: 1 },
  def: { n: 'Phòng thủ', d: 'Nặng, khỏe, chen vào đường bắn khi bạn có bóng. Kèm sát khoảng 2,5 giây thì lùi ra.', rpm: 435, acc: 8, t4: 1.8, sg: 1.5, m: 1.35, def: 1 }
};
// k: đi bao nhiêu phần tốc độ, sp: nhân tốc độ và độ bốc, t4: nhân thời gian bắn 4 quả, sg: nhân độ tản, wait: ngắm thêm, rest: nghỉ sau mỗi lượt bắn
const ONE = { sp: 1, t4: 1 }, LV = { e: { n: 'Dễ', k: .26, sp: 1, t4: 1.8, sg: 3.6, wait: 2, rest: 8 }, m: { n: 'Vừa', k: .5, sp: 1, t4: 1.3, sg: 2, wait: .7, rest: 3 }, h: { n: 'Mạnh', k: 1, sp: 1, t4: 1, sg: 1, wait: .05, rest: 0 }, x: { n: 'Rất mạnh', k: 1, sp: 1.2, t4: .8, sg: .75, wait: 0, rest: 0 }, c: { n: 'Vô địch', k: 1, sp: 1.45, t4: .6, sg: .5, wait: 0, rest: 0 } };
const spec = r => r.sp || SPEC.own, foe = a => a === 'R' ? 'B' : 'R';
function addBots(L) { // L: [kiểu, 'mate' hoặc 'foe']
  const m = mir(), P = { mate: [[-1.5, -.15, 0]], foe: [[.45, 1.5, 270], [1.5, .15, 180]] };
  for (const [k, w] of L) { const p = P[w].shift(), r = newRobot(p[0] * m, p[1] * m, p[2] * D + (m < 0 ? Math.PI : 0)); r.k = k; r.sp = SPEC[k]; r.al = w === 'mate' ? set.al : foe(set.al); r.lv = w === 'mate' && 'xc'.includes(set.lv) ? 'h' : set.lv; r.ix = S.rbs.length; for (let i = 0; i < 4; i++) r.held.push(RB.path - .1 - i * .075); S.rbs.push(r); }
}
// va chạm hai robot: hai hộp chữ nhật có hướng, tách theo trục chồng lấn ít nhất
function clash(a, b) {
  if (Math.hypot(a.x - b.x, a.y - b.y) > .6) return;
  const Q = [a, b].map(r => { const c = Math.cos(r.th), s = Math.sin(r.th), F = r.arm < .5 ? RB.nose : RB.hl; return { ax: [[c, s], [-s, c]], v: [[F, RB.hw], [F, -RB.hw], [-RB.hl, -RB.hw], [-RB.hl, RB.hw]].map(p => [r.x + p[0] * c - p[1] * s, r.y + p[0] * s + p[1] * c]), c, s, F, r }; });
  let pen = 1e9, nx = 0, ny = 0;
  for (const q of Q) for (const [x, y] of q.ax) { let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of Q[0].v) { const t = p[0] * x + p[1] * y; a0 = Math.min(a0, t); a1 = Math.max(a1, t); } for (const p of Q[1].v) { const t = p[0] * x + p[1] * y; b0 = Math.min(b0, t); b1 = Math.max(b1, t); }
    const o1 = a1 - b0, o2 = b1 - a0; if (o1 <= 0 || o2 <= 0) return; const o = Math.min(o1, o2), g = o1 < o2 ? -1 : 1; if (o < pen) { pen = o; nx = x * g; ny = y * g; } }
  const isIn = (q, p) => { const dx = p[0] - q.r.x, dy = p[1] - q.r.y, f = dx * q.c + dy * q.s, l = -dx * q.s + dy * q.c; return f > -RB.hl - .004 && f < q.F + .004 && Math.abs(l) < RB.hw + .004; }, C = [...Q[0].v.filter(p => isIn(Q[1], p)), ...Q[1].v.filter(p => isIn(Q[0], p))];
  const px = C.length ? C.reduce((t, p) => t + p[0], 0) / C.length : (a.x + b.x) / 2, py = C.length ? C.reduce((t, p) => t + p[1], 0) / C.length : (a.y + b.y) / 2;
  const ma = spec(a).m, mb = spec(b).m, wa = mb / (ma + mb); a.x += nx * pen * wa; a.y += ny * pen * wa; b.x -= nx * pen * (1 - wa); b.y -= ny * pen * (1 - wa);
  const ra = [px - a.x, py - a.y], rb = [px - b.x, py - b.y], vx = a.vx - a.w * ra[1] - b.vx + b.w * rb[1], vy = a.vy + a.w * ra[0] - b.vy - b.w * rb[0], vn = vx * nx + vy * ny;
  // The contact normal points from B to A. A glancing hit or mutual push isn't a pin.
  const pushA=-nx*a.cmdX-ny*a.cmdY,pushB=nx*b.cmdX+ny*b.cmdY;
  const direction=pushA>.16 && pushA>pushB+.08 && Math.hypot(b.vx,b.vy)<.12 ? 1 :
    pushB>.16 && pushB>pushA+.08 && Math.hypot(a.vx,a.vy)<.12 ? -1 : 0;
  a.tc = b.tc = S.t; if (vn >= 0) return direction;
  const I = .022, ca = ra[0] * ny - ra[1] * nx, cb = rb[0] * ny - rb[1] * nx, j = -(vn < -.35 ? 1.08 : 1) * vn / (1 / ma + 1 / mb + ca * ca / (I * ma) + cb * cb / (I * mb));
  a.vx += j * nx / ma; a.vy += j * ny / ma; a.w += j * ca / (I * ma); b.vx -= j * nx / mb; b.vy -= j * ny / mb; b.w -= j * cb / (I * mb);
  if (-vn > .35 && (a === S.rb || b === S.rb) && S.rb.cd < 0) { S.rb.cd = .7; S.st.hits++; sfx('hit', -vn); }
  return direction;
}
const blk = (x0, y0, x1, y1) => { for (let i = 0; i <= 20; i++) { const x = x0 + (x1 - x0) * i / 20, y = y0 + (y1 - y0) * i / 20; if (Math.abs(x) < .84 && Math.abs(y) < .74) return true; } return false; };
const inZ = (z, x, y, e = 0) => x > z[0] - e && x < z[1] + e && y > z[2] - e && y < z[3] + e;
const parkAt = (al, i) => { const g = al === 'R' ? 1 : -1; return [-1.4 * g, (i ? 1.12 : .68) * g]; };
// lái tự động: đi gom bóng, chọn chỗ bắn trống, tránh robot khác, cuối trận về đỗ
function drive(r, dt) {
  const A = r.ai, h = S.hive[r.al], sp = spec(r), lv = LV[r.lv || 'h'], u = { raw: 1, f: 0, l: 0, w: 0, tl: 0, intake: 0, fire: 0, rev: 0, slow: 0 }, n = r.held.length, left = limit ? limit - clock : 999, mate = S.rbs.filter(o => o !== r && o.al === r.al);
  A.t += dt; A.pk = (A.pk || 0) - dt; A.ev = (A.ev || 0) - dt; A.bk = (A.bk || 0) - dt; r.aim = true; r.armUp = false; r.flyOn = n > 1;
  const go = s => { if (A.s !== s) { A.s = s; A.t = 0; A.pk = 0; A.lk = 0; } };
  if (left < 14 && (!n || left < 8)) go('park'); else if (A.s === 'go' && (n >= RB.cap || n >= 3 && A.t > 6 || n && (A.no > .6 || left < 24))) go('shoot'); else if (A.s === 'shoot' && (!n || A.t > 13)) { A.sk = A.sp; go('go'); A.rs = r.k ? lv.rest : 0; }
  let gx = r.x, gy = r.y, ga = r.th, tgt = null, mx = 1;
  if (sp.def && A.s !== 'park' && A.bk <= 0) { tgt = S.rbs.filter(o => o.al !== r.al).sort((a, b) => b.held.length - a.held.length)[0]; if (tgt && tgt.held.length < 2) tgt = null; }
  if (tgt) { // phòng thủ: chen giữa đối thủ và chỗ bắn, không kèm quá lâu
    const H = S.hive[tgt.al], ex = H.x - tgt.x, ey = H.side * 1.2 - tgt.y, L = Math.hypot(ex, ey) || 1, q = Math.min(.44, L); gx = tgt.x + ex / L * q; gy = tgt.y + ey / L * q; ga = Math.atan2(tgt.y - r.y, tgt.x - r.x);
    A.pin = Math.max(0, (A.pin || 0) + (S.t - (r.tc || -9) < .1 ? dt : -dt * .5)); if (A.pin > 2.5) { A.pin = 0; A.bk = 3.5; }
  } else if (A.s === 'park') { const z = [0, 1].map(i => parkAt(r.al, i)).sort((a, b) => busy(a) - busy(b) || Math.hypot(a[0] - r.x, a[1] - r.y) - Math.hypot(b[0] - r.x, b[1] - r.y))[0]; [gx, gy] = z; ga = r.al === 'R' ? Math.PI : 0; }
  else if (A.s === 'shoot') {
    if (A.pk <= 0 || A.sd !== h.side) { A.pk = .4; A.sd = h.side; let b = 1e9; for (const o of [0, -.55, .55]) { const p = [h.x + o, h.side * 1.28], c = Math.hypot(p[0] - r.x, p[1] - r.y) + busy(p) * 1.6 + (A.sk === o ? .8 : 0) - (A.sp === o ? .3 : 0); if (c < b) { b = c; A.p = p; A.so = o; } } A.sp = A.so; }
    [gx, gy] = A.p; ga = sp.fix ? r.th + (r.want || 0) : Math.atan2(-gy, h.x - gx); if (sp.fix && Math.hypot(gx - r.x, gy - r.y) > .7) ga = Math.atan2(-gy, h.x - gx);
  } else {
    if (A.pk <= 0 || A.b && (A.b.dead || A.b.fl >= 0 || A.b.z > .25)) {
      A.pk = .35; let b = 1e9, B = null, Fk = -1; const Z = LOADZ[foe(r.al)];
      for (const o of S.balls) { if (o.fl >= 0 || o.k || o.z > .1 || Math.abs(o.x) > 1.8 || Math.abs(o.y) > 1.8 || Math.abs(o.x) < .85 && Math.abs(o.y) < .72 || (o.no && o.no[r.ix || 0] > S.t) || inZ(Z, o.x, o.y, .05)) continue; const c = Math.hypot(o.x - r.x, o.y - r.y) + (Math.abs(o.x) > 1.55 ? .25 : 0) + (Math.abs(o.y) > 1.55 ? .25 : 0) + (mate.some(q => q.ai.b === o && q !== S.rb) ? 1 : 0) + (blk(r.x, r.y, o.x, o.y) ? .6 : 0) - (o === A.b ? .3 : 0); if (c < b) { b = c; B = o; } }
      FLOW.forEach((f, k) => { if (!S.balls.some(o => o.fl === k) || (A.fn && A.fn[k] > S.t)) return; const p = [f.x + f.nx * .3, f.y + f.ny * .3], c = Math.hypot(p[0] - r.x, p[1] - r.y) + (sp.fl ? .1 : .6) + busy(p) * 2 + (blk(r.x, r.y, ...p) ? .6 : 0) - (A.fk === k ? .3 : 0); if (c < b) { b = c; B = null; Fk = k; } });
      if (B !== A.b || Fk !== A.fk) A.bt = 0; A.b = B; A.fk = Fk;
    }
    A.bt = (A.bt || 0) + dt; A.no = A.b || A.fk >= 0 ? 0 : (A.no || 0) + dt;
    if (A.bt > 4.5) { if (A.b) (A.b.no = A.b.no || {})[r.ix || 0] = S.t + 8; else if (A.fk >= 0) (A.fn = A.fn || {})[A.fk] = S.t + 10; A.pk = 0; A.bt = 0; }
    if (A.b) { const o = A.b, wx = Math.abs(o.x) > 1.6, wy = Math.abs(o.y) > 1.6; gx = o.x; gy = o.y; ga = Math.atan2(o.y - r.y, o.x - r.x);
      if (wx || wy) { const ax = o.x > 0 ? 0 : Math.PI, ay = o.y > 0 ? Math.PI / 2 : -Math.PI / 2; ga = wx && wy ? (Math.abs(wrap(ax - r.th)) < Math.abs(wrap(ay - r.th)) ? ax : ay) : wx ? ax : ay; gx = cl(o.x - Math.cos(ga) * .19, -1.6, 1.6); gy = cl(o.y - Math.sin(ga) * .19, -1.6, 1.6); } u.intake = 1; }
    else if (A.fk >= 0) { const f = FLOW[A.fk]; gx = f.x + f.nx * .285; gy = f.y + f.ny * .285; ga = Math.atan2(-f.ny, -f.nx); u.intake = 1; if (Math.hypot(gx - r.x, gy - r.y) < .1 && Math.abs(wrap(ga - r.th)) < .2 && n < RB.cap && A.bt > 4) A.bt = 2.5; }
    else { gx = -1.15 * (r.al === 'R' ? 1 : -1); gy = h.side * 1.1; ga = Math.atan2(-gy, -gx); }
  }
  const sv = Math.hypot(r.vx, r.vy); A.lk = r.lock ? (A.lk || 0) + dt : 0;
  if (n && A.lk > lv.wait && (A.s === 'shoot' ? r.dist < 1.75 && (sp.mov || sv < .45) : sp.mov && n > 1 && r.dist > .95 && r.dist < 1.7)) u.fire = 1;
  let tx = gx, ty = gy;
  if (blk(r.x, r.y, gx, gy)) { let b = 1e9; for (const c of [[-1.12, -1.05], [1.12, -1.05], [1.12, 1.05], [-1.12, 1.05]]) { const d = Math.hypot(c[0] - r.x, c[1] - r.y) + Math.hypot(c[0] - gx, c[1] - gy) + (blk(r.x, r.y, ...c) ? 5 : 0) + (blk(...c, gx, gy) ? 1.2 : 0) + (Math.hypot(c[0] - r.x, c[1] - r.y) < .15 ? 9 : 0); if (d < b) { b = d; tx = c[0]; ty = c[1]; } } }
  let dx = tx - r.x, dy = ty - r.y; const d = Math.hypot(dx, dy) || 1e-6; let e = wrap(ga - r.th); if (sp.both && A.s === 'go' && Math.abs(e) > Math.PI / 2) e = wrap(e + Math.PI);
  if (A.s === 'go' && Math.abs(e) > .5 && d < .6 && !tgt) mx = .15; const v = Math.min(1, d * 2.4) * mx; dx = d > .025 ? dx / d * v : 0; dy = d > .025 ? dy / d * v : 0;
  for (const o of S.rbs) if (o !== r && o !== tgt) { const ox = r.x - o.x, oy = r.y - o.y, q = Math.hypot(ox, oy) || 1; if (q < .72) { const k = (.72 - q) * 2.2, g = ox * dy - oy * dx > 0 ? 1 : -1; dx += ox / q * k - oy / q * k * .9 * g; dy += oy / q * k + ox / q * k * .9 * g; } }
  // kẹt chỗ thì lách ngẫu nhiên
  A.ck = (A.ck || 0) + dt; if (A.ck > .9) { if (d > .22 && !tgt && !u.fire && mx === 1 && Math.hypot(r.x - (A.ox ?? 9), r.y - (A.oy ?? 9)) < .07) { A.ev = .55; A.ea = rnd(-3.14, 3.14); A.pk = 0; if (A.b) A.bt = (A.bt || 0) + 1.5; } A.ck = 0; A.ox = r.x; A.oy = r.y; }
  if ((A.rs = (A.rs || 0) - dt) > 0 && A.s === 'go') { dx *= .1; dy *= .1; A.ev = 0; A.ck = 0; }
  if (A.ev > 0) { dx = Math.cos(A.ea) * .8; dy = Math.sin(A.ea) * .8; }
  const L = Math.hypot(dx, dy), c = Math.cos(r.th), s = Math.sin(r.th), K = (r.k ? lv.k : .85) / Math.max(1, L); u.f = (dx * c + dy * s) * K; u.l = (-dx * s + dy * c) * K; u.w = cl(e * 1.6, -.6, .6) * (r.k ? .55 + .45 * lv.k : 1); return u;
  function busy(p) { return S.rbs.some(o => o !== r && Math.hypot(o.x - p[0], o.y - p[1]) < .42) ? 1 : 0; }
}
const autopilot = dt => drive(S.rb, dt);

/* ---------- 3. Điều khiển ---------- */
const K = {}, T = { f: 0, l: 0, w: 0, intake: 0, fire: 0 }, P = { b: [] };
const KEYS = [['Di chuyển', 'Cần trái', 'W A S D'], ['Xoay robot', 'Cần phải', 'Q, E'], ['Hút bóng (giữ)', 'LT', 'F'], ['Bắn (bấm một cái: xả loạt, giữ: liên tục)', 'RT', 'Phím cách'], ['Tắt, bật quay sẵn bánh bắn', 'RB', 'R'], ['Tự ngắm Limelight', 'A', 'T'], ['Đảo con lăn, nhả bóng (giữ)', 'B', 'G'], ['Nâng, hạ đầu hút', 'X', 'X'], ['Lái theo sân hoặc theo robot', 'Y', 'V'], ['Đi chậm (giữ)', 'LB', 'Shift'], ['Xoay mâm bằng tay', 'D-pad trái, phải', 'Mũi tên trái, phải'], ['Tốc độ bắn bằng tay', 'D-pad lên, xuống', 'Mũi tên lên, xuống'], ['Đổi góc nhìn', 'Back', 'C'], ['Tạm dừng', 'Start', 'P']];
function clearKeyboard(){ for(const key in K) K[key]=0; T.tap=0; }
const bindings=window.createBindings(KEYS,clearKeyboard,()=>{if(mode)NET.ui()});
addEventListener('keydown',e=>{
  if(!mode || $('duelDialog').open || $('ranking').open || $('bindings').open || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.target.isContentEditable)return;
  const key=bindings.resolve(e.code);
  if(!key)return;
  if(!$('pau').classList.contains('hide') && !['KeyP','Escape'].includes(key))return;
  e.preventDefault();
  if(e.repeat)return;
  if(key==='Space' && S.run)T.tap=1;
  const action={KeyR:'fly',KeyT:'aim',KeyX:'arm',KeyV:'fc',KeyC:'cam',KeyP:'pause',Escape:'pause'}[key];
  if(action)press(action);
  K[key]=1;
});
addEventListener('keyup',e=>{const key=bindings.resolve(e.code);if(key)K[key]=0});
addEventListener('blur',clearKeyboard);
const dz = v => { const a = Math.abs(v); return a < .08 ? 0 : Math.sign(v) * ((a - .08) / .92) ** 1.6; };
let gpName = '';
function pad() { let g = null; try { g = [...navigator.getGamepads()].find(p => p && p.connected && p.buttons.length > 9); } catch (e) { } const n = g ? g.id.replace(/\(.*/, '').trim() || 'Tay cầm' : ''; if (n !== gpName) { gpName = n; $('gpst').textContent = n ? 'Đã nhận tay cầm: ' + n : 'Chưa thấy tay cầm. Cắm vào rồi bấm một nút bất kỳ.'; } return g; }
function input() {
  const u = { f: 0, l: 0, w: 0, tl: 0, intake: 0, fire: 0, rev: 0, slow: 0 }, k = c => K[c] ? 1 : 0;
  u.f = k('KeyW') - k('KeyS'); u.l = k('KeyA') - k('KeyD'); u.w = (k('KeyQ') - k('KeyE')) * .75; u.intake = k('KeyF'); u.fire = k('Space'); u.rev = k('KeyG'); u.slow = k('ShiftLeft') || k('ShiftRight'); u.tl = k('ArrowLeft') - k('ArrowRight'); let ud = k('ArrowUp') - k('ArrowDown');
  const g = pad(); if (g) { const b = i => g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > .3) ? 1 : 0, was = P.b; u.f += dz(-g.axes[1]); u.l += dz(-g.axes[0]); u.w += dz(-g.axes[2]); u.intake |= b(6); u.fire |= b(7); u.rev |= b(1); u.slow |= b(4); u.tl += b(14) - b(15); ud += b(12) - b(13);
    if (mode) for (const [i, a] of [[5, 'fly'], [0, 'aim'], [2, 'arm'], [3, 'fc'], [8, 'cam'], [9, 'pause']]) if (b(i) && !was[i]) press(a); P.b = g.buttons.map((_, i) => b(i)); }
  u.f += T.f; u.l += T.l; u.w += T.w; u.intake |= T.intake; u.fire |= T.fire | T.tap; T.tap = 0; const m = Math.hypot(u.f, u.l); if (m > 1) { u.f /= m; u.l /= m; } u.w = cl(u.w, -1, 1);
  if (ud && S.rb) S.rb.man = cl((S.rb.man || 6) + ud * .02, 3, 9); if (u.tl && S.rb && S.rb.aim) { S.rb.aim = false; toast('Chuyển sang ngắm tay'); } return u;
}
function press(a) {
  if (!a || !mode || mode.demo && a !== 'cam' && a !== 'pause') return; const r = S.rb;
  if (a === 'pause') return pause(); if (!S.run) return;
  if (a === 'fly') { r.flyOn = !r.flyOn; toast(r.flyOn ? 'Bánh bắn quay sẵn khi có bóng' : 'Bánh bắn chỉ quay khi bấm bắn'); } else if (a === 'aim') { r.aim = !r.aim; toast(r.aim ? 'Tự ngắm: bật' : 'Tự ngắm: tắt, xoay mâm bằng tay'); } else if (a === 'arm') r.armUp = !r.armUp; else if (a === 'fc') { set.fc = !set.fc; save('cfg', set); toast(set.fc ? 'Lái theo sân' : 'Lái theo đầu robot'); sync(); } else if (a === 'cam') { set.cam = (set.cam + 1) % 4; save('cfg', set); toast('Góc nhìn: ' + ['đứng ở khu lái', 'sau lưng robot', 'từ trên xuống', 'mắt Limelight'][set.cam]); }
  if (mode.on) mode.on(a);
}

/* ---------- 4. Bài tập ---------- */
let mode = null, clock = 0, limit = 0, waitT = 0, over = false, extra = 0;
const goal = (a, b) => { $('g1').textContent = a; $('g2').textContent = b; };
const near = (x, y, d) => Math.hypot(S.rb.x - x, S.rb.y - y) < d, rb = () => S.rb;
const GATES = [[-1.0, -1.1, 0], [-.1, -1.25, 0], [1.15, -1.05, 45], [1.2, -.1, 90], [1.1, 1.0, 135], [.05, 1.25, 180], [-1.05, 1.1, 200], [-1.25, .0, 270]];
const STOPS = [[-1.1, -.9, 90], [-.33, -1.15, 90], [.95, -1.2, 0], [1.2, .9, 180], [-.33, 1.15, 270], [-1.5, .9, 180]];
let gi = 0, holdT = 0, tut = 0, tb = {};
const tutorialSteps = () => [
  ['Đi tới, lùi, sang ngang', 'Dùng cần trái hoặc ' + bindings.describe(0) + '. Đi đủ 2 mét theo mọi hướng.', () => S.st.dist > 2],
  ['Xoay tại chỗ', 'Cần phải hoặc ' + bindings.describe(1) + '. Xoay trọn một vòng.', () => (tb.w = (tb.w || 0) + Math.abs(S.rb.w) / 60) > 6.3],
  ['Hút bóng', 'Quay đầu có con lăn vàng về phía bóng, giữ LT hoặc ' + bindings.describe(2) + ' rồi đi tới. Hút 2 quả.', () => S.st.coll >= 2],
  ['Tìm AprilTag', 'Đứng trước miệng CELL đang ở trên cao, cách tâm sân khoảng 1 mét, tới khi ô Limelight chuyển xanh.', () => S.rb.lock],
  ['Bắn', 'Bấm RT hoặc ' + bindings.describe(3) + ' một cái, robot xả hết bóng đang có. Đưa 1 quả vào CELL.', () => S.st.in >= 1],
  ['Lật HIVE', 'CELL có sẵn 3 NECTAR. Tải tĩnh 196 g hoặc cú va đủ mạnh có thể làm HIVE lật.', () => S.st.tips >= 1]];
const total = al => tally(al).points;
function vsTick() {
  const left = limit - clock; goal(left < 20 ? 'Về khu LOADING ZONE' : mode.n, left < 20 ? 'Đỗ một phần robot trong ô băng dính của đội mình, mỗi robot 5 điểm.' : `${hiveLoad(S.hive[set.al])}. ` + side());
  if (clock >= limit && !NET.cl) { sfx('end'); endVs(); }
}
function endVs() {
  settle();const field=BioRules.field(S.balls,FLOW),red=tally("R",field),blue=tally("B",field);
  over = true; S.run = false; const a = set.al, b = foe(a), pk = al => S.rbs.filter(r => r.al === al && parked(r)).length, A = a==="R"?red.points:blue.points, B = a==="R"?blue.points:red.points, w = A > B ? 'Thắng' : A < B ? 'Thua' : 'Hòa', o = best['w' + mode.id] || [0, 0]; o[1]++; if (A > B) o[0]++; best['w' + mode.id] = o; save('best', best);
  $('e1').textContent = `${w} ${A} – ${B}`; $('e2').textContent = `Đã thắng ${o[0]} trong ${o[1]} trận trên máy này. ${NET.on ? '' : 'Mức ' + LV[set.lv].n.toLowerCase() + '.'}`;
  if(NET.rated){
    $('mn2').disabled=true;
    $('e2').textContent='Đang xác nhận điểm Elo…';
    NET.rated.score=[red.points,blue.points,foulPoints('R'),foulPoints('B')];
    if(NET.cl)NET.rated.send({confirm:NET.rated.score});
  }
  const L = [['Lật HIVE', `${S.hive[a].tips} – ${S.hive[b].tips}`], ['Bóng còn trong CELL', `${cellBalls(a)} – ${cellBalls(b)}`], ['Robot đỗ đúng ô', `${pk(a)} – ${pk(b)}`]]; for (const r of S.rbs) L.push([(r === S.rb && !NET.spec ? 'Bạn' : (r.al === a ? 'Đồng minh, ' : 'Đối thủ, ') + (r.nm || spec(r).n)), `trúng ${r.n.in}/${r.n.sh}`]);
  for(const [key,label] of [['garden','GARDEN'],['flower','FLOWER'],['bottom','Thưởng NECTAR đáy']])
    L.push([label,field[a][key]+' – '+field[b][key]]);
  for(const rule of ['G410','G421'])L.push([rule+' · Số lỗi',S.fouls[a][rule]+' – '+S.fouls[b][rule]]);
  L.push(['Điểm nhận từ lỗi',foulPoints(b)+' – '+foulPoints(a)],['Va chạm mạnh', S.st.hits]); $('e3').replaceChildren(...L.flatMap(([p, q]) => { const x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = p; y.textContent = q; return [x, y]; })); $('end').classList.remove('hide'); $('re2').focus(); list();
}
const MODES = {
  tut: { n: 'Làm quen', d: 'Sáu bước, từ lái tới lật HIVE đầu tiên', init() { reset({ pre: 0, loose: 14, pose: [-1.0, -1.1, 0] }); tut = 0; tb = {}; }, tick() { const t = tutorialSteps()[tut]; goal(`Bước ${tut + 1}/6: ${t[0]}`, t[1]); if (t[2]()) { tut++; sfx('ok'); if (tut >= 6) finish('Xong phần làm quen', { t: clock }); else toast('Đạt. Sang bước ' + (tut + 1), 'good'); } } },
  duel: { n: 'Đấu 2 chọi 2', d: 'Bạn và một đồng minh gặp hai robot đối thủ, 2 phút', vs: 1, init() { reset({}); addBots([[set.mate, 'mate'], [set.op1, 'foe'], [set.op2, 'foe']]); limit = 120; }, tick: vsTick },
  solo: { n: 'Đấu 1 chọi 1', d: 'Chỉ có bạn và đối thủ 1, 2 phút', vs: 1, init() { reset({}); addBots([[set.op1, 'foe']]); limit = 120; }, tick: vsTick },
  boss: { n: 'Đấu 1 chọi 2', d: 'Không có đồng minh, hai robot đối thủ cùng đánh bạn', vs: 1, init() { reset({}); addBots([[set.op1, 'foe'], [set.op2, 'foe']]); limit = 120; }, tick: vsTick },
  net: { n: 'Đấu chung phòng', d: '', vs: 1, hid: 1, init() { NET.build(); limit = 120; }, tick: vsTick },
  free: { n: 'Lái tự do', d: 'Không giới hạn giờ, đủ bóng trên sân', init() { reset({ loose: 8 }); }, tick() { goal('Lái tự do', 'Thử mọi cơ cấu. Bấm P khi muốn dừng.'); } },
  gate: { n: 'Chạy 8 cổng', d: 'Lái mượt quanh HIVE, chạm cọc cộng 2 giây', low: 1, med: [16, 24, 38], init() { reset({ empty: 1, pre: 0, pose: [-1.45, -1.3, 0] }); gi = 0; extra = 0; posts = GATES.flatMap(g => [1, -1].map(s => [(g[0] - s * Math.sin(g[2] * D) * .36) * mir(), (g[1] + s * Math.cos(g[2] * D) * .36) * mir()])); tb = {}; }, post() { extra += 2; toast('Chạm cọc, +2 giây', 'bad'); },
    tick() { const g = GATES[gi], m = mir(), a = g[2] * D, dx = S.rb.x * m - g[0], dy = S.rb.y * m - g[1], f = dx * Math.cos(a) + dy * Math.sin(a), l = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a)); goal(`Cổng ${gi + 1}/8`, 'Đi qua cổng cam theo chiều mũi tên trên sàn.' + (extra ? ` Đang bị cộng ${extra} giây.` : '')); if (tb.f < 0 && f >= 0 && l < .36) { gi++; tb = {}; sfx('ok'); if (gi >= 8) finish('Về đích', { t: clock + extra }); } else tb.f = l < .5 ? f : 9; } },
  stop: { n: 'Dừng đúng chỗ', d: '6 điểm, sai số dưới 8 cm và 8 độ', low: 1, med: [24, 36, 55], init() { reset({ empty: 1, pre: 0, pose: [-1.45, -1.3, 0] }); gi = 0; holdT = 0; }, tick(dt) { const g = STOPS[gi], m = mir(), e = Math.hypot(S.rb.x - g[0] * m, S.rb.y - g[1] * m), a = Math.abs(wrap(S.rb.th - g[2] * D - (m < 0 ? Math.PI : 0))) / D; goal(`Điểm ${gi + 1}/6`, `Lệch ${(e * 100).toFixed(0)} cm và ${a.toFixed(0)}°. Đứng yên nửa giây để được tính.`); holdT = e < .08 && a < 8 && Math.hypot(S.rb.vx, S.rb.vy) < .08 ? holdT + dt : 0; if (holdT > .5) { holdT = 0; gi++; sfx('ok'); if (gi >= 6) finish('Đủ 6 điểm', { t: clock }); } } },
  tip: { n: 'Lật HIVE 2 lần', d: 'Hút, ngắm, bắn liên tục. HIVE lật xong phải đổi bên', low: 1, med: [45, 75, 120], init() { reset({ loose: 6 }); }, tick() { const h = S.hive[set.al]; goal(`Lật HIVE: ${S.st.tips}/2`, `${hiveLoad(h)}. ` + side()); if (S.st.tips >= 2) finish('Lật đủ 2 lần', { t: clock }); } },
  match: { n: 'Đấu thử 2 phút', d: 'Một mình trên sân, tính điểm theo luật', med: [90, 55, 30], init() { reset({}); limit = 120; }, tick() { goal(limit - clock < 20 ? 'Về khu LOADING ZONE' : 'Trận đấu', limit - clock < 20 ? 'Đỗ một phần robot trong ô băng dính của đội mình được 5 điểm.' : 'Lật HIVE 20 điểm. Bóng còn trong CELL lúc hết giờ 2 điểm mỗi quả. ' + side()); if (clock >= limit) { sfx('end'); settle();const result=tally(set.al);Object.assign(S.st,result);finish('Hết giờ',{p:result.points}); } } },
  demo: { n: 'Robot tự chạy', d: 'Bốn robot tự đấu 2 chọi 2 để trình diễn, tự lặp lại', demo: 1, vs: 1, init() { reset({}); addBots([[set.mate, 'mate'], [set.op1, 'foe'], [set.op2, 'foe']]); limit = 120; }, tick() { goal('Robot tự đấu', 'Bấm Dừng rồi chọn Bài khác để tự lái.'); if (clock >= limit) start('demo'); } } };
const ranking=window.createRanking(()=>{bot=false;S.pause=false;start('ranked')});
MODES.ranked={...MODES.match,n:'Ranking đơn',hid:1};
const side = () => { const y = S.hive[set.al].side * 1; return y < 0 ? 'Bắn từ nửa sân phía khán giả.' : 'Bắn từ nửa sân phía xa khán giả.'; };
function start(id) { $('rankResult').hidden=true; last = id; mode = Object.assign({ id }, MODES[id]); posts = []; limit = 0; clock = 0; extra = 0; over = false; mode.init(); S.run = false; waitT = mode.demo || id === 'free' || id === 'tut' ? .01 : 3; NET.ui(); for (const e of ['menu', 'end', 'pau']) $(e).classList.add('hide'); $('hud').classList.remove('hide'); marks(); mode.tick(0); audio(); if (document.activeElement) document.activeElement.blur(); }
function finish(t, res) {
  over = true; S.run = false; if (mode.id === 'ranked') { $('rankResult').hidden=false; ranking.finish(S.st); } else if (mode.id !== 'match') sfx('end'); const m = mode, v = res.t ?? res.p, low = res.t != null, fm = low ? v.toFixed(1) + ' giây' : v + ' điểm', old = best[m.id], rec = old == null || (low ? v < old : v > old); if (rec) { best[m.id] = +v.toFixed(1); save('best', best); }
  const g = m.med ? m.med.findIndex(q => low ? v <= q : v >= q) : -1; $('e1').textContent = t + ': ' + fm; $('e2').textContent = (rec ? 'Kỷ lục mới của máy này. ' : `Kỷ lục là ${old} ${low ? 'giây' : 'điểm'}. `) + (m.med ? g >= 0 ? 'Đạt mốc ' + ['vàng', 'bạc', 'đồng'][g] + '.' : 'Mốc đồng: ' + m.med[2] + (low ? ' giây.' : ' điểm.') : '');
  const s = S.st, L = []; if (!low) { L.push(['Lật HIVE', s.tips + ' × 20']); L.push(['Bóng còn trong CELL', s.cell + ' × 2']); L.push(['Đỗ xe', s.park ? '5' : '0'],['GARDEN',s.garden||0],['FLOWER và thưởng đáy',(s.flower||0)+(s.bottom||0)]); } if (extra) L.push(['Phạt chạm cọc', '+' + extra + ' giây']); if (s.shots) { L.push(['Bắn trúng', `${s.in}/${s.shots} (${Math.round(s.in / s.shots * 100)}%)`]); } if (s.coll) L.push(['Bóng đã hút', s.coll]); L.push(['Va chạm mạnh', s.hits]); L.push(['Quãng đường', s.dist.toFixed(1) + ' m']);
  $('e3').replaceChildren(...L.flatMap(([a, b]) => { const x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = b; return [x, y]; })); $('end').classList.remove('hide'); $('re2').focus(); list();
}
function pause() { if (!mode || over) return; NET.ui(); const p = $('pau').classList.toggle('hide'); S.pause = !p && !NET.on; if (!p) $('go1').focus(); }
let last = 'free'; function home() { over=false; mode = null; posts = []; S.pause = false; for (const e of ['hud', 'end', 'pau']) $(e).classList.add('hide'); $('menu').classList.remove('hide'); reset({ loose: 10 }); marks(); list(); S.rbs = [S.rb]; }

/* ---------- 5. Hình 3D ---------- */
const X = THREE, cv = $('gl'), ren = new X.WebGLRenderer({ canvas: cv, antialias: true }), sc = new X.Scene(), cam = new X.PerspectiveCamera(50, 1, .03, 30), lcam = new X.PerspectiveCamera(42, 54.5 / 42, .05, 12);
const lin = c => new X.Color(c).convertSRGBToLinear();
ren.outputEncoding = X.sRGBEncoding; ren.shadowMap.type = X.PCFSoftShadowMap; ren.autoClear = false; sc.background = lin('#142339'); sc.fog = new X.Fog(lin('#24344d'), 5, 16); cam.up.set(0, 0, 1); lcam.up.set(0, 0, 1);
sc.add(new X.HemisphereLight('#ffffff', '#8f98a3', 1.0)); const sun = new X.DirectionalLight('#fff4e6', 1.15); sun.position.set(-2.2, -3.2, 5.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -2.7, right: 2.7, top: 2.7, bottom: -2.7, near: 1, far: 11 }); sun.shadow.bias = -.0006; sc.add(sun);

const mats = {}, mat = (c, o) => mats[c + (o || '')] || (mats[c + (o || '')] = new X.MeshStandardMaterial({ color: lin(c), roughness: .62, metalness: .08, transparent: !!o, opacity: o || 1, side: X.DoubleSide, depthWrite: !o }));
const geoC = {}; function geo(k) { if (geoC[k]) return geoC[k]; const m = window.MODELS[k], u8 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), p = new Int16Array(u8(m.p).buffer), i = new Uint16Array(u8(m.i).buffer), f = new Float32Array(p.length); for (let q = 0; q < p.length; q++) f[q] = p[q] / 4000; const g = new X.BufferGeometry(); g.setAttribute('position', new X.BufferAttribute(f, 3)); g.setIndex(new X.BufferAttribute(i, 1)); const n = g.toNonIndexed(); n.computeVertexNormals(); return geoC[k] = n; }
function model(name, o) { const g = new X.Group(); for (const k in window.MODELS) if (k.split('|')[0] === name) { const m = new X.Mesh(geo(k), mat(window.MODELS[k].c, o)); m.castShadow = !o; m.receiveShadow = !o; g.add(m); } return g; }
const mesh = (g, c, x = 0, y = 0, z = 0, o) => { const m = new X.Mesh(g, typeof c === 'string' ? mat(c, o) : c); m.position.set(x, y, z); m.castShadow = !o; m.receiveShadow = true; return m; };
const box = (x0, x1, y0, y1, z0, z1, c, o) => mesh(new X.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), c, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, o);
const cylY = (r, w, c, x, y, z, n = 28) => mesh(new X.CylinderGeometry(r, r, w, n), c, x, y, z);
function rod(a, b, r, c) { const A = new X.Vector3(...a), B = new X.Vector3(...b), d = B.clone().sub(A), m = mesh(new X.BoxGeometry(r, d.length(), r), c); m.position.copy(A).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(new X.Vector3(0, 1, 0), d.normalize()); return m; }
// tấm đứng trong mặt phẳng (tiến, cao), có lỗ tam giác giảm nặng
function plate(pts, holes, y, th, c) { const s = new X.Shape(pts.map(p => new X.Vector2(...p))); for (const h of holes) s.holes.push(new X.Path(h.map(p => new X.Vector2(...p)))); const g = new X.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }); g.rotateX(Math.PI / 2); return mesh(g, c, 0, y + th / 2, 0); }
const shrink = (t, k = .72) => { const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3; return t.map(p => [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k]); };
const truss = (x0, x1, a, b, n) => { const h = [], w = (x1 - x0) / n; for (let i = 0; i < n; i++) { const l = x0 + i * w, r = l + w; h.push(shrink([[l, a(l)], [r, a(r)], [l, b(l)]]), shrink([[r, a(r)], [r, b(r)], [l, b(l)]])); } return h; };
let robot, chas, tur, camG, arm, wheels = [], flyM, held = [], hiveG = {}, ballM = [], markG = new X.Group(), tagM = [];
function buildTeamBody(g) {
  const C = "#f5ce46";
  // Twin side fairings and a split rear bumper leave the intake and wheels clear.
  const gold = '#f5ce46', carbon = '#17191d';
  for (const side of [-1, 1]) {
    const y = side * .153;
    g.add(plate([[-.18,.114],[.12,.114],[.065,.174],[-.12,.214],[-.18,.18]],
    [[[-.118,.136],[-.036,.136],[-.079,.172]]], y, .008, carbon));
    g.add(rod([-.12,y,.21],[.065,y,.171],.012,gold),
      rod([.065,y,.171],[.12,y,.115],.012,gold),
      box(-.186,-.175,y-.021,y+.021,.032,.174,C));
    const turret = g.getObjectByName('tur');
    turret.add(plate([[-.094,.34],[.061,.25],[.081,.26],[-.066,.36],[-.094,.36]],
    [], side*.089, .006, gold));
  }
  g.add(box(-.188,-.183,-.132,.132,.04,.195,carbon),
      box(-.19,-.188,-.13,.13,.173,.188,C));
  const badge = g.children.find(child => child.material?.map && child.geometry.type === 'PlaneGeometry');
  if (badge) {
    const rear = badge.clone();
    rear.position.set(-.191,0,.108);
    rear.rotation.set(Math.PI/2,-Math.PI/2,0);
    g.add(rear);
  }
}
function build() {
  // sàn
  const c = document.createElement('canvas'); c.width = c.height = 1024; const q = c.getContext('2d'); q.fillStyle = '#6d737b'; q.fillRect(0, 0, 1024, 1024); const s = 1024 / 6; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { q.fillStyle = (i + j) % 2 ? '#686e76' : '#70767e'; q.fillRect(i * s, j * s, s, s); } q.strokeStyle = '#4b5057'; q.lineWidth = 2.5; for (let i = 1; i < 6; i++) for (const v of [0, 1]) { q.beginPath(); for (let t = 0; t <= 1024; t += 8) { const w = i * s + (Math.floor(t / 14) % 2 ? 4 : -4); v ? q.lineTo(w, t) : q.lineTo(t, w); } q.stroke(); }
  const tx = new X.CanvasTexture(c); tx.encoding = X.sRGBEncoding; tx.anisotropy = 8; const fl = new X.Mesh(new X.PlaneGeometry(3.66, 3.66), new X.MeshStandardMaterial({ map: tx, roughness: .95 })); fl.receiveShadow = true; sc.add(fl);
  window.buildArena(sc,X,lin);
  // tường
  for (const k of [0, 1, 2, 3]) { const g = new X.Group(); g.add(box(-1.83, 1.83, 1.797, 1.803, 0, .29, '#dfe8f2', .32), box(-1.83, 1.83, 1.79, 1.82, 0, .03, '#1c1f24'), box(-1.83, 1.83, 1.79, 1.82, .27, .297, '#1c1f24')); for (let i = -1; i < 3; i++) g.add(box(-.61 + i * .61 - .61 * .0 - .012, -.61 + i * .61 + .012, 1.79, 1.82, 0, .29, '#1c1f24')); g.rotation.z = k * Math.PI / 2; sc.add(g); }
  // băng dính
  const tape = (z, c, w = .05) => { const [a, b, d, e] = z; sc.add(box(a, b, d, d + w, 0, .002, c), box(a, b, e - w, e, 0, .002, c), box(a, a + w, d, e, 0, .002, c), box(b - w, b, d, e, 0, .002, c)); };
  tape(LOADZ.R, '#d3222a', .025); tape(LOADZ.B, '#1d3fd6', .025); tape([-3.19, -1.86, -1.23, 1.23], '#d3222a'); tape([1.86, 3.19, -1.23, 1.23], '#1d3fd6'); sc.add(box(-HALF, -HALF+23*IN, -HALF+IN, -HALF+2*IN, 0, .002, '#d3222a'), box(HALF-23*IN, HALF, HALF-2*IN, HALF-IN, 0, .002, '#1d3fd6'));
  sc.add(model('frame')); const f2 = model('flower'); FLOW.forEach((f, i) => { const g = new X.Group(), m = i === 2 ? f2 : f2.clone(); m.position.set(-FLOW[2].x, -FLOW[2].y, 0); g.add(m); g.position.set(f.x, f.y, 0); g.rotation.z = Math.atan2(f.ny, f.nx) - Math.PI / 2; sc.add(g); });
  // HIVE
  for (const k of ['R', 'B']) { const g = new X.Group(), col = k === 'R' ? '#e0202a' : '#1d3fd6', x0 = k === 'R' ? -HV.x : HV.x, m = model('hive' + k), sk = model('hive' + k + 'S', .34); m.position.x = sk.position.x = -x0; g.add(m, sk);
    const pe = [[-HV.w, HV.b0], [HV.w, HV.b0], [HV.w, HV.bs], [0, HV.bt], [-HV.w, HV.bs]]; for (const sd of [-1, 1]) { for (const a of [HV.a0, (HV.a0 + HV.a1) / 2, HV.a1]) for (let i = 0; i < 5; i++) { const p = pe[i], r = pe[(i + 1) % 5]; g.add(rod([p[0], sd * a, p[1]], [r[0], sd * a, r[1]], a === HV.a1 || a === HV.a0 ? .02 : .012, col)); }
      TW.forEach((w, i) => { const id = (k === 'R' ? (sd > 0 ? 30 : 34) : (sd > 0 ? 42 : 38)) + i, cc = document.createElement('canvas'); cc.width = cc.height = 80; const z = cc.getContext('2d'); z.fillStyle = '#fff'; z.fillRect(0, 0, 80, 80); z.fillStyle = '#000'; z.fillRect(8, 8, 64, 64); z.fillStyle = '#fff'; let h = id * 7919; for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) { h = h * 1103515245 + 12345 & 0x7fffffff; if (h >> 16 & 1) z.fillRect(16 + a * 8, 16 + b * 8, 8, 8); } const t = new X.Mesh(new X.PlaneGeometry(.103, .103), new X.MeshBasicMaterial({ map: new X.CanvasTexture(cc) })); t.rotation.x = Math.PI; t.position.set(sd * w, sd * TA, -1.62 * IN); g.add(t); }); }
    g.position.set(x0, 0, HV.z); sc.add(g); hiveG[k] = g; }
  // robot
  robot = new X.Group(); chas = model('chas'); robot.add(chas); arm = new X.Group(); const am = model('arm'); am.position.set(-.1302, 0, -.1556); arm.add(am); arm.position.set(.1302, 0, .1556); robot.add(arm);
  const gy = '#191919', a = x => .02, b = x => x > .07 ? .215 - (x - .07) * 1.1 : .215; for (const y of [-.112, .112]) robot.add(plate([[-.18, .015], [.15, .015], [.15, .127], [.07, .215], [-.18, .215]], truss(-.165, .13, x => .03, x => b(x) - .015, 3), y, .003, gy));
  for (const y of [-.1725, .1725]) robot.add(plate([[-.18, .015], [.15, .015], [.15, .1], [.12, .115], [-.18, .115]], truss(-.165, .13, x => .028, x => .102, 5), y, .003, gy));
  robot.add(box(-.18, .054, -.113, .113, .225, .229, '#4c525b'), box(-.183, -.18, -.11, .11, .016, .226, '#c9ced5'), box(-.16, -.09, -.09, .09, .03, .1, '#20242a'));
  const pr = []; for (let x = 98; x <= 322; x += 8) pr.push([(220 - x) / 1000, [14.7, 15.9, 16.4, 16.9, 17.5, 18, 18.6, 19.1, 19.8, 20.8, 22.2, 24.2, 26.7, 29.7, 33.3, 37.4, 42.3, 48, 54.6, 62.3, 71.5, 82.1, 93.1, 104, 115, 126, 137.8, 152.8, 175.2][(x - 98) / 8] / 1000]); pr.push([-.105, .222]); robot.add(plate([...pr, ...pr.slice().reverse().map(p => [p[0] - .003, p[1] - .004])], [], 0, .18, '#eef1f4'));
  robot.add(box(-.13, .02, -.145, -.116, .06, .175, '#17191d'), box(-.115, .005, -.1475, -.145, .085, .15, '#f5ce46'), box(-.17, -.145, .115, .17, .115, .2, '#f5ce46'), box(-.17, -.145, -.17, -.115, .115, .2, '#f5ce46'));
  const lab = document.createElement('canvas'); lab.width = 512; lab.height = 128; const lz = lab.getContext('2d'); lz.fillStyle = '#f5ce46'; lz.fillRect(0, 0, 512, 128); lz.fillStyle = '#080808'; lz.font = '800 104px "Inter",Arial,sans-serif'; lz.textAlign = 'center'; lz.textBaseline = 'middle'; lz.fillText('23321', 256, 70); const lt = new X.CanvasTexture(lab); lt.encoding = X.sRGBEncoding; for (const g of [1, -1]) { const p = new X.Mesh(new X.PlaneGeometry(.2, .05), new X.MeshBasicMaterial({ map: lt })); p.position.set(-.02, g * .1755, .066); p.rotation.set(Math.PI / 2, g > 0 ? Math.PI : 0, 0); robot.add(p); }
  for (const [x, y, m] of [[.094, .15, 1], [.094, -.15, -1], [-.125, .15, -1], [-.125, -.15, 1]]) { const w = new X.Group(); w.add(cylY(.036, .036, '#30343b', 0, 0, 0)); for (let i = 0; i < 9; i++) { const r = mesh(new X.CylinderGeometry(.0085, .0085, .044, 8), '#15171b'), t = i / 9 * 6.283, h = new X.Group(); r.position.set(.0435, 0, 0); r.rotation.x = m * Math.PI / 4; h.add(r); h.rotation.y = t; w.add(h); } w.position.set(x, y, .052); robot.add(w); wheels.push(w); }
  tur = new X.Group(); tur.position.set(RB.tx, 0, 0); robot.add(tur); const ri = new X.Shape(); ri.absarc(0, 0, .109, 0, 6.2832); const ho = new X.Path(); ho.absarc(0, 0, .0725, 0, 6.2832, true); ri.holes.push(ho); tur.add(mesh(new X.ExtrudeGeometry(ri, { depth: .009, bevelEnabled: false, curveSegments: 48 }), '#e0a800', 0, 0, .229), model('tur'));
  const tp = [[-.105, .255], [.055, .243], [.065, .256], [-.03, .34], [-.06, .34], [-.105, .3]]; for (const y of [-.059, .059]) tur.add(plate(tp, [shrink([[-.09, .262], [-.02, .258], [-.055, .325]], .62), shrink([[-.012, .258], [.045, .254], [-.028, .322]], .62)], y, .004, '#3b4048'));
  for (const y of [-.081, .081]) tur.add(plate([[-.086, .356], [-.07, .356], [.078, .262], [.078, .246], [.05, .246], [-.086, .335]], [shrink([[-.06, .337], [-.01, .305], [-.02, .295]], .7), shrink([[0, .298], [.05, .266], [.03, .262]], .7)], y, .005, '#f5ce46'));
  tur.add(plate([[.035, .244], [.045, .253], [.056, .264], [.064, .274], [.071, .272], [.056, .256], [.039, .244]], [], 0, .15, '#2a2d33')); flyM = cylY(.036, .032, '#1d1f24', -.027, 0, .325); flyM.add(cylY(.028, .034, '#3c4149', 0, 0, 0, 6)); tur.add(flyM); const mo = cylY(.019, .079, '#b9b6dd', -.085, -.008, .298); tur.add(mo);
  camG = new X.Group(); camG.add(model('cam')); camG.position.set(-.0304, 0, .4167); tur.add(camG);
  tur.name = 'tur'; camG.name = 'cam'; arm.name = 'arm'; flyM.name = 'fly'; wheels.forEach((w, i) => w.name = 'w' + i); cam.layers.enable(1);
  buildTeamBody(robot);
  sc.add(robot, markG, botG); const bg = pol(); for (let i = 0; i < 4; i++) { const m = new X.Mesh(bg, mat('#e9c21c')); m.visible = false; m.name = 'h' + i; robot.add(m); held.push(m); }
}
let _pg; function pol() { return _pg || (_pg = new X.SphereGeometry(POL.r, 20, 14)); } const ng = new X.SphereGeometry(NEC.r, 20, 14), hole = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const q = c.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, 256, 128); q.fillStyle = '#777'; for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { q.beginPath(); q.ellipse(i * 32 + (j % 2) * 16 + 8, 20 + j * 29, 7, 8, 0, 0, 7); q.fill(); } const t = new X.CanvasTexture(c); t.encoding = X.sRGBEncoding; return t; })(), bm = ['#f0c91f', '#e3262f', '#2148e0'].map(c => new X.MeshStandardMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), map: hole, roughness: .55 }));
function marks() {
  while (markG.children.length) markG.remove(markG.children[0]); tagM = []; if (!mode) return; const m = mir();
  if (mode.id === 'gate') GATES.forEach((g, i) => { const G = new X.Group(); for (const s of [1, -1]) { const p = cylY(.018, .3, '#ff6a13', 0, s * .36, .15); p.rotation.x = Math.PI / 2; p.material = new X.MeshStandardMaterial({ color: lin('#ff6a13') }); G.add(p); } const sh = new X.Shape([[.12, 0], [-.02, .1], [-.02, .035], [-.14, .035], [-.14, -.035], [-.02, -.035], [-.02, -.1]].map(p => new X.Vector2(...p))), a = new X.Mesh(new X.ShapeGeometry(sh), new X.MeshBasicMaterial({ color: lin('#ff6a13') })); a.position.z = .004; G.add(a); G.position.set(g[0] * m, g[1] * m, 0); G.rotation.z = g[2] * D + (m < 0 ? Math.PI : 0); markG.add(G); tagM.push(G); });
  if (mode.id === 'stop') STOPS.forEach(g => { const G = new X.Group(), M = new X.MeshBasicMaterial({ color: lin('#ff6a13') }); for (const b of [[-.19, .24, .175, .19], [-.19, .24, -.19, -.175], [-.19, -.175, -.19, .19], [.225, .24, -.19, .19], [.225, .33, -.02, .02]]) { const k = box(b[0], b[1], b[2], b[3], .002, .005, '#fff'); k.material = M; k.castShadow = false; G.add(k); } G.position.set(g[0] * m, g[1] * m, 0); G.rotation.z = g[2] * D + (m < 0 ? Math.PI : 0); markG.add(G); tagM.push(G); });
}
// Hình các robot khác: tự vẽ theo từng kiểu, cùng cỡ khung 18 inch
const botG = new X.Group(), visC = {};
function label(t, c) { const k = document.createElement('canvas'); k.width = 512; k.height = 96; const q = k.getContext('2d'); q.font = '800 50px "Inter",Arial,sans-serif'; const w = Math.min(500, q.measureText(t).width + 44), x = (512 - w) / 2; q.fillStyle = c; q.beginPath(); q.moveTo(x + 20, 8); q.arcTo(x + w, 8, x + w, 88, 20); q.arcTo(x + w, 88, x, 88, 20); q.arcTo(x, 88, x, 8, 20); q.arcTo(x, 8, x + w, 8, 20); q.fill(); q.fillStyle = '#fff'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(t, 256, 51, 470); const m = new X.CanvasTexture(k); m.encoding = X.sRGBEncoding; const s = new X.Sprite(new X.SpriteMaterial({ map: m, depthTest: false, fog: false, sizeAttenuation: false })); s.scale.set(.24, .045, 1); s.position.z = .62; s.layers.set(1); s.renderOrder = 9; return s; }
const alC = a => a === 'R' ? '#c8202a' : '#1d3fd6';
function visual(r) {
  const key = r.k + r.al + r.ix + (r.nm || ''); if (visC[key]) return visC[key];
  let g; const C = alC(r.al);
  if (r.k === 'own') { g = robot.clone(true); g.add(box(-.178, -.05, -.176, .176, .2, .212, C)); }
  else {
    g = new X.Group(); const dk = '#2b3037', al = '#c9ced5', ac = { mov: '#19a05a', fast: '#7b46e0', low: '#0e97a8', dual: '#d13b86', def: '#59616c' }[r.k], add = (...m) => g.add(...m), T = new X.Group(); T.name = 'tur'; T.position.set(RB.tx, 0, 0);
    wheels.forEach(w => add(w.clone(true)));
    const hi = { mov: .12, fast: .085, low: .1, dual: .115, def: .15 }[r.k];
    for (const y of [-.1725, .1725]) add(plate([[-.18, .015], [.15, .015], [.15, hi - .02], [.12, hi], [-.18, hi]], r.k === 'def' ? [] : truss(-.165, .13, x => .028, x => hi - .014, r.k === 'fast' ? 7 : 5), y, .0045, C));
    for (const y of [-.112, .112]) add(plate([[-.18, .015], [.15, .015], [.15, .1], [.08, .2], [-.18, .2]], truss(-.165, .13, x => .03, x => x > .07 ? .185 - (x - .07) * 1.2 : .185, 4), y, .003, dk));
    if (r.k !== 'dual') add(box(-.183, -.179, -.172, .172, .02, .062, C), box(-.182, -.179, -.112, .112, .185, .2, al)); add(box(-.17, -.1, -.1, .1, .03, .09, '#20242a'));
    const roll = (x, z, R, c, n = 7) => { add(cylY(.006, .33, al, x, 0, z, 8)); for (let i = 0; i < n; i++) add(cylY(R, .02, c, x, -.138 + i * .276 / (n - 1), z, 16)); }, armP = (x0, x1, z0, z1) => { for (const y of [-.16, .16]) add(plate([[x0, z0 - .014], [x1, z1 - .012], [x1 + .012, z1], [x1, z1 + .012], [x0, z0 + .014]], [], y, .005, ac)); };
    if (r.k === 'mov') { armP(.08, .2, .14, .07); roll(.196, .072, .03, ac, 8); roll(.128, .1, .022, '#30343b', 8); add(box(.02, .024, -.1, .1, .05, .2, ac)); }
    if (r.k === 'fast') { armP(.1, .2, .1, .07); roll(.2, .068, .026, '#30343b', 6); roll(.145, .09, .018, ac, 9); for (const s of [-1, 1]) for (const x of [-.125, .094]) add(cylY(.018, .07, '#b9bcc4', x, s * .09, .052, 20)); for (const y of [-.06, 0, .06]) add(box(-.075, -.069, y - .005, y + .005, .05, .235, ac)); }
    if (r.k === 'low') { armP(.02, .205, .175, .075); roll(.2, .07, .032, ac, 5); add(cylY(.01, .3, al, .02, 0, .175, 12)); }
    if (r.k === 'dual') { for (const s of [1, -1]) { const q = new X.Group(), n = g.children.length; armP(.09, .2, .125, .07); roll(.196, .07, .028, ac, 6); q.add(...g.children.slice(n)); if (s < 0) { q.rotation.z = Math.PI; q.position.x = .026; } g.add(q); } }
    if (r.k === 'def') { add(plate([[.13, .02], [.226, .02], [.226, .035], [.15, .16], [.13, .16]], [], 0, .33, C)); for (let i = 0; i < 6; i++) { const m = box(-.012, .012, -.03, .03, -.001, .003, i % 2 ? '#f2c230' : '#17191d'); m.scale.set(1.9, 1, 1); m.position.set(-.16 + i * .045, 0, .213); g.add(m); } roll(.215, .05, .018, '#30343b', 9); add(box(-.18, .1, -.17, .17, .2, .206, dk)); }
    // cụm bắn
    const top = { mov: .355, fast: .345, low: .3, dual: .375, def: .33 }[r.k], bz = .215, ex = top - .055;
    if (r.k !== 'dual') { const ri = new X.Shape(); ri.absarc(0, 0, .105, 0, 6.2832); const ho = new X.Path(); ho.absarc(0, 0, .072, 0, 6.2832, true); ri.holes.push(ho); T.add(mesh(new X.ExtrudeGeometry(ri, { depth: .01, bevelEnabled: false, curveSegments: 40 }), ac, 0, 0, bz)); }
    for (const y of [-.056, .056]) T.add(plate([[-.085, bz], [.06, bz], [.066, bz + .04], [.03, top], [-.06, top], [-.085, top - .04]], [shrink([[-.07, bz + .012], [.045, bz + .012], [-.04, top - .02]], .6)], y, .005, r.k === 'low' ? ac : dk));
    const hood = []; for (let i = 0; i <= 10; i++) { const t = (200 - i * 15) * D; hood.push([-.005 + Math.cos(t) * .073, ex - .012 + Math.sin(t) * .073]); } T.add(plate([...hood, ...hood.slice().reverse().map(p => [-.005 + (p[0] + .005) * .94, ex - .012 + (p[1] - ex + .012) * .94])], [], 0, .108, r.k === 'fast' ? '#e9edf2' : al));
    const fw = new X.Group(); fw.name = 'fly'; fw.position.set(-.005, 0, ex - .012); fw.add(cylY(.034, .05, '#1d1f24', 0, 0, 0), cylY(.026, .096, r.k === 'mov' || r.k === 'low' ? '#a9791f' : '#8b929c', 0, 0, 0, 6)); T.add(fw, cylY(.018, .07, '#b9bcc4', -.06, -.095, bz + .045, 20));
    if (r.k === 'dual') T.add(cylY(.024, .08, ac, .052, 0, ex + .012, 18), box(-.09, -.084, -.06, .06, .03, top, al));
    T.add(box(-.075, -.05, -.046, .046, top + .004, top + .042, '#15171b'), cylY(.008, .012, '#7fd1ff', -.048, 0, top + .023, 12)); add(T);
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const q = cv.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, 256, 64); q.fillStyle = C; q.font = '800 44px Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText({ mov: 'CHẠY-BẮN', fast: 'NHANH', low: 'THẤP', dual: 'HAI ĐẦU', def: 'THỦ' }[r.k], 128, 34, 240); const tx = new X.CanvasTexture(cv); tx.encoding = X.sRGBEncoding; for (const s of [1, -1]) { const p = new X.Mesh(new X.PlaneGeometry(.13, .0325), new X.MeshBasicMaterial({ map: tx })); p.position.set(-.02, s * .1762, .062); p.rotation.set(Math.PI / 2, s > 0 ? Math.PI : 0, 0); g.add(p); }
    for (let i = 0; i < 4; i++) { const m = new X.Mesh(pol(), mat('#e9c21c')); m.name = 'h' + i; g.add(m); }
  }
  const f = n => g.getObjectByName(n); g.add(label(r.nm || r.sp.n, C));
  return visC[key] = { g, al: r.al, tur: f('tur'), cam: f('cam'), arm: f('arm'), fly: f('fly'), w: [0, 1, 2, 3].map(i => f('w' + i)), h: [0, 1, 2, 3].map(i => f('h' + i)) };
}
function putHeld(L, r) { L.forEach((m, i) => { const q = r.held[i]; m.visible = q != null; if (m.visible) { const t = cl(q / RB.path, 0, 1) * 12.99, k = Math.floor(t), f = t - k, a = BP[k], b = BP[k + 1]; m.position.set(a[0] + (b[0] - a[0]) * f, 0, a[1] + (b[1] - a[1]) * f); } }); }
let myL = {}; function drawBots(dt) {
  const L = S.rbs.slice(1).map(r => [r, visual(r)]); if (botG.children.length !== L.length || L.some(([, v], i) => botG.children[i] !== v.g)) { while (botG.children.length) botG.remove(botG.children[0]); L.forEach(([, v]) => botG.add(v.g)); }
  for (const [r, v] of L) { v.g.position.set(r.x, r.y, 0); v.g.rotation.z = r.th; v.tur.rotation.z = r.tu; v.fly.rotation.y -= Math.min(r.fly * 5, 25) * dt; v.w.forEach((w, i) => w.rotation.y = r.wh[i]); if (v.cam) v.cam.rotation.y = -r.tilt; if (v.arm) v.arm.rotation.y = r.arm * -.72; putHeld(v.h, r); }
  for (const a of ['R', 'B']) { if (L.length && !myL[a]) { myL[a] = label('Bạn', alC(a)); robot.add(myL[a]); } if (myL[a]) myL[a].visible = L.length > 0 && S.rb.al === a && !(mode && mode.demo) && !NET.spec; }
}
const cp = new X.Vector3(), ct = new X.Vector3(), tp = new X.Vector3(), tt = new X.Vector3(); let snap = true, orb = 0;
function draw(dt) {
  const r = S.rb, W = innerWidth, H = innerHeight;
  robot.position.set(r.x, r.y, 0); robot.rotation.z = r.th; tur.rotation.z = r.tu; camG.rotation.y = -r.tilt; arm.rotation.y = r.arm * -.72; flyM.rotation.y -= Math.min(r.fly * 5, 25) * dt; wheels.forEach((w, i) => w.rotation.y = r.wh[i]);
  putHeld(held, r); drawBots(dt);
  for (const k of ['R', 'B']) hiveG[k].rotation.x = S.hive[k].phi;
  S.balls.forEach((b, i) => { let m = ballM[i]; if (!m) { m = new X.Mesh(pol(), bm[0]); m.castShadow = true; sc.add(m); ballM.push(m); } m.visible = true; m.geometry = b.k ? ng : pol(); m.material = bm[b.k]; m.position.set(b.x, b.y, b.z); m.rotateOnWorldAxis(cp.set(-b.vy, b.vx, 0).lengthSq() > 1e-6 ? cp.normalize() : cp.set(0, 0, 1), Math.hypot(b.vx, b.vy) / b.r * dt); }); for (let i = S.balls.length; i < ballM.length; i++) ballM[i].visible = false;
  tagM.forEach((g, i) => { const c = i < gi ? '#9aa3ad' : i === gi ? '#ff6a13' : '#ffffff'; g.children.forEach(o => o.material.color.set(c).convertSRGBToLinear()); });
  // camera
  const m = mir(), menu = !mode; let fov = 50; robot.visible = true;
  if (menu) { orb += dt * .12; tp.set(r.x + Math.cos(orb) * 1.9, r.y + Math.sin(orb) * 1.9, 1.15); tt.set(r.x * .6, r.y * .6, .45); }
  else if (set.cam === 0) { tp.set(-2.75 * m, -.35 * m, 1.62); tt.set(r.x * .55 - .15 * m, r.y * .55, .35); fov = W < H ? 80 : 58; }
  else if (set.cam === 1) { const c = Math.cos(r.th), s = Math.sin(r.th); tp.set(r.x - c * 1.05, r.y - s * 1.05, .95); tt.set(r.x + c * .6, r.y + s * .6, .3); fov = 60; }
  else if (set.cam === 2) { tp.set(-.001 * m, 0, W < H ? 6.6 : 5.0); tt.set(0, 0, 0); }
  const k = snap ? 1 : 1 - Math.exp(-dt * (set.cam === 1 ? 7 : 5)); cp.copy(cam.userData.p || tp).lerp(tp, k); ct.copy(cam.userData.t || tt).lerp(tt, k); cam.userData.p = (cam.userData.p || new X.Vector3()).copy(cp); cam.userData.t = (cam.userData.t || new X.Vector3()).copy(ct); snap = false;
  cam.up.set(0, 0, 1); if (!menu && set.cam === 2) cam.up.set(m, 0, 0); cam.position.copy(cp); cam.lookAt(ct);
  robot.updateMatrixWorld(true); lcam.position.set(.0326, 0, -.0115); camG.localToWorld(lcam.position); tt.set(1.03, 0, -.0115); camG.localToWorld(tt); lcam.lookAt(tt);
  const inL = !menu && set.cam === 3, off = menu && W > 760 ? $('menu').offsetWidth : 0; ren.setScissorTest(false); ren.setViewport(0, 0, W, H); ren.clear();
  if (inL) { lcam.fov = 42; lcam.aspect = W / H; lcam.updateProjectionMatrix(); camG.visible = false; ren.render(sc, lcam); camG.visible = true; }
  else { cam.fov = fov; cam.aspect = (W - off) / H; cam.updateProjectionMatrix(); ren.setViewport(off, 0, W - off, H); ren.render(sc, cam); }
  if (!menu && !inL && !tch && W > 760) { const w = Math.min(300, W * .22), h = w * 42 / 54.5; ren.setViewport(W - w - 15, 15, w, h); ren.setScissor(W - w - 15, 15, w, h); ren.setScissorTest(true); ren.clearDepth(); lcam.fov = 42; lcam.aspect = 54.5 / 42; lcam.updateProjectionMatrix(); camG.visible = false; const sh = ren.shadowMap.autoUpdate; ren.shadowMap.autoUpdate = false; ren.render(sc, lcam); ren.shadowMap.autoUpdate = sh; camG.visible = true; $('pip').style.cssText = `width:${w + 6}px;height:${h + 6}px;display:block`; } else $('pip').style.display = 'none';
}
function size() { ren.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75)); ren.setSize(innerWidth, innerHeight, false); snap = true; } addEventListener('resize', size);

/* ---------- 6. Giao diện, âm thanh, vòng lặp ---------- */
let ac = null; function audio() { if (!ac && set.snd) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } }
function tone(f, d, v = .12, ty = 'sine', f2) { if (!ac || !set.snd || !mode) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = ty; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); }
function sfx(k, v = 1) { ({ hit: () => tone(90, .16, .12 * Math.min(1.5, v), 'square', 50), shot: () => tone(420, .14, .1, 'sawtooth', 120), pick: () => tone(300, .07, .06, 'triangle', 480), in: () => tone(880, .12, .08), tip: () => { tone(523, .18, .1); setTimeout(() => tone(784, .3, .1), 130); }, ok: () => tone(700, .12, .1, 'sine', 1000), end: () => tone(240, .9, .14, 'sawtooth'), tick: () => tone(600, .1, .1, 'square') })[k](); }
let toT; function toast(m, c = '') { if (!mode || mode.demo) return; const e = $('toast'); e.textContent = m; e.className = 'on ' + c; clearTimeout(toT); toT = setTimeout(() => e.className = c, 1900); }
const dial = $('dial').getContext('2d');
function hud() {
  const r = S.rb, low = limit ? Math.max(0, limit - clock) : clock + extra; $('tl').textContent = limit ? 'Còn lại' : 'Thời gian'; $('tm').textContent = Math.floor(low / 60) + ':' + String(Math.floor(low % 60)).padStart(2, '0') + (limit ? '' : '.' + Math.floor(low * 10 % 10)); const vs = mode.vs, fa = foe(set.al); $('sl').textContent = vs ? 'Bạn – Đối thủ' : 'Điểm'; $('sc').textContent = (vs||['match','ranked'].includes(mode.id)?total(set.al):S.st.tips*20+cellNow*2) + (vs ? ` – ${total(fa)}` : ''); $('tp').textContent = S.st.tips + (vs ? ` – ${S.hive[fa].tips}` : '');
  $('fs').textContent = r.fly.toFixed(1) + ' m/s'; $('fb').style.width = r.fly / 9 * 100 + '%'; $('fb').style.background = r.ready ? 'var(--gr)' : 'var(--or)'; const tg = r.aim && r.need ? r.need.v : r.man || 6; $('ft').style.left = tg / 9 * 100 + '%'; $('hs').textContent = Math.round(r.hood / D) + '°'; [...$('balls').children].forEach((e, i) => e.className = i < r.held.length ? 'on' : '');
  const l = $('lim'); l.className = r.aim && r.tags && !r.need ? 'no' : r.lock ? 'ok' : ''; l.textContent = r.aim && r.tags && !r.need ? 'Quá gần HIVE, lùi ra' : !r.aim ? (r.lock?'Ngắm tay · Đúng hướng':'Ngắm tay · Chờ đúng hướng') : r.lock ? `Đã khoá ${r.tags} tag, ${r.dist.toFixed(1)} m` : r.tags ? `Thấy ${r.tags} tag, đang xoay` : 'Chưa thấy tag của đội';
  const q = dial, R = 92; q.clearRect(0, 0, 192, 192); q.save(); q.translate(96, 96); q.rotate(-Math.PI / 2); const arc = (a, b, c) => { q.beginPath(); q.arc(0, 0, R - 9, -b * D, -a * D); q.lineWidth = 16; q.strokeStyle = c; q.stroke(); }; arc(-180, 180, '#5cb985'); arc(179, 181, '#ff6a13'); q.rotate(-r.tu); q.fillStyle = '#14181f'; q.beginPath(); q.moveTo(R - 4, 0); q.lineTo(-22, 20); q.lineTo(-12, 0); q.lineTo(-22, -20); q.fill(); q.restore();
}
let cellNow = 0; const list = () => { $('ms').replaceChildren(...Object.entries(MODES).filter(([, m]) => !m.hid).map(([k, m]) => { const b = document.createElement('button'), t = document.createElement('b'), d = document.createElement('span'), i = document.createElement('i'); t.textContent = m.n; d.textContent = m.d; i.textContent = best['w' + k] ? `Thắng ${best['w' + k][0]}/${best['w' + k][1]}` : best[k] != null && m.med ? best[k] + (m.low ? ' giây' : ' điểm') : ''; b.dataset.mode = k; b.append(t, d, i); b.onclick = () => start(k); return b; })); };
function sync() { for (const k of ['fc', 'snd', 'shd']) $(k).checked = set[k]; $('al').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.a === set.al)); if (ren.shadowMap.enabled !== set.shd) { ren.shadowMap.enabled = set.shd; Object.values(mats).forEach(m => m.needsUpdate = true); sc.traverse(o => o.material && (o.material.needsUpdate = true)); } }
for (const k of ['fc', 'snd', 'shd']) $(k).onchange = e => { set[k] = e.target.checked; save('cfg', set); sync(); };
for (const k of ['mate', 'op1', 'op2']) if (!SPEC[set[k]]) set[k] = 'own'; if (!LV[set.lv]) set.lv = 'm';
const lvS = () => { $('rsum').textContent = `Đồng minh: ${SPEC[set.mate].n}. Đối thủ: ${SPEC[set.op1].n}, ${SPEC[set.op2].n}. Mức ${LV[set.lv].n.toLowerCase()}.`; $('lv').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.a === set.lv)); };
for (const k of ['mate', 'op1', 'op2']) { const e = $(k); e.replaceChildren(...Object.entries(SPEC).map(([v, q]) => { const o = document.createElement('option'); o.value = v; o.textContent = q.n; return o; })); const show = () => { e.value = set[k]; $(k + 'd').textContent = SPEC[set[k]].d; lvS(); }; show(); e.onchange = () => { set[k] = e.value; save('cfg', set); show(); }; }
lvS(); $('lv').onclick = e => { const a = e.target.dataset.a; if (a) { set.lv = a; save('cfg', set); lvS(); } };
$('al').onclick = e => { const a = e.target.dataset.a; if (a) { set.al = a; save('cfg', set); sync(); reset({ loose: 10 }); } };
$('bcam').onclick = () => { press('cam'); $('bcam').blur(); }; $('bpause').onclick = pause; $('go1').onclick = pause; $('re1').onclick = $('re2').onclick = () => { S.pause = false; NET.on ? NET.start() : last==='ranked' ? (S.pause=true,ranking.open()) : start(last); }; $('mn1').onclick = $('mn2').onclick = () => NET.on ? NET.back() : home();
// cảm ứng
let tch = false; addEventListener('touchstart', () => { if (!tch) { tch = true; document.body.classList.add('tch'); $('touch').classList.remove('hide'); } }, { passive: true });
for (const [id, f] of [['s1', (x, y) => { T.l = -x; T.f = -y; }], ['s2', x => { T.w = -x * .8; }]]) { const e = $(id), k = e.firstElementChild; let p = null; const mv = v => { const b = e.getBoundingClientRect(); let x = (v.clientX - b.left - 66) / 50, y = (v.clientY - b.top - 66) / 50; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } k.style.transform = `translate(${x * 40}px,${y * 40}px)`; f(x, y); }; e.onpointerdown = v => { p = v.pointerId; e.setPointerCapture(p); mv(v); }; e.onpointermove = v => { if (v.pointerId === p) mv(v); }; e.onpointerup = e.onpointercancel = () => { p = null; k.style.transform = ''; f(0, 0); }; }
$('tbn').querySelectorAll('button').forEach(b => { const a = b.dataset.b; if (a === 'fly' || a === 'aim') b.onclick = () => press(a); else { b.onpointerdown = () => { T[a] = 1; if (a === 'fire') T.tap = 1; b.classList.add('on'); }; b.onpointerup = b.onpointerleave = b.onpointercancel = () => { T[a] = 0; b.classList.remove('on'); }; } });

/* ---------- 7. Bảng thông số của đội: lưu chung, ai mở trang cũng thấy ngay ---------- */
const TAB = (() => {
  // cột: [khoá, tên, đơn vị, nhỏ nhất, lớn nhất, bước]; độ tản ghi bằng độ, trong máy là bội số của 0,8 độ
  const F = { rpm: ['rpm', 'Tốc độ trục bánh xe', 'vòng/phút', 100, 700, 1], acc: ['acc', 'Độ bốc khi tăng tốc', 'm/s²', 1, 15, .5], t4: ['t4', 'Bắn 4 quả', 'giây', .4, 8, .1], sg: ['sg', 'Độ tản khi bắn', 'độ', .1, 6, .1], spin: ['spin', 'Bánh bắn lên đủ tốc', 'giây', .2, 5, .1], drop: ['drop', 'Tụt tốc sau mỗi quả', '%', 0, 25, .5], tur: ['tur', 'Tốc độ xoay mâm', 'độ/giây', 30, 600, 5], tap: ['tap', 'Bấm một cái bắn', 'quả', 1, 4, 1],
    k: ['k', 'Lái nhanh', '%', 10, 100, 1], sp: ['sp', 'Nhân tốc độ', 'lần', .5, 2, .05], lt: ['t4', 'Nhân thời gian bắn', 'lần', .3, 4, .1], ls: ['sg', 'Nhân độ tản', 'lần', .1, 6, .05], wait: ['wait', 'Ngắm thêm', 'giây', 0, 5, .05], rest: ['rest', 'Nghỉ sau lượt bắn', 'giây', 0, 20, .5] };
  const NOTE = { rpm: 'Bánh mecanum 104 mm. 312 vòng/phút cho khoảng 1,7 m/s.', acc: 'Robot thật lướt nhiều thì giảm số này xuống.', t4: 'Từ lúc bấm bắn tới khi quả thứ tư rời robot, bánh đã quay sẵn.', sg: 'Số nhỏ thì bắn chụm hơn.', spin: 'Từ đứng yên lên khoảng 95% tốc độ.', drop: 'Bánh đà nặng thì số này nhỏ.', tur: 'Dùng cho mọi robot có mâm xoay.', tap: 'Giữ nút thì luôn bắn liên tục.' };
  const OWN = ['t4', 'rpm', 'acc', 'sg', 'spin', 'drop', 'tur', 'tap'], BOT = ['rpm', 'acc', 't4', 'sg'], LEV = ['k', 'sp', 'lt', 'ls', 'wait', 'rest'];
  const obj = id => id.startsWith('lv-') ? LV[id.slice(3)] : SPEC[id], sc = (id, c) => c === 'sg' && !id.startsWith('lv-') ? .8 : c === 'k' ? 100 : 1, val = (id, c) => +(obj(id)[F[c][0]] * sc(id, c)).toFixed(3);
  const ids = [...Object.keys(SPEC), ...Object.keys(LV).map(k => 'lv-' + k)], colsOf = id => id === 'own' ? OWN : id.startsWith('lv-') ? LEV : BOT, DEF = {}; for (const id of ids) { DEF[id] = {}; for (const c of colsOf(id)) DEF[id][c] = val(id, c); }
  const inp = {}; let db = null, can = false, docs = {}, live = false, first = true; const chain = {};
  const st = (t, c = '') => { $('tbst').textContent = t; $('tbst').className = c; };
  const fmt = v => String(v).replace('.', ',');
  function put(id, c, v) { const f = F[c]; obj(id)[f[0]] = cl(v, f[3], f[4]) / sc(id, c); }
  function paint(id, c) { const e = inp[id + '.' + c]; if (!e) return; const v = val(id, c); if (document.activeElement !== e) e.value = v; e.classList.toggle('chg', Math.abs(v - DEF[id][c]) > 1e-6); }
  function apply() { let ch = false; for (const id of ids) for (const c of colsOf(id)) { const d = docs[id], oldDefault = id==='own' && d && ({tur:195,t4:1.5,spin:1.2})[c]===d[c];
    const v = !oldDefault && d && Number.isFinite(d[c]) ? d[c] : DEF[id][c]; if (Math.abs(v - val(id, c)) > 1e-6) { put(id, c, v); ch = true; } paint(id, c); } line(); return ch; }
  function line() { $('tbsum').textContent = `23321 bắn 4 quả trong ${fmt(val('own', 't4'))} giây, trục bánh ${fmt(val('own', 'rpm'))} vòng/phút.`; }
  function saveRow(id, c, v) {
    put(id, c, v); paint(id, c); line(); if (!db || !can) return; st('Đang lưu…');
    const all = {}; for (const k of colsOf(id)) all[k] = val(id, k); docs[id] = all;
    chain[id] = (chain[id] || Promise.resolve()).then(() => db.doc('params/' + id).set(all)).then(() => st('Đã lưu. Ai đang mở trang cũng thấy số mới.', 'ok'), e => { st(e && e.code === 'invalid_argument' ? 'Tài khoản này chỉ được xem bảng, không lưu được.' : 'Chưa lưu được, thử sửa lại lần nữa.', 'no'); if (e && e.code === 'invalid_argument') { can = false; lock(); } });
  }
  function lock() { for (const k in inp) inp[k].disabled = !can; $('tbre').classList.toggle('hide', !can); }
  function cell(id, c, lab) { const e = document.createElement('input'), f = F[c]; e.type = 'number'; e.id = 'p-' + id + '-' + c; e.min = f[3]; e.max = f[4]; e.step = 'any'; e.inputMode = 'decimal'; e.setAttribute('aria-label', `${lab}: ${f[1]} (${f[2]})`); e.disabled = true;
    e.onchange = () => { const v = parseFloat(e.value); if (!Number.isFinite(v)) { e.value = val(id, c); return; } const w = cl(v, f[3], f[4]); e.value = w; if (w !== v) st(`${f[1]} chỉ nhận từ ${fmt(f[3])} tới ${fmt(f[4])} ${f[2]}.`, 'no'); if (Math.abs(w - val(id, c)) > 1e-6) saveRow(id, c, w); }; e.onblur = () => paint(id, c); e.onkeydown = k => { if (k.key === 'Enter') e.blur(); }; return inp[id + '.' + c] = e; }
  const el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };
  function grid(host, rows, cols) { const t = $(host), h = el('tr'); h.append(el('th', '')); for (const c of cols) { const q = el('th', F[c][1]); q.append(el('small', F[c][2])); h.append(q); } const H = el('thead'); H.append(h); const b = el('tbody'); for (const [id, n] of rows) { const r = el('tr'), q = el('th', n, 'name'); q.scope = 'row'; r.append(q); for (const c of cols) { const d = el('td'); d.append(cell(id, c, n)); r.append(d); } b.append(r); } t.replaceChildren(H, b); }
  async function init() {
    const b = el('tbody'); for (const c of OWN) { const r = el('tr'), n = el('th', F[c][1], 'name'), d = el('td'); n.scope = 'row'; n.append(el('small', NOTE[c])); d.append(cell('own', c, 'Robot 23321'), el('span', F[c][2])); r.append(n, d); b.append(r); } $('tOwn').replaceChildren(b);
    grid('tBot', Object.entries(SPEC).filter(([k]) => k !== 'own').map(([k, q]) => [k, q.n]), BOT); grid('tLev', Object.entries(LV).map(([k, q]) => ['lv-' + k, q.n]), LEV);
    apply(); $('tbopen').onclick = () => { $('tbd').classList.remove('hide'); $('tbx').focus(); }; $('tbx').onclick = () => { $('tbd').classList.add('hide'); $('tbopen').focus(); };
    let ask = 0; $('tbre').onclick = async () => { const B = $('tbre'); if (!ask) { ask = 1; B.textContent = 'Bấm lần nữa để trả hết về số gốc'; setTimeout(() => { ask = 0; B.textContent = 'Trả về số gốc'; }, 4000); return; } ask = 0; B.textContent = 'Trả về số gốc'; try { for (const id of Object.keys(docs)) await db.doc('params/' + id).delete(); st('Đã trả về số gốc.', 'ok'); } catch (e) { st('Chưa trả về được, thử lại.', 'no'); } };
    st('Đang nối tới bảng chung…');
    const C = window.claude; if (!C || !C.use) { st('Đang dùng số gốc.'); return; }
    let user = null; try { [db, user] = await Promise.all([C.use('db'), C.use('user')]); } catch (e) { }
    if (!db) { st('Chưa gắn Google Sheet nên đang dùng số gốc. Xem file cauhinh.js.'); return; }
    try { can = user ? !!(await user.canEdit()) : false; } catch (e) { can = false; }
    const to = setTimeout(() => { if (!live) st('Chưa đọc được Google Sheet, tạm dùng số gốc. Kiểm tra Sheet đã mở quyền xem cho ai có link.', 'no'); }, 10000);
    db.collection('params').onSnapshot(q => { clearTimeout(to); const n = {}; for (const d of q.docs) if (ids.includes(d.id)) n[d.id] = d.data() || {}; docs = n; if (!q.metadata.fromCache && !live) { live = true; lock(); st(can ? 'Sửa ô nào là lưu ô đó, cả đội thấy ngay.' : 'Đang theo Google Sheet của đội. Sửa trong Sheet, khoảng 15 giây sau trang tự đổi theo.'); }
      const ch = apply(); if (ch && !first && mode && !q.metadata.hasPendingWrites) toast('Bảng thông số của đội vừa đổi'); first = false; }, () => { clearTimeout(to); live = false; can = false; lock(); st('Mất kết nối tới bảng chung, đang giữ số gần nhất.', 'no'); });
  }
  return { init, val, get can() { return can; } };
})();

/* ---------- 8. Đấu chung phòng: máy của chủ phòng tính vật lý, các máy khác gửi cần lái và nhận hình ---------- */
const NET = (() => {
  const SEAT = ['R1', 'R2', 'B1', 'B2'], N = { on: false, cl: false, spec: false }; let lob = null, g = null, isHost = false, code = '', me = '', want = '', wt = 0, off = null, t0 = 0, list = null, skip = 0, fill = true, lastRoom = '';
  const nick = () => (set.nick || '').trim().slice(0, 14) || 'Người lái', el = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };
  const str = (v, n = 14) => typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, '').slice(0, n) : '', num = (v, d = 0) => Number.isFinite(v) ? v : d;
  const say = (t, c = '') => { $('rmst').textContent = t; $('rmst').className = c; };
  const pub = p => { if (g) g.presence(p).catch(() => { }); }, peers = () => g ? g.peers().filter(p => p.kind === 'viewer') : [];
  const hostP = () => peers().filter(p => p.presence.h === 1).sort((a, b) => num(a.presence.t) - num(b.presence.t))[0];
  let hs = { seats: {}, ph: 'l', lv: 'm', fill: true };
  N.init = async () => {
    $('nick').value = set.nick || ''; $('nick').onchange = e => { set.nick = e.target.value.trim().slice(0, 14); save('cfg', set); pub({ n: nick() }); if (isHost) announce(); };
    $('rnew').onclick = () => enter(String(1000 + Math.floor(Math.random() * 9000)), true); $('rgo').onclick = () => { const c = $('rcode').value.trim(); if (/^\d{4}$/.test(c)) enter(c, false); else netSt('Mã phòng gồm 4 chữ số.', 'no'); }; $('rcode').onkeydown = e => { if (e.key === 'Enter') $('rgo').click(); };
    $('rmx').onclick = N.leave; $('rmgo').onclick = N.start; $('rmw').onclick = () => ask('W'); $('rmfill').onchange = e => { fill = e.target.checked; decide(); }; $('rmlv').onchange = e => { set.lv = e.target.value; save('cfg', set); lvS(); decide(); };
    $('rmlv').replaceChildren(...Object.entries(LV).map(([k, q]) => { const o = el('option', q.n); o.value = k; return o; }));
    netSt('Đang nối…'); const C = window.claude; try { lob = C && C.use ? await C.use('room') : null; } catch (e) { lob = null; }
    if (!lob) { netSt('Trình duyệt này không hỗ trợ đấu chung. Thử Chrome hoặc Edge.', 'no'); return; }
    for (const i of ['rnew', 'rgo']) $(i).disabled = false; netSt('Tạo phòng rồi gửi link hoặc đọc mã cho đồng đội.');
    const pq = /^\d{4}$/.exec(new URLSearchParams(location.search).get('phong') || ''); if (pq) { $('rcode').value = pq[0]; enter(pq[0], false); }
    $('rmlk').onclick = async () => { const L = location.origin + location.pathname + '?phong=' + code; try { await navigator.clipboard.writeText(L); $('rmlk').textContent = 'Đã chép link mời'; } catch (e) { $('rmlk').textContent = L; } setTimeout(() => $('rmlk').textContent = 'Chép link mời đồng đội', 6000); };
    lob.onPeers(rooms, () => { lob = null; for (const i of ['rnew', 'rgo']) $(i).disabled = true; netSt('Mất kết nối phòng.', 'no'); });
  };
  const netSt = (t, c = '') => { $('netst').textContent = t; $('netst').className = c; };
  function rooms() { if (!lob) return; const L = lob.peers().filter(p => p.presence.g && /^\d{4}$/.test(p.presence.g.c) && !p.sameTab), k = JSON.stringify(L.map(p => p.presence.g)); if (k === lastRoom) return; lastRoom = k;
    $('rlist').replaceChildren(...L.map(p => { const q = p.presence.g, b = el('button'); b.append(el('b', 'Phòng ' + q.c), el('span', `${str(q.n) || 'Người lái'}, ${num(q.k, 1)} người${q.p ? ', đang đấu' : ''}`)); b.onclick = () => enter(q.c, false); return b; })); }
  let annK = 'null'; const announce = () => { if (!lob) return; const v = isHost && g ? { c: code, n: nick(), k: peers().length || 1, p: hs.ph === 'r' ? 1 : 0 } : null, k = JSON.stringify(v); if (k === annK) return; annK = k; lob.presence({ g: v }).catch(() => { }); };
  let busy = false; async function enter(c, h) {
    if (!lob || busy || g) return; busy = true; netSt('Đang vào phòng ' + c + '…');
    try { g = await lob.join('g-' + c, h); } catch (e) { g = null; busy = false; netSt(e && e.code === 'peer-unavailable' ? 'Không có phòng ' + c + '. Kiểm tra lại mã.' : e && e.code === 'unavailable-id' ? 'Mã này vừa có người dùng, bấm Tạo phòng lần nữa.' : 'Chưa nối được tới phòng. Thử lại, hoặc đổi sang mạng khác như 4G.', 'no'); return; }
    busy = false; code = c; isHost = h; want = h ? 'R1' : ''; wt = Date.now(); t0 = performance.now(); list = null; skip = 0; N.on = true; N.cl = !h; hs = { seats: {}, ph: 'l', lv: set.lv, fill: true }; fill = true; bufs = []; lastQ = -1; sent = ''; netSt('');
    pub({ n: nick(), t: wt, h: h ? 1 : 0, w: want, wt, l: null, s: null, i: null, m: 0, st: null }); off = [g.onPeers(changed, () => { netSt('Phòng bị ngắt kết nối.', 'no'); N.leave(); })]; $('rmd').classList.remove('hide'); $('rmc').textContent = c; if (h) decide(); room(); }
  N.leave = () => { if (off) off.forEach(f => f()); off = null; if (g) { const q = g; g = null; q.leave().catch(() => { }); } const was = N.on; N.on = N.cl = N.spec = false; isHost = false; announce(); code = ''; list = null; $('rmd').classList.add('hide'); if (was && mode) home(); if (was) netSt('Tạo phòng rồi gửi link hoặc đọc mã cho đồng đội.'); lastRoom = ''; rooms(); };
  function ask(s) { want = s; wt = Date.now(); pub({ w: want, wt }); if (isHost) decide(); room(); }
  // chủ phòng xếp ghế: ai đang ngồi thì giữ, ghế trống cho người xin trước
  function decide() {
    if (!isHost || !g) return; const P = peers(), S2 = {}; for (const s of SEAT) { const w = q => q.sameTab ? want : q.presence.w, ts = q => q.sameTab ? wt : num(q.presence.wt), c = P.filter(q => w(q) === s); const cur = c.find(q => q.peer === hs.seats[s]); const p = cur || c.sort((a, b) => ts(a) - ts(b))[0]; if (p) S2[s] = p.peer; }
    hs = { ...hs, seats: S2, lv: set.lv, fill }; const k = JSON.stringify(hs); if (k !== sent) { sent = k; pub({ st: hs }); } announce(); room(); }
  let sent = '';
  function changed() {
    if (!g) return; const mine = peers().find(p => p.sameTab); if (mine) me = mine.peer; if (isHost) { decide(); return; }
    const H = hostP(); if (H) { const st = H.presence.st || {}; hs = { seats: st.seats || {}, ph: st.ph, lv: LV[st.lv] ? st.lv : 'm', fill: !!st.fill }; if (!want) { const f = ['B1', 'R2', 'B2'].find(s => !hs.seats[s]); if (st.seats) ask(f || 'W'); }
      const l = H.presence.l; if (l && Array.isArray(l.L) && l.id !== (list && list.id) && l.id !== skip) begin(l); else if (!l && list) { list = null; if (mode) N.back(true); else room(); } if (H.presence.s && list) recv(H.presence.s); t0 = performance.now(); }
    room(); }
  function room() {
    if (!g || $('rmd').classList.contains('hide')) return; const P = peers(), H = hostP(), nm = id => { const p = P.find(q => q.peer === id); return p ? str(p.sameTab ? nick() : p.presence.n) || 'Người lái' : ''; };
    for (const s of SEAT) { const b = $('st' + s), id = hs.seats[s], mine = id && id === me; b.className = id ? (mine ? 'me' : 'tk') : ''; b.querySelector('b').textContent = id ? nm(id) + (mine ? ' (bạn)' : '') : 'Còn trống'; b.querySelector('span').textContent = id ? (P.find(q => q.peer === id) || { presence: {} }).presence.h === 1 ? 'Chủ phòng' : 'Người lái' : hs.fill ? 'Robot máy sẽ lái' : 'Để trống'; b.disabled = !!id && !mine; b.onclick = () => ask(s); }
    const W = P.filter(p => !Object.values(hs.seats).includes(p.peer)).map(p => str(p.sameTab ? nick() : p.presence.n) || 'Người lái'); $('rmwn').textContent = W.length ? 'Đang xem: ' + W.join(', ') : '';
    $('rmh').classList.toggle('hide', !isHost); $('rmlv').value = set.lv; $('rmfill').checked = fill; const seated = Object.values(hs.seats).includes(me); $('rmgo').disabled = !seated; $('rmw').disabled = isHost;
    if (isHost) say(P.length < 2 ? `Đọc mã ${code} cho đồng đội, hoặc bấm Bắt đầu để đấu với robot máy.` : `${P.length} người trong phòng. Đủ người thì bấm Bắt đầu.`); else say(!H ? (performance.now() - t0 > 4000 ? 'Phòng này không có chủ. Kiểm tra lại mã.' : 'Đang tìm chủ phòng…') : skip && H.presence.l && H.presence.l.id === skip ? 'Trận đang diễn ra, robot của bạn do máy lái tạm.' : 'Chờ chủ phòng bấm Bắt đầu.'); $('rmback').classList.toggle('hide', !(skip && H && H.presence.l && H.presence.l.id === skip)); }
  $('rmback').onclick = () => { skip = 0; changed(); };
  setInterval(() => { if (g && !isHost && !mode) room(); }, 1500);
  /* --- vào trận --- */
  N.start = () => { if (!isHost || !g) return; decide(); const L = [], bots = { R: [], B: [] }; const K = al => { const o = al === set.al ? [set.mate] : [set.op1, set.op2]; return o[Math.min(bots[al].length, o.length - 1)]; };
    const mineSeat = SEAT.find(s => hs.seats[s] === me); if (!mineSeat) return; set.al = mineSeat[0]; sync(); for (const s of SEAT) { const id = hs.seats[s], al = s[0]; if (id) L.push([al, 'own', id, str((peers().find(p => p.peer === id) || { presence: {} }).presence.n) || nick()]); else if (fill) { const k = K(al); bots[al].push(k); L.push([al, k, '', '']); } }
    list = { id: Math.floor(Math.random() * 1e9), L }; hs.ph = 'r'; pub({ l: list, s: null, m: list.id }); decide(); $('rmd').classList.add('hide'); q = 0; start('net'); };
  function begin(l) { const L = l.L.slice(0, 4).filter(x => Array.isArray(x) && (x[0] === 'R' || x[0] === 'B') && SPEC[x[1]]).map(x => [x[0], x[1], str(x[2], 64), str(x[3])]); if (!L.length) return; list = { id: l.id, L }; const m = L.find(x => x[2] === me); N.spec = !m; set.al = (m || L[0])[0]; sync(); bufs = []; hist = []; lastQ = -1; BM.clear(); seq = 0; endd = false; pub({ m: l.id, i: null }); $('rmd').classList.add('hide'); start('net'); }
  N.build = () => { reset({}); const c = { R: 0, B: 0 }, P = [[-.45, -1.5, 90], [-1.5, -.15, 0]]; const A = list.L.map(([al, k, id, nm], i) => { const p = P[c[al]++ % 2], m = al === 'R' ? 1 : -1, r = newRobot(p[0] * m, p[1] * m, p[2] * D + (m < 0 ? Math.PI : 0)); r.al = al; r.k = k; r.sp = SPEC[k]; r.lv = set.lv; r.ix = r.si = i; r.peer = id && id !== me ? id : ''; r.hum = !!id; r.nm = nm; for (let j = 0; j < 4; j++) r.held.push(RB.path - .1 - j * .075); return r; });
    const mine = A.find(r => list.L[r.si][2] === me) || A[0]; S.rb = mine; S.rbs = [mine, ...A.filter(r => r !== mine)]; };
  N.back = quiet => {
    if(N.rated){
      if($('mn2').disabled)return;
      if(!over&&!confirm('Rời trận Elo sẽ bị tính thua sau đếm ngược. Rời trận?'))return;
      N.rated.close();N.rated=null;N.leave();N.ui();duels.open();return;
    }
    if (isHost) { list = null; hs.ph = 'l'; pub({ l: null, s: null, m: 0 }); decide(); } else { if (list) skip = list.id; list = null; pub({ m: 0, i: null }); } home(); N.spec = false; $('rmd').classList.remove('hide'); room(); if (quiet) say('Chủ phòng đã kết thúc trận.'); };
  N.ui = () => {
    if(N.rated){
      for(const id of ['re1','re2'])$(id).classList.add('hide');
      $('mn1').textContent='Bỏ cuộc';$('mn2').textContent='Xem Elo';
      $('paut').textContent='Trận Elo vẫn chạy. Rời trận sẽ bị tính thua.';
      $('pauh').textContent='Elo 1v1';return;
    }
    const h = N.on && !isHost; for (const i of ['re1', 're2']) $(i).classList.toggle('hide', h); for (const i of ['mn1', 'mn2']) $(i).textContent = N.on ? 'Về phòng' : i === 'mn1' ? 'Về trang đầu' : 'Bài khác'; $('paut').textContent = N.on ? 'Trận chung vẫn chạy trong lúc bảng này mở.' : 'Bấm ' + bindings.describe(13) + ' hoặc Start để chạy tiếp.'; $('pauh').textContent = N.on ? 'Trận chung' : 'Tạm dừng'; };
  /* --- máy chủ phòng: nhận cần lái --- */
  N.input = (r, dt) => { const p = peers().find(o => o.peer === r.peer), i = p && list && p.presence.m === list.id ? p.presence.i : null; if (!Array.isArray(i)) { if(N.rated)return {f:0,l:0,w:0,tl:0}; r.hum = false; r.lv = 'm'; return drive(r, dt); } r.hum = true;
    const f = k => cl(num(i[k]) / 100, -1, 1), b = num(i[3]) | 0; if (i[7] !== r.sq) { r.sq = i[7]; r.sqT = performance.now(); } r.aim = !!(b & 16); r.armUp = !!(b & 32); r.flyOn = !!(b & 64); r.man = cl(num(i[6], 600) / 100, 3, 9); let tap = 0; if (r.tp == null) r.tp = i[4]; else if (i[4] !== r.tp) { r.tp = i[4]; tap = 1; r.pf = false; }
    return { f: f(0), l: f(1), w: f(2), intake: b & 1, fire: b & 2 || tap, rev: b & 4, slow: b & 8, fc: !!(b & 128), tl: f(5) }; };
  /* --- máy chủ phòng: gửi hình 25 lần mỗi giây --- */
  const C64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', e2 = v => { v = cl(Math.round(v), 0, 4095); return C64[v >> 6] + C64[v & 63]; }, d2 = (s, i) => C64.indexOf(s[i]) * 64 + C64.indexOf(s[i + 1]); let q = 0, sT = 0; const R3 = v => Math.round(v * 1000);
  N.snap = () => ({ warnings:S.pinWarnings,fouls:S.fouls,final:over?{balls:S.balls.map(b=>[b.x,b.y,b.z]),robots:S.rbs.slice().sort((a,b)=>a.si-b.si).map(r=>[r.x,r.y,r.th,r.arm]),phi:[S.hive.R.phi,S.hive.B.phi]}:null,q: ++q, T: Math.round(performance.now()), w: S.run ? 0 : +Math.max(0, waitT).toFixed(2), c: +clock.toFixed(2), e: over ? 1 : 0, h: ['R', 'B'].map(k => { const h = S.hive[k]; return [R3(h.phi), h.side, h.tips, R3(h.tip), R3(h.mass||0),R3(h.kick||0)]; }), r: S.rbs.slice().sort((a, b) => a.si - b.si).map(r => [R3(r.x), R3(r.y), R3(r.th), R3(r.tu), R3(r.tilt), R3(r.hood), R3(r.fly), R3(r.arm), r.held.map(R3), r.n.sh, r.n.in, r.n.c, r.sq || 0, r.sqT ? Math.round(performance.now() - r.sqT) : 0]), b: S.balls.map(b => e2(b.id) + C64[b.k] + e2((b.x + 2.5) * 800) + e2((b.y + 2.5) * 800) + e2((b.z + .1) * 1000)).join('') });
  N.host = dt => { if (!N.on || !isHost || !mode || mode.id !== 'net' || !list) return; if ((sT -= dt) > 0 && !over) return; sT = .04; if (over) { if (N.fin === list.id) return; N.fin = list.id; } pub({ s: N.snap() }); };
  /* --- máy khách --- */
  let bufs = [], lastQ = -1, dT = null, hist = [], seq = 0, taps = 0, pfire = 0, iT = 0, lastI = '', acc2 = 0, endd = false, late = 0; const BM = new Map();
  function recv(s) {
    if (!s || !(s.q > lastQ) || !Array.isArray(s.r) || !Array.isArray(s.h) || typeof s.b !== 'string') return; lastQ = s.q; const now = performance.now(), T = num(s.T), o = now - T; dT = dT == null || o < dT || Math.abs(o - dT) > 1500 ? o : dT + (o - dT) * .02;
    const B = []; for (let i = 0; i + 8 < s.b.length + 0 && B.length < 90; i += 9) B.push([d2(s.b, i), C64.indexOf(s.b[i + 2]) % 3, d2(s.b, i + 3) / 800 - 2.5, d2(s.b, i + 5) / 800 - 2.5, d2(s.b, i + 7) / 1000 - .1]); bufs.push({ T, s, B, M: new Map(B.map(b => [b[0], b])) }); if (bufs.length > 12) bufs.shift(); late = 0;
    // số bóng, số quả bắn, HIVE
    for (const r of S.rbs) { const a = s.r[r.si]; if (!Array.isArray(a)) continue; const n = r.n, me2 = r === S.rb && !N.spec; r.held = (Array.isArray(a[8]) ? a[8] : []).slice(0, 4).map(v => num(v) / 1000); if (me2 && S.run) { if (a[9] > n.sh) sfx('shot', 6); if (a[10] > n.in) sfx('in'); if (a[11] > n.c) sfx('pick'); S.st.shots = num(a[9]); S.st.in = num(a[10]); S.st.coll = num(a[11]); } n.sh = num(a[9]); n.in = num(a[10]); n.c = num(a[11]); r.fly = num(a[6]) / 1000; if (me2) fix(r, a); }
    ['R', 'B'].forEach((k, i) => { const a = s.h[i], h = S.hive[k]; if (!Array.isArray(a)) return; if (num(a[2]) > h.tips) { if (k === set.al) toast('HIVE lật, +20 điểm', 'good'); else toast('Đối thủ lật HIVE, +20 điểm', 'bad'); sfx('tip'); } h.tips = num(a[2]); h.side = a[1] > 0 ? 1 : -1; h.tip = num(a[3]) / 1000; h.mass=num(a[4])/1000;h.kick=num(a[5])/1000; }); S.st.tips = S.hive[set.al].tips; }
  // robot của mình chạy trước tại chỗ cho mượt, rồi kéo dần về vị trí máy chủ phòng tính
  function fix(r, a) { const h = hist.find(x => x.seq === a[12]); if (!h) return; const t = h.t + num(a[13]); let p = null; for (let i = hist.length - 1; i >= 0; i--) if (hist[i].t <= t) { p = hist[i]; break; } if (!p) return; const ex = num(a[0]) / 1000 - p.x, ey = num(a[1]) / 1000 - p.y, et = wrap(num(a[2]) / 1000 - p.th), d = Math.hypot(ex, ey), k = d > .6 ? 1 : .16; r.x += ex * k; r.y += ey * k; r.th = wrap(r.th + et * (Math.abs(et) > 1 ? 1 : .16)); for (const o of hist) { o.x += ex * k; o.y += ey * k; o.th += et * k; } }
  const lp = (a, b, f) => a + (b - a) * f;
  N.client = (dt, u) => {
    const now = performance.now(), L = bufs[bufs.length - 1]; late += dt; if (!L) { goal('Đang chờ chủ phòng', 'Hình trận đấu sẽ hiện ngay khi có tín hiệu.'); return; } if (late > 2 && !over) goal('Mất tín hiệu từ chủ phòng', 'Chủ phòng cần giữ trang này mở và hiện trên màn hình.');
    if (!N.rated && late > 8 && !hostP()) { N.leave(); netSt('Chủ phòng đã thoát nên trận dừng.', 'no'); return; }
    const e = $('cd'), w = Math.ceil(L.s.w); if (L.s.w > .02 && !S.run) { if (e.textContent !== String(w)) sfx('tick'); e.classList.remove('hide'); e.textContent = w; } else if (!S.run && !over) { e.classList.add('hide'); S.run = true; sfx('ok'); }
    clock = L.s.c + Math.min(.3, late) * (S.run ? 1 : 0);
    // cần lái
    if (!N.spec && !over) { if (u.fire && !pfire) taps = (taps + 1) % 1000; pfire = u.fire; const r = S.rb, bits = (u.intake ? 1 : 0) | (u.fire ? 2 : 0) | (u.rev ? 4 : 0) | (u.slow ? 8 : 0) | (r.aim ? 16 : 0) | (r.armUp ? 32 : 0) | (r.flyOn ? 64 : 0) | (set.fc ? 128 : 0), I = S.run ? [Math.round(u.f * 100), Math.round(u.l * 100), Math.round(u.w * 100), bits, taps, Math.round(cl(u.tl, -1, 1) * 100), Math.round((r.man || 6) * 100)] : [0, 0, 0, bits & 240, taps, 0, 600]; iT -= dt; const key = I.join(); if (iT <= 0 && (key !== lastI || iT < -.25)) { iT = .033; lastI = key; seq++; hist.push({ seq, t: now, x: r.x, y: r.y, th: r.th }); pub({ i: [...I, seq] }); }
      acc2 = Math.min(acc2 + dt, .06); while (acc2 >= DT) { acc2 -= DT; S.t += DT; if (S.run) stepRobot(r, u, DT); } hist.push({ seq: -1, t: now, x: r.x, y: r.y, th: r.th }); while (hist.length > 240) hist.shift(); }
    // các robot khác, bóng, HIVE: xem chậm khoảng 0,1 giây để mượt
    const rt = L.s.e ? L.T : now - dT - 90; let a = bufs[0], b = L; for (let i = 0; i < bufs.length - 1; i++) if (bufs[i].T <= rt && bufs[i + 1].T >= rt) { a = bufs[i]; b = bufs[i + 1]; break; } if (rt >= L.T) a = b = L; const f = b.T > a.T ? cl((rt - a.T) / (b.T - a.T), 0, 1) : 1;
    for (const r of S.rbs) { if (r === S.rb && !N.spec && !L.s.e) continue; const p = a.s.r[r.si], q2 = b.s.r[r.si]; if (!p || !q2) continue; const g2 = i => num(p[i]) / 1000 + wrap(num(q2[i]) / 1000 - num(p[i]) / 1000) * f, x = lp(num(p[0]), num(q2[0]), f) / 1000, y = lp(num(p[1]), num(q2[1]), f) / 1000, c = Math.cos(r.th), s = Math.sin(r.th), bf = (x - r.x) * c + (y - r.y) * s, bl = -(x - r.x) * s + (y - r.y) * c; [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach((z, i) => r.wh[i] += (bf - z[0] * z[1] * bl) / .052); r.x = x; r.y = y; r.th = g2(2); r.tu = cl(lp(num(p[3]), num(q2[3]), f) / 1000, -TURRET_STOP, TURRET_STOP); r.tilt = g2(4); r.hood = g2(5); r.arm = lp(num(p[7]), num(q2[7]), f) / 1000; }
    ['R', 'B'].forEach((k, i) => { S.hive[k].phi = lp(num(a.s.h[i][0]), num(b.s.h[i][0]), f) / 1000; });
    const out = []; for (const z of b.B) { const y = a.M.get(z[0]) || z; let o = BM.get(z[0]); if (!o) { o = ball(z[1], z[2], z[3], z[4]); BM.set(z[0], o); } if (o.k !== z[1]) { o.k = z[1]; o.r = z[1] ? NEC.r : POL.r; } const far = Math.hypot(z[2] - y[2], z[3] - y[3], z[4] - y[4]) > .9, F = far ? 1 : f, X2 = lp(y[2], z[2], F), Y2 = lp(y[3], z[3], F), Z2 = lp(y[4], z[4], F); o.vx = dt ? (X2 - o.x) / dt : 0; o.vy = dt ? (Y2 - o.y) / dt : 0; o.x = X2; o.y = Y2; o.z = Z2; out.push(o); } S.balls = out;
    if(num(L.s.warnings?.[set.al])>S.pinWarnings[set.al]){
      S.pinWarnings[set.al]=num(L.s.warnings[set.al]);
      toast('G421 · Nhả đối thủ trước khi bị phạt!', 'bad');
    }
    if(L.s.fouls)for(const al of ['R','B'])for(const rule of ['G410','G421'])S.fouls[al][rule]=cl(Math.floor(num(L.s.fouls[al]?.[rule])),0,120);
    if (L.s.e && !over) {
      const end=L.s.final;
      if(end?.balls?.length===S.balls.length&&end?.robots?.length===S.rbs.length){
        S.balls.forEach((b,i)=>{const a=end.balls[i];if(Array.isArray(a))[b.x,b.y,b.z]=a.map(x=>num(x))});
        for(const r of S.rbs){const a=end.robots[r.si];if(Array.isArray(a))[r.x,r.y,r.th,r.arm]=a.map(x=>num(x))}
        if(Array.isArray(end.phi))[S.hive.R.phi,S.hive.B.phi]=end.phi.map(x=>num(x));
      }
      clock = limit; cellNow = cellBalls(); sfx('end'); endVs(); } };
  N.duel=(data,send,close)=>{
    me=data.side;isHost=me==='R';N.on=true;N.cl=!isHost;N.spec=false;
    N.rated={send,close};bot=false;S.pause=false;N.fin=null;
    const enemy={peer:foe(me),kind:'viewer',presence:{m:data.match}};
    g={peers:()=>[enemy],leave:async()=>{},presence:async p=>{
      if(p.i)send({i:p.i});
      if(p.s)send({s:p.s,score:p.s.e?N.rated.score:undefined});
    }};
    lastQ=-1;late=0;dT=null;hist=[];bufs=[];lastI='';seq=0;iT=0;BM.clear();q=0;sT=0;
    const L=data.players.map((p,i)=>[i?'B':'R','own',i?'B':'R',p.name+' · '+p.elo]);
    list={id:data.match,L};set.al=me;sync();start('net');
    return packet=>{
      if(!N.rated||list?.id!==data.match)return;
      if(packet.i)enemy.presence.i=packet.i;
      if(packet.s)recv(packet.s);
      if(!packet.ended)return;
      $('mn2').disabled=false;
      if(!over){
        over=true;S.run=false;$('cd').classList.add('hide');
        $('e1').textContent=packet.reason==='forfeit'?'Thắng do đối thủ rời trận':'Trận đã dừng';
        $('e3').replaceChildren();$('end').classList.remove('hide');
      }
      $('pau').classList.add('hide');
      $('e2').textContent=packet.reason==='lost'?'Mất kết nối. Kiểm tra lại bảng Elo.':
        ['played','forfeit'].includes(packet.reason)?
        packet.elo+' Elo ('+(packet.change>=0?'+':'')+packet.change+')'+(packet.detail?' · Cơ bản '+packet.detail[0]+' · Tỷ số '+packet.detail[1]+' · Lỗi '+packet.detail[2]:''):'Trận chưa được xác nhận. Elo giữ nguyên.';
    };
  };
  N._ = { get peers() { return peers(); }, get hs() { return hs; }, get list() { return list; } }; return N;
})();

const DT = 1 / 240; let pt = 0, acc = 0, hudT = 0, bot = false;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - pt) / 1000 || 0); pt = now; const u = input();
  if (!S.pause && !over) {
    if (mode && !S.run && !over && !(NET.cl && NET.on)) { const b = Math.ceil(waitT); waitT -= dt; const e = $('cd'); if (waitT > 0 && waitT > .02) { e.classList.remove('hide'); e.textContent = Math.ceil(waitT); if (Math.ceil(waitT) !== b || waitT + dt >= 3) sfx('tick'); } else { e.classList.add('hide'); S.run = true; if (waitT > -1) sfx('ok'); } }
    if (NET.cl && NET.on) { if (mode) NET.client(dt, u); } else { acc += dt; let n = 0; while (acc >= DT && n++ < 14) { acc -= DT; const a = !mode || mode.demo || bot ? autopilot(DT) : S.run ? u : { f: 0, l: 0, w: 0, tl: 0 }; if (over) { a.f = a.l = a.w = a.fire = a.intake = 0; } step(a, DT); if (S.run) {clock += DT; if(limit&&clock>=limit){clock=limit;acc=0;break}} } if (n >= 14) acc = 0; }
    if (mode && S.run) mode.tick(dt); NET.host(dt);
  }
  draw(S.pause ? 0 : dt); if ((hudT -= dt) < 0 && mode) { hudT = .05; cellNow = cellBalls(); hud(); }
}
window.SIM = { SPEC, LV, NET, TAB, adv(sec, u) { u = Object.assign({ raw: 1, f: 0, l: 0, w: 0, tl: 0 }, u); S.run = true; waitT = -1; for (let i = 0; i < sec * 240 && !over; i++) { step(u, DT); clock += DT; if (mode && i % 4 === 0) mode.tick(DT * 4); } }, S, set, start, home, step, reset, autopilot, drive, addBots, total, parked, solve, bot: v => bot = NET.rated || mode?.id==='ranked' ? false : v, get mode() { return mode; } };
const duels=window.createDuels(ranking,NET.duel);
NET.init(); TAB.init(); reset({ loose: 10 }); build(); list(); sync(); size(); $('load').remove(); requestAnimationFrame(frame);
})();
