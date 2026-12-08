// "내 방" 보기(2026-11-27 사용자 요청) — 카드 보기 대신 3D 방 하나. 네모난 방을 대각선 위에서 내려다봐서
// 바닥과 안쪽 벽 두 면만 보임(CSS 3D, 원근 없이). 사용자가 정한 것만: 전부 흰색, 가구는 침대·옷장(문 닫힘)뿐,
// 두 벽에 작품 사진(카드 보기처럼 격자 — 작품 수에 맞춰 크기). 처음엔 음악·?!를 뺐다가 사용자가 "그냥 벽에 넣자"
// 해서 모두 걸림(?!는 원래대로 주인한테만 옴).
// 방 전체가 화면 안에 들어오게 — 폭을 채우되 세로가 모자라면 방을 줄임(roomSize).
//
// 좌표: 바닥 div(L×L)의 왼쪽 위 = 안쪽 구석. 위 변 = 오른쪽 벽, 왼쪽 변 = 왼쪽 벽(옷장·침대가 붙어 있음).
// 바닥을 rotateZ(45deg) → rotateX(60deg)로 눕히면 왼쪽 위 꼭짓점이 화면 맨 위(안쪽)로 감.
import { escapeHtml, escapeAttr } from '../../shared/dom.js';
import { photoSrc } from '../../shared/photoSrc.js';
import { displayTitle } from './itemFormat.js';
import { youtubeThumb } from '../noteText.js';
import { wardrobeDoorHtml } from './noteBoards.js';

const TILT = 60; // 내려다보는 각도(도)
const COS = Math.cos((TILT * Math.PI) / 180); // 바닥이 세로로 줄어드는 비율
const SIN = Math.sin((TILT * Math.PI) / 180); // 벽 높이가 화면에 보이는 비율
const ROOT2 = Math.SQRT2;
const COVER = 7 / 5; // 작품 사진 세로/가로(카드와 같은 5:7)

// 벽에 거는 것 — 작품 넷(음악 포함). ?!는 벽에 안 걸고(사용자 결정) 옷장 문 게시판과 위 줄에서 봄.
export const ROOM_CATS = ['book', 'anime', 'movie', 'music'];
export const roomNotes = (list) => list.filter((it) => it.cat === 'note');
export const roomItems = (list) => list.filter((it) => ROOM_CATS.includes(it.cat));

// 화면(폭 W, 높이 availH)에 맞는 방 크기 — 방 전체(앞쪽 바닥 끝까지)가 화면 안에 들어오게(사용자: "밑에 절반이
// 잘린다"). 먼저 폭을 꽉 채워 보고, 남는 세로만큼 벽을 높이되(폰처럼 세로로 긴 화면) 너무 낮거나 높지 않게.
// 벽을 가장 낮춰도 세로가 모자라면(넓은 화면) 방 전체를 줄임 — 그땐 양옆이 조금 빔. viewH = 방 전체 높이.
const RATIO_MIN = 0.4;
const RATIO_MAX = 2.2;
export function roomSize(W, availH) {
  const fit = Math.max(300, availH);
  let L = Math.max(160, (W * 0.98) / ROOT2);
  const floorK = ROOT2 * COS; // 바닥 마름모 높이 = floorK * L
  let ratio = Math.min(RATIO_MAX, Math.max(RATIO_MIN, (fit / L - floorK) / SIN));
  if ((floorK + SIN * ratio) * L > fit) { ratio = RATIO_MIN; L = fit / (floorK + SIN * RATIO_MIN); }
  const H = ratio * L;
  // cy = 바닥 마름모 가운데의 화면 높이 — 안쪽 구석 벽 꼭대기가 위에서 조금 아래에 오게.
  return { L, H, viewH: floorK * L + SIN * H, cy: 8 + SIN * H + (floorK * L) / 2 };
}

// 옷장 자리(바닥 L 기준, 왼쪽 벽에 붙음). 높이는 벽을 넘지 않게.
const WARDROBE = { y: 0.58, w: 0.15, d: 0.28 };
const wardrobeHeight = (L, H) => Math.min(H * 0.85, L * 0.36);
// 옷장 문 글자 크기 — 문 한 칸(문 폭의 절반)에 "TODO"가 다 들어가게 방 크기를 따라 줄임, 최대 15px
// (2026-12-08 사용자 "폰에서 TODO TO BUY 글자가 잘림" — 15px 고정이라 폰의 34px 칸을 넘었음).
export const doorFont = (L) => Math.min(15, ((L * WARDROBE.d) / 2) * 0.27);
// 왼쪽 벽에서 옷장에 안 가리는 폭(안쪽 구석부터) — 대각선 위에서 보면 옷장이 제 두께만큼 안쪽 벽까지 더 가림.
export const clearLeftWidth = (L) => (WARDROBE.y - WARDROBE.w) * L;

// 두 벽에 n장을 5:7로 — 두 벽은 높이가 같아서 같은 크기·같은 줄 수로. 다 들어가면 가장 크게(양쪽 벽에 걸 수 있는 수의
// 비율대로 나눠서, 작품이 적어도 두 벽 다 보이게). 사진이 minW보다 작아져야 다 들어가면 minW로 두고 왼쪽 벽은 꽉,
// 나머지는 오른쪽 벽에 이어서 옆으로 스크롤(scroll). 위에서 아래로 채우고 다음 열로.
// leftW·rightW = 위아래 다 쓸 수 있는 폭. 왼쪽 벽의 옷장 쪽(overW)은 옷장 위로 남는 높이(overH, 벽 꼭대기부터) 안에
// 들어가는 줄만 씀 — 옷장에 가려지는 작품이 없게(2026-12-07 사용자 요청). 넓은 화면은 벽이 낮아 옷장 쪽이 비고, 폰은 옷장 위를 씀.
// left.cells = 작품마다 { col, row } — col은 안쪽 구석에서 센 열. 자리가 남으면 옷장 쪽 열부터 빔.
export function layoutWalls(n, { leftW, rightW, h, minW = 8, overW = 0, overH = 0 }) {
  const pad = h * 0.06;
  const usableH = h - 2 * pad;
  const span = (count, size, gap) => (count > 0 ? count * size + (count - 1) * gap : 0);
  const fit = (room, size, gap) => Math.max(0, Math.floor((room + gap) / (size + gap)));
  // 사진 폭이 tw일 때 걸 수 있는 자리
  const plan = (tw) => {
    const gap = Math.max(2, tw * 0.1);
    const th = tw * COVER;
    const rows = fit(usableH, th, gap);
    const colsL = fit(leftW, tw, gap);
    const overRows = Math.min(rows, fit(overH - (h - span(rows, th, gap)) / 2, th, gap));
    const overCols = overRows ? Math.max(0, fit(leftW + overW, tw, gap) - colsL) : 0;
    return { tw, th, gap, rows, colsL, overRows, overCols, colsR: fit(rightW, tw, gap), capL: rows * colsL + overRows * overCols };
  };
  const make = (q, scroll) => {
    const { tw, th, gap, rows, colsL, overRows, overCols, colsR, capL } = q;
    const capR = rows * colsR;
    let leftCount = scroll ? capL : Math.min(capL, Math.round((n * capL) / (capL + capR)));
    if (!scroll && n - leftCount > capR) leftCount = n - capR;
    const rightCount = n - leftCount;
    const cells = [];
    for (let col = 0; col < colsL + overCols; col += 1) {
      for (let row = 0; row < (col < colsL ? rows : overRows) && cells.length < leftCount; row += 1) cells.push({ col, row });
    }
    cells.sort((a, b) => b.col - a.col || a.row - b.row); // 보는 순서(왼쪽 열부터)
    const wall = (count, cols, used) => ({ count, rows: used, cols, w: span(cols, tw, gap), h: span(used, th, gap) });
    const left = wall(leftCount, Math.max(0, ...cells.map((x) => x.col + 1)), Math.max(0, ...cells.map((x) => x.row + 1)));
    // 작품이 줄 수보다 적으면 그만큼만. 옷장 위까지 쓰면 안쪽 구석에 붙이고, 아니면 안 가리는 폭 가운데에.
    const right = wall(rightCount, Math.ceil(rightCount / rows), Math.min(rows, rightCount));
    return {
      tw, th, gap, pad, rows, scroll, right,
      left: { ...left, cells, inset: left.cols > colsL ? 0 : (leftW - left.w) / 2 },
    };
  };
  if (n <= 0) return make({ ...plan(minW), rows: 1, colsL: 0, overCols: 0, colsR: 1, capL: 0 }, false);
  for (let tw = Math.floor(Math.min(usableH / COVER, rightW)); tw >= minW; tw -= 1) {
    const q = plan(tw);
    if (q.rows < 1 || q.colsR < 1) continue;
    if (q.capL + q.rows * q.colsR >= n) return make(q, false);
  }
  const q = plan(minW);
  if (q.rows < 1) { q.rows = 1; q.capL = q.colsL; q.overCols = 0; }
  q.colsR = Math.max(1, q.colsR);
  return make(q, n - q.capL > q.rows * q.colsR);
}

// 바닥 위의 상자(침대·옷장) — 보이는 면은 윗면·앞(+y)·오른쪽(+x) 셋뿐이라 그것만. x·y는 바닥 위 위치,
// w(x 방향)·d(y 방향)·h(높이), z = 바닥에서 띄운 높이.
// top: 윗면 안에 넣을 것(공책 표지의 "?!" 등). side: 오른쪽(+x) 면 안에 넣을 것(옷장 문의 기록 게시판).
// rot: 바닥 위에서 돌린 각도(도, 상자 가운데 기준).
function boxHtml(cls, { x, y, w, d, h, z = 0, top = '', side = '', rot = 0 }) {
  return `
    <div class="rv-box ${cls}" style="left:${x}px;top:${y}px;width:${w}px;height:${d}px;transform:translateZ(${z}px)${rot ? ` rotateZ(${rot}deg)` : ''}">
      <div class="rv-face rv-top" style="transform:translateZ(${h}px)">${top}</div>
      <div class="rv-face rv-front" style="left:0;top:${d - h}px;width:${w}px;height:${h}px"></div>
      <div class="rv-face rv-side" style="left:${w}px;top:${d - h}px;width:${d}px;height:${h}px">${side}</div>
    </div>`;
}

// 침대에 누운 사람(2026-11-29 사용자 요청 "침대에 다리 꼬고 머리 뒤로 손 한 사람") — 침대와 같은 상자들로 만든
// 블록 인형. 머리는 베개 위(왼쪽 벽 쪽), 발은 침대 끝 쪽. 두 팔은 머리 뒤로 깍지 껴서 팔꿈치만 양옆으로 나오고,
// 다리는 한쪽 정강이를 다른 쪽 위에 올려 발목에서 꼼. 위치·크기는 바닥(L) 기준이라 침대와 함께 커지고 작아짐.
function personHtml(L) {
  const u = (v) => v * L;
  const bed = u(0.045); // 침대 윗면 높이
  const pillow = bed + u(0.016); // 베개 윗면 높이
  const cy = u(0.2); // 몸 가운데 줄(베개 가운데)
  const part = (cls, o) => boxHtml(`rv-person ${cls}`, o);
  return [
    // 머리(베개 위) — 머리 뒤 손은 머리에 가려 안 보이고, 팔꿈치만 양옆으로
    part('rv-head', { x: u(0.045), y: cy - u(0.026), w: u(0.05), d: u(0.052), h: u(0.046), z: pillow }),
    part('rv-arm', { x: u(0.05), y: cy - u(0.068), w: u(0.07), d: u(0.024), h: u(0.02), z: pillow, rot: 12 }),
    part('rv-arm', { x: u(0.05), y: cy + u(0.044), w: u(0.07), d: u(0.024), h: u(0.02), z: pillow, rot: -12 }),
    // 몸통(어깨~엉덩이)
    part('rv-body', { x: u(0.098), y: cy - u(0.036), w: u(0.125), d: u(0.072), h: u(0.036), z: bed }),
    // 아래 다리(쭉 뻗음) + 발
    part('rv-leg', { x: u(0.215), y: cy + u(0.002), w: u(0.165), d: u(0.026), h: u(0.024), z: bed }),
    part('rv-foot', { x: u(0.378), y: cy + u(0.002), w: u(0.016), d: u(0.026), h: u(0.04), z: bed }),
    // 위 다리: 허벅지는 나란히, 정강이는 아래 다리 위로 비스듬히 올려 발목에서 꼬고, 발은 반대편으로 삐죽
    part('rv-leg', { x: u(0.215), y: cy - u(0.03), w: u(0.085), d: u(0.026), h: u(0.024), z: bed }),
    part('rv-leg', { x: u(0.29), y: cy - u(0.012), w: u(0.085), d: u(0.024), h: u(0.022), z: bed + u(0.012), rot: 18 }),
    part('rv-foot', { x: u(0.368), y: cy + u(0.02), w: u(0.016), d: u(0.024), h: u(0.036), z: bed + u(0.02) }),
  ].join('');
}

// 벽 둘을 3D 없이 평면 기울이기(matrix)로 — 원근이 없어서 rotateX·rotateZ로 세운 것과 똑같은 모양이 나옴.
// 3D로 세우면 아이폰 사파리가 벽 안의 사진을 안 그렸음(2026-12-08 사용자 — 누르면 열리는데 안 보임. 벽에서 1px
// 띄우기는 효과 없었음). 왼쪽 위(0,0) 기준, .rv-stage 안 좌표. 왼쪽 벽은 앞 꼭짓점 → 안쪽 구석, 오른쪽 벽은 안쪽 구석 → 앞.
export function wallMatrix(side, W, L, H, cy) {
  const k = Math.SQRT1_2;
  const m = side === 'left'
    ? [k, -COS * k, 0, SIN, W / 2 - L * k, cy - H * SIN]
    : [k, COS * k, 0, SIN, W / 2, cy - L * COS * k - H * SIN];
  return `matrix(${m.map((v) => +v.toFixed(5)).join(', ')})`;
}

// 벽에 걸 그림 — 사진(음악은 앨범 표지), ?! 영상이면 유튜브 썸네일, 없으면 null(제목·글을 대신 씀).
function tileImg(it) {
  if (it.photo_url) return `<img src="${escapeAttr(photoSrc(it.photo_url))}" alt="" crossorigin="anonymous">`;
  const thumb = it.cat === 'note' ? youtubeThumb(it.listen_url) : null;
  return thumb ? `<img src="${escapeAttr(thumb)}" alt="" referrerpolicy="no-referrer">` : null;
}

// cell: 격자 안 자리(왼쪽 벽 — 옷장 쪽은 위 줄만 써서 자리를 정해 줌). 없으면 차례대로.
function tileHtml(it, cell = '') {
  const label = escapeAttr(displayTitle(it));
  const inner = tileImg(it) || `<span class="rv-title">${escapeHtml(displayTitle(it))}</span>`;
  return `<button type="button" class="rv-work"${cell && ` style="${cell}"`} data-id="${escapeAttr(String(it.id))}" title="${label}" aria-label="${label}">${inner}</button>`;
}

// 방 안 조작(2026-11-27 사용자 요청 "방 안에서 스크롤하면 확대되고, 작품 더 보는 건 잡고 넘기기로"):
//   - 휠 = 확대·축소(마우스 자리를 중심으로, ZOOM_MIN~ZOOM_MAX배). 페이지는 안 움직임.
//   - 오른쪽 작품 벽을 잡고 옆으로 끌기 = 벽 넘기기(작품이 벽보다 많을 때). 끌었으면 그 클릭은 작품 열기로 안 침.
//   - 확대한 상태에서 벽 말고 다른 데(바닥·빈 곳)를 잡고 끌기 = 보는 자리 옮기기.
//   - 폰: 두 손가락으로 벌리고 오므리기 = 확대·축소.
// 크롬은 3D로 기운 요소에선 휠의 대상만 엉뚱하게 잡아서(마우스 이동·클릭은 맞음) 휠·끌기는 방 전체(surface,
// 평평한 2D 요소)에서 받고, 벽 위인지는 누른 요소(e.target)로 봄. stage = 확대·이동하는 층(방을 감쌈).
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 4;
// 방이 화면에서 차지하는 모양(바닥 마름모 + 두 벽 = 육각형, 확대 전 .room-view 안 좌표) — 방 바깥 회색에서 휠을
// 굴리면 페이지가 내려가게(2026-11-27 사용자 요청). 바닥 꼭짓점 넷과 벽이 선 세 꼭짓점(안쪽·왼쪽·오른쪽)을 벽 높이만큼
// 올린 점의 볼록 껍질. 방은 가운데를 축으로 rotateX(TILT) rotateZ(45).
export function roomOutline(W, L, H, cy) {
  const cx = W / 2;
  const h = L / 2;
  const at = (x, y, up = 0) => {
    const rx = (x - y) * Math.SQRT1_2;
    const ry = (x + y) * Math.SQRT1_2;
    return [cx + rx, cy + ry * COS - up * SIN];
  };
  const pts = [at(-h, -h), at(h, -h), at(h, h), at(-h, h), at(-h, -h, H), at(h, -h, H), at(-h, h, H)];
  // 볼록 껍질(모노톤 체인) — 시계 반대 방향 꼭짓점 목록
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(pts), ...half(pts.slice().reverse())];
}
export function insideOutline(poly, x, y) {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[(i + 1) % poly.length];
    const c = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    if (c === 0) continue;
    if (!sign) sign = Math.sign(c);
    else if (Math.sign(c) !== sign) return false;
  }
  return true;
}

// outline: roomOutline(...) — 주면 방 바깥의 휠은 페이지 스크롤로 둠.
export function attachRoomControls(surface, stage, wall, outline = null) {
  const W = () => surface.clientWidth || 1;
  const H = () => surface.clientHeight || 1;
  let s = 1; let tx = 0; let ty = 0;
  const clampPan = () => {
    tx = Math.min(0, Math.max(W() - W() * s, tx));
    ty = Math.min(0, Math.max(H() - H() * s, ty));
  };
  const paint = () => {
    clampPan();
    stage.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    surface.classList.toggle('zoomed', s > 1.001);
  };
  // (cx, cy) = surface 안 좌표 — 그 자리가 그대로 있게 확대.
  const zoomAt = (next, cx, cy) => {
    const ns = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
    tx = cx - ((cx - tx) / s) * ns;
    ty = cy - ((cy - ty) / s) * ns;
    s = ns;
    paint();
  };
  const local = (e) => {
    const r = surface.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  // 벽 넘기기 — PC는 휠로만(마우스로 끌기는 2026-11-27 사용자 요청으로 뺌), 폰은 휠이 없어서 손가락으로 밀기(2026-12-08).
  let offset = 0;
  const maxOffset = wall ? wall.maxOffset : 0;
  const scrollWall = (v) => {
    offset = Math.min(maxOffset, Math.max(0, v));
    wall.track.style.transform = `translateX(${-offset}px)`;
  };
  // 휠 = 오른쪽 벽 옆으로 넘기기, Ctrl+휠 = 확대(2026-11-27 사용자 요청 — 전엔 휠이 확대였음). 노트북 터치패드의
  // 두 손가락 벌리기도 브라우저가 Ctrl+휠로 보내서 그대로 확대. 방 안에선 페이지가 안 움직임(벽 끝에서 화면이 내려가던 문제).
  surface.addEventListener('wheel', (e) => {
    const [cx, cy] = local(e);
    // 방 바깥(회색)이면 손대지 않음 — 페이지가 내려가고, Ctrl이면 브라우저 확대. 확대 중엔 확대 전 좌표로 되돌려 봄.
    if (outline && !insideOutline(outline, (cx - tx) / s, (cy - ty) / s)) return;
    e.preventDefault();
    if (e.ctrlKey) {
      zoomAt(s * Math.exp(-e.deltaY * 0.0015), cx, cy);
      return;
    }
    if (!wall || maxOffset <= 0) return;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? surface.clientWidth || 800 : 1; // 줄·쪽 단위 휠
    scrollWall(offset + ((e.deltaY + e.deltaX) * unit) / s);
  }, { passive: false });

  // 끌기는 확대 중 보는 자리 옮기기, 두 손가락은 확대(폰), 원래 크기에서 한 손가락으로 옆으로 밀면 벽 넘기기(터치만).
  const pts = new Map(); // 누르고 있는 손가락·마우스
  let drag = null; // { x, y, tx, ty }
  let pinch = null; // { dist, s }
  let swipe = null; // { x, offset, lastX, lastT, v } — v = 손가락 속도(px/ms)
  let moved = false;
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  surface.addEventListener('pointerdown', (e) => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = false;
    if (pts.size === 2) { drag = null; swipe = null; pinch = { dist: dist(), s }; return; }
    drag = s > 1.001 ? { x: e.clientX, y: e.clientY, tx, ty } : null;
    swipe = !drag && maxOffset > 0 && e.pointerType === 'touch'
      ? { x: e.clientX, offset, lastX: e.clientX, lastT: e.timeStamp, v: 0 } : null;
  });
  surface.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()];
      const r = surface.getBoundingClientRect();
      zoomAt(pinch.s * (dist() / pinch.dist), (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      moved = true;
      return;
    }
    if (swipe) {
      const dx = e.clientX - swipe.x;
      if (!moved && Math.abs(dx) < 8) return; // 살짝 흔들린 건 누르기(작품 열기)
      if (!moved) { moved = true; if (surface.setPointerCapture) surface.setPointerCapture(e.pointerId); }
      const dt = e.timeStamp - swipe.lastT;
      if (dt > 0) swipe.v = (e.clientX - swipe.lastX) / dt;
      swipe.lastX = e.clientX; swipe.lastT = e.timeStamp;
      wall.track.style.transition = 'none'; // 손가락에 바로 붙게
      scrollWall(swipe.offset - dx * ROOT2); // 벽이 45도 돌아가 있어서 화면 1px = 벽 √2px
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    if (!moved) { moved = true; if (surface.setPointerCapture) surface.setPointerCapture(e.pointerId); }
    tx = drag.tx + dx; ty = drag.ty + dy; paint();
  });
  const end = (e) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (!pts.size) drag = null;
    if (swipe) {
      wall.track.style.transition = '';
      // 휙 밀고 떼면 조금 더 감(멈췄다 뗀 건 제외).
      if (moved && e.type === 'pointerup' && e.timeStamp - swipe.lastT < 60 && Math.abs(swipe.v) > 0.2) {
        wall.track.style.transition = 'transform .4s ease-out';
        scrollWall(offset - swipe.v * 200 * ROOT2);
      }
      swipe = null;
    }
  };
  surface.addEventListener('pointerup', end);
  surface.addEventListener('pointercancel', end);
  surface.addEventListener('click', (e) => {
    if (!moved) return;
    e.stopPropagation();
    e.preventDefault();
    moved = false;
  }, true);
  paint();
  return { zoomAt, scale: () => s, scrollWall: (v) => (wall ? scrollWall(v) : null) };
}

// 벽 사진 격자 하나 — 위에서 아래로 채우고 다음 열로.
function galleryHtml(cls, items, lay, part, { left, width }) {
  return `
          <div class="rv-gallery ${cls}" style="width:${width}px;height:${part.h}px;left:${left}px;top:${(lay.wallH - part.h) / 2}px">
            <div class="rv-track" style="width:${part.w}px;height:${part.h}px;
              grid-template-rows:repeat(${part.rows}, ${lay.th}px);grid-auto-columns:${lay.tw}px;gap:${lay.gap}px;
              font-size:${Math.max(4, Math.min(12, lay.tw * 0.13)).toFixed(1)}px">
              ${items.map((it, i) => tileHtml(it, part.cells ? `grid-column:${part.cols - part.cells[i].col};grid-row:${part.cells[i].row + 1}` : '')).join('')}
            </div>
          </div>`;
}

// containerEl에 방을 그림. list: 기록 전부(방은 칩과 따로). onOpen(it, 벽 순서): 벽의 작품을 누르면(큰 카드).
// onNotebook(): 주면(내 방) 책상 위에 공책 — 누르면 부름(notebook/view.js). 남의 방엔 책상만.
// onBoard(key): 주면(내 방) 옷장 문에 ?! 게시판(TODO · TO BUY · WISH · Daily log — list/noteBoards.js), 칸을 누르면 그 목록.
export function renderRoom(containerEl, list, { onOpen, onNotebook, onBoard } = {}) {
  const works = roomItems(list);
  const notes = roomNotes(list);
  const W = containerEl.clientWidth || window.innerWidth;
  const top = containerEl.getBoundingClientRect().top + (window.scrollY || 0);
  const { L, H, viewH, cy } = roomSize(W, window.innerHeight - top - 8);
  // 왼쪽 벽은 옷장에 가려지는 자리를 빼고(2026-12-07 사용자 요청 — 전엔 옷장 뒤까지 걸어서 가려지는 사진이 있었음).
  // 벽 안에서 왼쪽 끝 = 앞 모서리, 오른쪽 끝 = 안쪽 구석.
  const pad = H * 0.06;
  const beside = L * 0.02; // 옷장과 사진 사이
  const leftW = clearLeftWidth(L) - beside - pad;
  const wardrobeH = wardrobeHeight(L, H);
  // 사진은 알아볼 수 있는 크기 아래로는 안 줄이고(바닥 크기 기준), 넘치면 오른쪽 벽을 옆으로 스크롤.
  const lay = layoutWalls(works.length, {
    leftW, rightW: L - 2 * pad, h: H, minW: Math.max(28, L * 0.07),
    overW: L - 2 * pad - leftW, overH: H - wardrobeH - beside,
  });
  lay.wallH = H;
  const leftItems = works.slice(0, lay.left.count);
  const rightItems = works.slice(lay.left.count);
  const rightViewW = lay.scroll ? L - 2 * pad : lay.right.w; // 오른쪽 벽에서 사진이 보이는 폭


  containerEl.innerHTML = `
    <div class="room-view" style="height:${viewH}px">
      <div class="rv-stage">
      ${/* 벽은 3D 방(.rv-room) 밖의 평면 — 가구는 늘 벽보다 앞이라 방을 그 위에 겹침 */ ''}
      <div class="rv-wall rv-wall-left" style="width:${L}px;height:${H}px;transform:${wallMatrix('left', W, L, H, cy)}">
        ${lay.left.count ? galleryHtml('rv-gallery-left', leftItems, lay, lay.left, { left: L - pad - lay.left.inset - lay.left.w, width: lay.left.w }) : ''}
      </div>
      <div class="rv-wall rv-wall-back" style="width:${L}px;height:${H}px;transform:${wallMatrix('back', W, L, H, cy)}">
        ${lay.right.count ? galleryHtml(`rv-gallery-right${lay.scroll ? ' scroll' : ''}`, rightItems, lay, lay.right, { left: (L - rightViewW) / 2, width: rightViewW }) : ''}
      </div>
      <div class="rv-room" style="--door-font:${doorFont(L).toFixed(1)}px;width:${L}px;height:${L}px;left:${(W - L) / 2}px;top:${cy - L / 2}px">
        <div class="rv-floor"></div>
        ${/* 침대는 낮아서 안쪽 구석에(작품 벽을 안 가림), 옷장은 키가 커서 왼쪽 벽 앞쪽에. 크기는 바닥(L) 기준 —
             벽 높이는 화면 모양 따라 바뀌어도 가구는 그대로 */ ''}
        ${boxHtml('rv-bed', { x: 0, y: L * 0.06, w: L * 0.42, d: L * 0.28, h: L * 0.045 })}
        ${boxHtml('rv-pillow', { x: L * 0.025, y: L * 0.095, w: L * 0.075, d: L * 0.21, h: L * 0.016, z: L * 0.045 })}
        ${personHtml(L)}
        ${boxHtml('rv-wardrobe', { x: 0, y: L * WARDROBE.y, w: L * WARDROBE.w, d: L * WARDROBE.d, h: wardrobeH,
            side: onBoard ? wardrobeDoorHtml(notes) : '' })}
        ${/* 책상은 화면 기준 남쪽(앞쪽) 모서리 — 바닥의 오른쪽 아래 꼭짓점(L, L)에서 조금 띄워서, 위에 공책(사용자 요청) */ ''}
        ${boxHtml('rv-desk', { x: L * 0.73, y: L * 0.8, w: L * 0.2, d: L * 0.13, h: L * 0.1 })}
        ${onNotebook ? boxHtml('rv-notebook', { x: L * 0.78, y: L * 0.825, w: L * 0.1, d: L * 0.075, h: L * 0.008, z: L * 0.1,
            top: `<button type="button" class="rv-notebook-btn" aria-label="공책 열기" title="공책">공책</button>` }) : ''}
      </div>
      </div>
    </div>`;

  if (onOpen) {
    const byId = new Map(works.map((it) => [String(it.id), it]));
    // 벽에 걸린 순서(왼쪽 벽 → 오른쪽 벽) — 큰 카드에서 옆 작품으로 넘길 때 씀.
    const order = [...leftItems, ...rightItems];
    containerEl.querySelectorAll('.rv-work').forEach((b) => b.addEventListener('click', () => onOpen(byId.get(b.dataset.id), order)));
  }
  if (onBoard) {
    containerEl.querySelectorAll('.rv-door-panel').forEach((b) => b.addEventListener('click', () => onBoard(b.dataset.board)));
  }
  const notebookBtn = containerEl.querySelector('.rv-notebook-btn');
  if (notebookBtn) notebookBtn.addEventListener('click', () => onNotebook());
  const surface = containerEl.querySelector('.room-view');
  const gallery = containerEl.querySelector('.rv-gallery-right');
  if (lay.scroll) surface.classList.add('scroll');
  attachRoomControls(surface, containerEl.querySelector('.rv-stage'),
    lay.scroll && gallery ? { gallery, track: gallery.querySelector('.rv-track'), maxOffset: lay.right.w - rightViewW } : null,
    roomOutline(W, L, H, cy));
}
