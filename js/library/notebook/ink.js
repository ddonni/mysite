// 낙서 층 그리기 — 점은 종이 폭 기준 비율, scale = 종이 폭(px). 점과 점 사이는 가운데 점을 잇는 곡선으로.
function setup(ctx, st, scale) {
  ctx.globalCompositeOperation = st.tool === 'eraser' ? 'destination-out' : 'source-over';
  ctx.strokeStyle = st.color;
  ctx.lineWidth = st.width * scale;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

function drawStroke(ctx, st, scale) {
  const p = st.points;
  setup(ctx, st, scale);
  ctx.beginPath();
  ctx.moveTo(p[0][0] * scale, p[0][1] * scale);
  for (let i = 1; i < p.length - 1; i++) {
    const m = mid(p[i], p[i + 1]);
    ctx.quadraticCurveTo(p[i][0] * scale, p[i][1] * scale, m[0] * scale, m[1] * scale);
  }
  const last = p[p.length - 1];
  ctx.lineTo(last[0] * scale, last[1] * scale); // 점 하나면 제자리 선 = 동그란 점
  ctx.stroke();
}

// 그리는 중 — 방금 넣은 점까지의 조각만(전체를 다시 안 그림).
export function drawTail(ctx, st, scale) {
  const p = st.points;
  const n = p.length;
  setup(ctx, st, scale);
  ctx.beginPath();
  if (n > 2) {
    const from = mid(p[n - 3], p[n - 2]);
    const to = mid(p[n - 2], p[n - 1]);
    ctx.moveTo(from[0] * scale, from[1] * scale);
    ctx.quadraticCurveTo(p[n - 2][0] * scale, p[n - 2][1] * scale, to[0] * scale, to[1] * scale);
  } else {
    const to = n === 2 ? mid(p[0], p[1]) : p[0];
    ctx.moveTo(p[0][0] * scale, p[0][1] * scale);
    ctx.lineTo(to[0] * scale, to[1] * scale);
  }
  ctx.stroke();
}

export function drawAll(canvas, strokes, width, height) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(width * dpr);
  const h = Math.round(height * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  strokes.forEach((st) => drawStroke(ctx, st, width));
}
