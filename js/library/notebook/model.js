// 공책 한 장의 내용(DOM 없음). state = { strokes, items } — 바꿀 때마다 새 객체를 만들어서(원본은 안 건드림)
// 되돌리기는 예전 state를 쌓아 두기만 하면 됨.
// 좌표·크기는 모두 **종이 폭을 1로 본 비율**(세로는 0~RATIO) — PC에서 쓴 게 폰에서도 같은 자리·같은 비율.
export const RATIO = 4 / 3; // 종이 세로 / 가로
export const COLORS = ['#2b2b2e', '#33456b', '#365c3f', '#9c3f34', '#c1712f'];
export const PEN_WIDTHS = [0.0035, 0.008, 0.018];
export const ERASER_WIDTHS = [0.025, 0.06, 0.13];
export const TEXT_SIZES = [0.03, 0.042, 0.07];

// 백엔드 app/notebook_routes.py와 같아야 함.
export const MAX_STROKES = 3000;
export const MAX_POINTS = 60000;
export const MAX_ITEMS = 200;
export const MAX_TEXT = 5000;

const MIN_POINT_DIST = 0.002; // 이보다 가까운 점은 안 넣음(저장할 양을 줄임)
const round = (v) => Math.round(v * 10000) / 10000;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const blankState = () => ({ strokes: [], items: [] });
export const newId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
export const hasText = (it) => it.type !== 'text' || it.text.trim() !== '';
export const isBlank = (s) => !s.strokes.length && !s.items.some(hasText);
export const pointCount = (s) => s.strokes.reduce((n, st) => n + st.points.length, 0);

// 그리는 중인 선에 점 하나 — 넣었으면 true.
export function addPoint(points, x, y) {
  const last = points[points.length - 1];
  if (last && Math.hypot(x - last[0], y - last[1]) < MIN_POINT_DIST) return false;
  points.push([round(clamp(x, -1, 2)), round(clamp(y, -1, 2))]);
  return true;
}

export const withStroke = (s, stroke) => ({ ...s, strokes: [...s.strokes, stroke] });
export const withItem = (s, it) => ({ ...s, items: [...s.items, it] });
export const withoutItem = (s, id) => ({ ...s, items: s.items.filter((it) => it.id !== id) });
export const patchItem = (s, id, patch) => ({ ...s, items: s.items.map((it) => (it.id === id ? { ...it, ...patch } : it)) });
// 맨 위로 — 옮긴 사진이 다른 사진 위에 놓이게.
export function raiseItem(s, id) {
  const it = s.items.find((x) => x.id === id);
  return it ? { ...s, items: [...s.items.filter((x) => x.id !== id), it] } : s;
}

// 종이 밖으로 사라지지 않게: 글은 시작 자리가 종이 안, 사진은 가운데가 종이 안.
export function movedTo(it, x, y) {
  if (it.type === 'text') return { x: round(clamp(x, 0, 0.9)), y: round(clamp(y, 0, RATIO - it.size)) };
  const hw = it.w / 2;
  const hh = (it.w * it.ratio) / 2;
  return { x: round(clamp(x, -hw, 1 - hw)), y: round(clamp(y, -hh, RATIO - hh)) };
}
// 귀퉁이를 끌어 k배 — 사진은 폭, 글은 글자 크기.
export function scaledBy(it, k) {
  return it.type === 'text' ? { size: round(clamp(it.size * k, 0.015, 0.3)) } : { w: round(clamp(it.w * k, 0.06, 1.6)) };
}

// 새 사진: 종이 폭의 반(세로로 길면 종이 높이의 60%까지), at이 가운데.
export function placePhoto(url, ratio, at = { x: 0.5, y: RATIO / 2 }) {
  const r = round(clamp(ratio || 1, 0.02, 20));
  const w = round(Math.min(0.5, (RATIO * 0.6) / r));
  const it = { type: 'photo', id: newId(), x: 0, y: 0, w, ratio: r, url };
  return { ...it, ...movedTo(it, at.x - w / 2, at.y - (w * r) / 2) };
}

// 서버에 보낼 모양 — 아직 아무것도 안 쓴 글 칸은 뺌.
export const toSave = (s) => ({ strokes: s.strokes, items: s.items.filter(hasText) });
