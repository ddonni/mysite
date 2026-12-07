// 방 책상 위 공책(2026-12-07 사용자 요청 "진짜 공책처럼 — 형식 없는 기록, 낙서·글·사진, 줄·칸 안 맞춰도 되게").
// 화면 가득 빈 종이 한 장: 펜·지우개로 낙서, 누른 자리에 글, 사진(버튼·붙여넣기·끌어다 놓기), 선택으로 옮기기·크기·지우기.
// 저장은 자동(saver.js), 나만 봄(백엔드가 읽기부터 주인만). 층은 아래부터 사진 → 글 → 낙서라 사진 위에도 그려지고,
// 지우개는 낙서만 지움. 내용과 좌표 규칙은 model.js.
import { fetchNotebook, fetchNotebookPage, saveNotebookPage, uploadPhoto } from '../records.js';
import { shrinkImage } from '../modal/shrinkImage.js';
import { photoSrc } from '../../shared/photoSrc.js';
import {
  COLORS, ERASER_WIDTHS, MAX_ITEMS, MAX_POINTS, MAX_STROKES, MAX_TEXT, PEN_WIDTHS, RATIO, TEXT_SIZES,
  addPoint, blankState, hasText, isBlank, movedTo, newId, patchItem, placePhoto, pointCount, raiseItem, scaledBy,
  toSave, withItem, withStroke, withoutItem,
} from './model.js';
import { createSaver } from './saver.js';
import { drawAll, drawTail } from './ink.js';

const TOOLS = [['select', '선택'], ['pen', '펜'], ['eraser', '지우개'], ['text', '글'], ['photo', '사진'], ['undo', '↶']];
const COLOR_NAMES = ['검정', '남색', '초록', '빨강', '주황'];
const SIZE_NAMES = ['작게', '보통', '크게'];
const MAX_UNDO = 100;
const DRAG_START = 4; // px — 이만큼은 움직여야 옮기기로 봄(누르다 흔들린 것과 구분)
const KEEPALIVE_BYTES = 60000; // 페이지를 떠난 뒤에도 브라우저가 보내 주는 한도(64KB)보다 조금 작게
const FULL = '이 장엔 더 붙일 수 없어요. 다음 장에 이어서 해 주세요.';

const isSmall = (json) => new Blob([json]).size < KEEPALIVE_BYTES;
const imagesIn = (data) => [...((data && data.files) || [])].filter((f) => f.type.startsWith('image/'));
const loadImage = (url) => new Promise((resolve, reject) => {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = url;
});

// → { open, close }
export function createNotebook() {
  let el = null;
  let ui = null;
  let returnFocus = null;
  let opened = 0; // 열고 닫을 때마다 1씩 — 닫은 뒤 늦게 온 응답을 버리려고

  let count = 0;
  let page = { n: 1, rev: 0 };
  let state = blankState();
  let history = [];
  let ready = false; // 장을 다 불러왔는지
  let busy = false; // 장을 넘기거나 닫으려고 저장을 기다리는 중
  let uploads = 0;
  let uploadsDone = Promise.resolve();

  let tool = 'pen';
  const pen = { color: COLORS[0], width: PEN_WIDTHS[0] };
  const eraser = { width: ERASER_WIDTHS[1] };
  const textStyle = { color: COLORS[0], size: TEXT_SIZES[1] };
  let selected = null; // 고른 글·사진의 id
  let editing = null; // 쓰는 중인 글 { id, before(쓰기 전 state), isNew, pushed(되돌리기에 넣었는지) }
  let press = null; // 누르고 있는 동안의 일
  let pw = 1; // 종이 폭(px)
  const nodes = new Map(); // id → 종이 위 요소

  const item = (id) => state.items.find((it) => it.id === id);

  // ---------- 저장 ----------
  const bodyJson = () => JSON.stringify({ rev: page.rev, ...toSave(state) });
  const saver = createSaver({
    onStatus: showStatus,
    async save() {
      const target = page;
      const json = bodyJson();
      let res;
      try {
        res = await saveNotebookPage(target.n, json, { keepalive: isSmall(json) });
      } catch (err) {
        if (err.status !== 409) throw Object.assign(err, { fatal: err.status >= 400 && err.status < 500 });
        // 저장은 됐는데 응답만 못 받았을 수 있음 — 서버 내용이 방금 보낸 것과 같으면 그대로 이어 감.
        res = await fetchNotebookPage(target.n);
        const sent = JSON.parse(json);
        if (JSON.stringify([res.strokes, res.items]) !== JSON.stringify([sent.strokes, sent.items])) {
          throw Object.assign(err, { fatal: true, conflict: true });
        }
      }
      target.rev = res.rev;
      count = res.count;
      renderHead();
    },
  });

  function showStatus(kind, err) {
    const s = ui.status;
    s.classList.toggle('bad', kind === 'error');
    if (kind !== 'error') {
      s.textContent = kind === 'saved' ? '저장됨' : kind === 'saving' ? '저장 중…' : '';
      return;
    }
    const conflict = !!(err && err.conflict);
    s.textContent = conflict ? '다른 곳에서 이 장을 고쳤어요 '
      : err && err.code === 'login' ? '로그인이 풀려서 저장이 안 됐어요 ' : '저장이 안 됐어요 ';
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = conflict ? '새로 불러오기' : '다시 저장';
    b.addEventListener('click', () => {
      if (!conflict) { saver.flush(); return; }
      if (!window.confirm('여기서 저장 안 된 내용은 사라져요. 새로 불러올까요?')) return;
      load(page.n, { refresh: true });
    });
    s.appendChild(b);
  }

  let noticeTimer = 0;
  function notify(text) {
    ui.notice.textContent = text;
    ui.notice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { ui.notice.hidden = true; }, 4000);
  }

  // ---------- 바꾸기·되돌리기 ----------
  function remember(s) {
    history.push(s);
    if (history.length > MAX_UNDO) history.shift();
  }
  function changed() {
    saver.touch();
    render();
  }
  function change(next) {
    remember(state);
    state = next;
    changed();
  }
  function undo() {
    finishEdit();
    if (!history.length) return;
    state = history.pop();
    if (selected && !item(selected)) selected = null;
    changed();
    drawInk();
  }
  function removeItem(id) {
    if (editing) finishEdit();
    selected = null;
    if (item(id)) change(withoutItem(state, id));
    else render();
  }

  // ---------- 화면 ----------
  const drawInk = () => drawAll(ui.ink, state.strokes, pw, Math.round(pw * RATIO));
  function layout() {
    pw = Math.max(1, Math.floor(Math.min(ui.stage.clientWidth, ui.stage.clientHeight / RATIO)));
    ui.paper.style.width = `${pw}px`;
    ui.paper.style.height = `${Math.round(pw * RATIO)}px`;
    renderItems();
    drawInk();
  }
  function place(node, it) {
    const s = node.style;
    s.left = `${it.x * pw}px`;
    s.top = `${it.y * pw}px`;
    if (it.type === 'photo') {
      s.width = `${it.w * pw}px`;
      s.height = `${it.w * it.ratio * pw}px`;
      return;
    }
    s.fontSize = `${it.size * pw}px`;
    s.color = it.color;
    // 종이 오른쪽 끝에서 줄바꿈 — 쓰는 칸과 다 쓴 글이 같은 폭이라 줄이 안 바뀜.
    s[node === ui.editor ? 'width' : 'maxWidth'] = `${(0.98 - it.x) * pw}px`;
  }
  function makeNode(it) {
    const node = document.createElement('div');
    node.className = `pad-item pad-${it.type}`;
    node.dataset.id = it.id;
    if (it.type === 'photo') {
      const img = document.createElement('img');
      img.crossOrigin = 'anonymous';
      img.alt = '';
      img.draggable = false;
      img.src = photoSrc(it.url);
      node.appendChild(img);
    } else {
      node.appendChild(document.createElement('span'));
    }
    node.insertAdjacentHTML('beforeend', '<i class="pad-grip"></i>');
    return node;
  }
  function renderItems() {
    const live = new Set(state.items.map((it) => it.id));
    nodes.forEach((node, id) => { if (!live.has(id)) { node.remove(); nodes.delete(id); } });
    state.items.forEach((it, i) => {
      if (!nodes.has(it.id)) nodes.set(it.id, makeNode(it));
      const node = nodes.get(it.id);
      if (ui.layer.children[i] !== node) ui.layer.insertBefore(node, ui.layer.children[i] || null);
      if (it.type === 'text' && node.firstChild.textContent !== it.text) node.firstChild.textContent = it.text;
      node.classList.toggle('on', it.id === selected);
      node.style.visibility = editing && editing.id === it.id ? 'hidden' : '';
      place(node, it);
    });
    if (editing) {
      place(ui.editor, item(editing.id));
      ui.editor.style.height = 'auto';
      ui.editor.style.height = `${ui.editor.scrollHeight}px`;
    }
  }
  function renderHead() {
    ui.num.textContent = ready ? `${page.n} / ${Math.max(count, page.n)}` : '';
    ui.prev.disabled = !ready || page.n <= 1;
    ui.next.disabled = !ready || (page.n >= count && isBlank(state)); // 빈 장 뒤에 또 빈 장은 안 만듦
  }

  const gap = '<span class="pad-gap"></span>';
  const colorsHtml = (cur) => COLORS.map((c, i) => `<button type="button" class="pad-color" data-color="${c}" style="--c:${c}"
    aria-label="${COLOR_NAMES[i]}" aria-pressed="${c === cur}"></button>`).join('');
  const sizesHtml = (list, cur, isText) => list.map((v, i) => `<button type="button" class="pad-size" data-size="${v}"
    aria-label="${SIZE_NAMES[i]}" title="${SIZE_NAMES[i]}" aria-pressed="${v === cur}">${isText
    ? `<b style="font-size:${12 + i * 4}px">가</b>` : `<i style="--d:${4 + i * 6}px"></i>`}</button>`).join('');
  function optionsHtml() {
    const it = item(editing ? editing.id : selected);
    if (it && it.type === 'photo') return '<button type="button" class="pad-btn" data-act="remove">사진 빼기</button>';
    if (it) {
      return sizesHtml(TEXT_SIZES, it.size, true) + gap + colorsHtml(it.color) + gap
        + (editing ? '' : '<button type="button" class="pad-btn" data-act="edit">고치기</button>')
        + '<button type="button" class="pad-btn" data-act="remove">지우기</button>';
    }
    if (tool === 'pen') return sizesHtml(PEN_WIDTHS, pen.width) + gap + colorsHtml(pen.color);
    if (tool === 'eraser') return sizesHtml(ERASER_WIDTHS, eraser.width);
    if (tool === 'text') return sizesHtml(TEXT_SIZES, textStyle.size, true) + gap + colorsHtml(textStyle.color);
    return '<span class="pad-hint">글이나 사진을 눌러서 옮기고, 귀퉁이를 끌어서 크기를 바꿔요</span>';
  }
  let shownOptions = '';
  function renderTools() {
    ui.tools.querySelectorAll('[data-tool]').forEach((b) => {
      if (b.dataset.tool === 'undo') b.disabled = !history.length;
      else if (b.dataset.tool !== 'photo') b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
    });
    const html = optionsHtml();
    if (html !== shownOptions) { shownOptions = html; ui.options.innerHTML = html; }
    ui.paper.dataset.tool = tool;
  }
  function render() {
    renderHead();
    renderItems();
    renderTools();
  }

  // ---------- 글 ----------
  function showEditor() {
    selected = null;
    ui.editor.value = item(editing.id).text;
    ui.editor.hidden = false;
    render();
    ui.editor.focus();
    ui.editor.setSelectionRange(ui.editor.value.length, ui.editor.value.length);
  }
  function startEdit(id) {
    finishEdit();
    editing = { id, before: state, isNew: false, pushed: false };
    showEditor();
  }
  function startNewText(p) {
    if (state.items.length >= MAX_ITEMS) { notify(FULL); return; }
    const it = { type: 'text', id: newId(), x: 0, y: 0, size: textStyle.size, color: textStyle.color, text: '' };
    Object.assign(it, movedTo(it, p.x, p.y - it.size * 0.7)); // 누른 높이가 첫 줄의 가운데
    editing = { id: it.id, before: state, isNew: true, pushed: false };
    state = withItem(state, it);
    showEditor();
  }
  function patchEditing(patch) {
    if (!editing.pushed) { remember(editing.before); editing.pushed = true; }
    state = patchItem(state, editing.id, patch);
    changed();
  }
  function finishEdit() {
    if (!editing) return;
    const { id, before, isNew, pushed } = editing;
    editing = null; // 칸을 숨기면 blur가 이 함수를 또 부름
    ui.editor.hidden = true;
    if (!hasText(item(id))) {
      // 새 글 칸에 아무것도 안 남겼으면 없던 일로, 있던 글을 다 지웠으면 그 글을 뺌(되돌릴 수 있음).
      state = isNew ? before : withoutItem(state, id);
      if (isNew && pushed) history.pop();
      if (pushed) saver.touch();
    }
    render();
  }

  // ---------- 사진 ----------
  function addPhotos(files, spot = { x: 0.5, y: RATIO / 2 }) {
    if (!files.length || !ready || busy) return;
    finishEdit();
    uploads += 1;
    ui.uploading.hidden = false;
    // 올리는 동안엔 장을 안 넘김(settle이 기다림) — 사진이 다른 장에 붙지 않게.
    uploadsDone = uploadsDone.then(async () => {
      try {
        for (const [i, file] of files.entries()) {
          if (state.items.length >= MAX_ITEMS) { notify(FULL); break; }
          const url = await uploadPhoto(await shrinkImage(file));
          const img = await loadImage(photoSrc(url));
          const it = placePhoto(url, img.naturalHeight / img.naturalWidth, { x: spot.x + i * 0.04, y: spot.y + i * 0.04 });
          finishEdit();
          tool = 'select';
          selected = it.id;
          change(withItem(state, it));
        }
      } catch (err) {
        if (!(err && err.code === 'login')) notify('사진을 못 올렸어요. 잠시 뒤에 다시 해 주세요.');
      } finally {
        uploads -= 1;
        ui.uploading.hidden = uploads === 0;
      }
    });
  }

  // ---------- 누르기·끌기 ----------
  const pointOf = (e) => {
    const r = ui.paper.getBoundingClientRect();
    return { x: (e.clientX - r.left) / pw, y: (e.clientY - r.top) / pw };
  };
  function startDraw(p) {
    const used = pointCount(state);
    if (state.strokes.length >= MAX_STROKES || used >= MAX_POINTS) {
      notify('이 장은 꽉 찼어요. 다음 장에 이어서 그려 주세요.');
      return;
    }
    const stroke = { tool, color: pen.color, width: tool === 'pen' ? pen.width : eraser.width, points: [] };
    addPoint(stroke.points, p.x, p.y);
    press = { kind: 'draw', stroke, left: MAX_POINTS - used, ctx: ui.ink.getContext('2d') };
    if (press.ctx) drawTail(press.ctx, stroke, pw);
  }
  function onDown(e) {
    if (e.target === ui.editor || !e.isPrimary || e.button !== 0) return;
    press = null;
    if (!ready || busy) return;
    const p = pointOf(e);
    const node = e.target.closest('.pad-item');
    const hit = node && item(node.dataset.id);
    if (tool === 'text') {
      // 글은 뗄 때(click) 시작 — 그래야 폰에서 자판이 올라옴. 쓰던 글이 있었으면 이번 누르기는 그 글을 끝내기만.
      press = { kind: 'write', wasEditing: !!editing, id: hit && hit.type === 'text' ? hit.id : null, p };
      return;
    }
    if (tool === 'select') {
      finishEdit();
      const again = !!hit && hit.id === selected;
      selected = hit ? hit.id : null;
      if (hit) {
        const r = node.getBoundingClientRect();
        press = {
          kind: e.target.closest('.pad-grip') ? 'scale' : 'move', it: hit, node, again, moved: false, patch: null,
          from: p, sx: e.clientX, sy: e.clientY, w: r.width / pw, h: r.height / pw,
        };
      }
      render();
    } else {
      e.preventDefault();
      startDraw(p);
    }
    if (!press) return;
    press.pointerId = e.pointerId;
    try { ui.paper.setPointerCapture(e.pointerId); } catch (err) { /* 이미 뗀 손가락 */ }
  }
  function onMove(e) {
    if (!press || press.pointerId !== e.pointerId) return;
    if (press.kind === 'draw') {
      const batch = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      const { stroke, left, ctx } = press;
      (batch.length ? batch : [e]).forEach((ev) => {
        const p = pointOf(ev);
        if (stroke.points.length < left && addPoint(stroke.points, p.x, p.y) && ctx) drawTail(ctx, stroke, pw);
      });
      return;
    }
    if (!press.moved && Math.hypot(e.clientX - press.sx, e.clientY - press.sy) < DRAG_START) return;
    press.moved = true;
    const p = pointOf(e);
    const { it, w, h } = press;
    const dx = p.x - press.from.x;
    const dy = p.y - press.from.y;
    press.patch = press.kind === 'move' ? movedTo(it, it.x + dx, it.y + dy)
      : scaledBy(it, Math.max(0.05, ((w + dx) * w + (h + dy) * h) / (w * w + h * h))); // 대각선 방향으로 끈 만큼
    place(press.node, { ...it, ...press.patch });
  }
  function onUp(e) {
    if (!press || press.pointerId !== e.pointerId) return;
    const done = press;
    if (done.kind === 'draw') {
      press = null;
      change(withStroke(state, done.stroke));
      drawInk();
    } else if (e.type === 'pointercancel') {
      press = null;
      render(); // 제자리로
    } else if (done.moved) {
      press = null;
      const next = patchItem(state, done.it.id, done.patch);
      change(done.kind === 'move' ? raiseItem(next, done.it.id) : next);
    } else {
      done.pointerId = null; // 그냥 누름 — 이어서 오는 click이 처리
    }
  }
  function onClick(e) {
    const done = press;
    press = null;
    if (!done || !ready || busy || e.target === ui.editor) return;
    if (done.kind === 'write') {
      if (done.wasEditing) finishEdit();
      else if (done.id && item(done.id)) startEdit(done.id);
      else startNewText(done.p);
    } else if (done.kind === 'move' && done.again && done.it.type === 'text' && item(done.it.id)) {
      startEdit(done.it.id); // 고른 글을 한 번 더 누르면 고치기
    }
  }

  // ---------- 도구 줄 ----------
  function onTool(name) {
    if (!ready || busy) return;
    if (name === 'undo') { undo(); return; }
    finishEdit();
    if (name === 'photo') { ui.file.click(); return; }
    tool = name;
    selected = null;
    render();
  }
  function onOption({ act, color, size }) {
    if (!ready || busy) return;
    const id = editing ? editing.id : selected;
    if (act === 'remove') { removeItem(id); return; }
    if (act === 'edit') { startEdit(id); return; }
    if (tool === 'pen') Object.assign(pen, color ? { color } : { width: Number(size) });
    else if (tool === 'eraser') eraser.width = Number(size);
    else {
      const patch = color ? { color } : { size: Number(size) };
      Object.assign(textStyle, patch); // 다음에 쓸 글도 이 모양으로
      if (editing) { patchEditing(patch); return; }
      if (id) { change(patchItem(state, id, patch)); return; }
    }
    render();
  }

  // ---------- 장 넘기기·열고 닫기 ----------
  // n이 null이면 마지막 장부터. refresh: 다른 곳에서 고친 장을 다시 받음(새 장이었어도 이제는 서버에 있음).
  async function load(n, { refresh = false } = {}) {
    const mine = opened;
    saver.reset();
    ready = false;
    editing = null;
    selected = null;
    press = null;
    history = [];
    page = { n, rev: 0 };
    state = blankState();
    ui.editor.hidden = true;
    ui.fail.hidden = true;
    showStatus('dirty');
    render();
    drawInk();
    try {
      if (n === null) {
        const info = await fetchNotebook();
        if (mine !== opened) return;
        count = info.count;
        page.n = Math.max(1, count);
      }
      if (refresh || page.n <= count) {
        const got = await fetchNotebookPage(page.n);
        if (mine !== opened) return;
        page.rev = got.rev;
        count = got.count;
        state = { strokes: got.strokes, items: got.items };
      }
    } catch (err) {
      if (mine !== opened) return;
      ui.fail.hidden = false;
      ui.fail.querySelector('button').onclick = () => load(n, { refresh });
      return;
    }
    ready = true;
    render();
    drawInk();
  }
  // 쓰던 글을 끝내고, 올리던 사진과 저장을 기다림 — 다 저장됐으면 true.
  async function settle() {
    finishEdit();
    busy = true;
    try {
      await uploadsDone;
      return await saver.flush();
    } finally {
      busy = false;
    }
  }
  async function go(step) {
    if (!ready || busy) return;
    if (!await settle()) { notify('아직 저장이 안 돼서 이 장에 머물러요.'); return; }
    load(page.n + step);
  }
  async function close() {
    if (!el || el.hidden || busy) return;
    if (ready && !await settle() && !window.confirm('아직 저장 안 된 내용이 있어요. 그래도 닫을까요?')) return;
    saver.reset();
    opened += 1;
    el.hidden = true;
    document.body.classList.remove('modal-open');
    if (returnFocus && returnFocus.isConnected) returnFocus.focus();
  }
  function open() {
    if (!el) build();
    if (!el.hidden) return;
    opened += 1;
    returnFocus = document.activeElement;
    tool = 'pen';
    count = 0;
    el.hidden = false;
    document.body.classList.add('modal-open');
    load(null);
    layout();
    ui.close.focus();
  }

  function onKey(e) {
    if (el.hidden || e.isComposing || document.querySelector('.login-dialog:not([hidden])')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (editing) finishEdit();
      else if (selected) { selected = null; render(); } else close();
      return;
    }
    if (editing || !ready || busy || press) return; // 글 쓰는 칸 안에선 브라우저의 되돌리기·지우기 그대로
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.code === 'KeyZ') {
      e.preventDefault();
      undo();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
      e.preventDefault();
      removeItem(selected);
    }
  }

  function build() {
    el = document.createElement('div');
    el.className = 'pad';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', '공책');
    el.hidden = true;
    el.innerHTML = `
      <header class="pad-head">
        <span class="pad-status" role="status"></span>
        <div class="pad-pages">
          <button type="button" class="pad-prev" aria-label="앞 장">‹</button>
          <span class="pad-num"></span>
          <button type="button" class="pad-next" aria-label="다음 장">›</button>
        </div>
        <button type="button" class="pad-close" aria-label="닫기">×</button>
      </header>
      <div class="pad-stage">
        <div class="pad-paper">
          <div class="pad-layer"></div>
          <canvas class="pad-ink"></canvas>
          <textarea class="pad-editor" rows="1" maxlength="${MAX_TEXT}" aria-label="글" spellcheck="false" hidden></textarea>
          <p class="pad-uploading" hidden>사진 올리는 중…</p>
          <p class="pad-fail" hidden>공책을 못 불러왔어요. <button type="button">다시</button></p>
        </div>
      </div>
      <p class="pad-notice" role="alert" hidden></p>
      <div class="pad-options"></div>
      <div class="pad-tools" role="toolbar" aria-label="도구">${TOOLS.map(([key, label]) =>
    `<button type="button" data-tool="${key}"${key === 'undo' ? ' aria-label="되돌리기" title="되돌리기"' : ''}>${label}</button>`).join('')}</div>
      <input type="file" accept="image/*" multiple hidden>`;
    document.body.appendChild(el);
    const q = (s) => el.querySelector(s);
    ui = {
      status: q('.pad-status'), prev: q('.pad-prev'), next: q('.pad-next'), num: q('.pad-num'), close: q('.pad-close'),
      stage: q('.pad-stage'), paper: q('.pad-paper'), layer: q('.pad-layer'), ink: q('.pad-ink'), editor: q('.pad-editor'),
      uploading: q('.pad-uploading'), fail: q('.pad-fail'), notice: q('.pad-notice'), options: q('.pad-options'),
      tools: q('.pad-tools'), file: q('input[type="file"]'),
    };
    ui.prev.addEventListener('click', () => go(-1));
    ui.next.addEventListener('click', () => go(1));
    ui.close.addEventListener('click', close);
    ui.paper.addEventListener('pointerdown', onDown);
    ui.paper.addEventListener('pointermove', onMove);
    ui.paper.addEventListener('pointerup', onUp);
    ui.paper.addEventListener('pointercancel', onUp);
    ui.paper.addEventListener('click', onClick);
    ui.editor.addEventListener('input', () => { if (editing) patchEditing({ text: ui.editor.value }); });
    // 다른 창에 다녀오는 것만으론(포커스는 그대로 이 칸) 안 끝냄.
    ui.editor.addEventListener('blur', () => { if (document.activeElement !== ui.editor) finishEdit(); });
    // 크기·색을 눌러도 쓰던 글에서 안 나가게(폰 자판도 그대로).
    ui.options.addEventListener('mousedown', (e) => e.preventDefault());
    ui.options.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) onOption(b.dataset); });
    ui.tools.addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (b) onTool(b.dataset.tool); });
    ui.file.addEventListener('change', () => { const files = [...ui.file.files]; ui.file.value = ''; addPhotos(files); });
    el.addEventListener('dragover', (e) => e.preventDefault());
    el.addEventListener('drop', (e) => { e.preventDefault(); addPhotos(imagesIn(e.dataTransfer), pointOf(e)); });
    document.addEventListener('paste', (e) => {
      if (el.hidden) return;
      const files = imagesIn(e.clipboardData);
      if (files.length) { e.preventDefault(); addPhotos(files); }
    });
    document.addEventListener('keydown', onKey, true);
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (!el.hidden) layout(); }).observe(ui.stage);
    // 탭을 옮기거나 닫을 때 바로 저장. 페이지를 떠난 뒤엔 작은 요청만 보내지니, 큰 장이거나 저장이 막혀 있으면 떠나기 전에 물어봄.
    document.addEventListener('visibilitychange', () => { if (document.hidden && !el.hidden) saver.flush(); });
    window.addEventListener('beforeunload', (e) => {
      if (el.hidden || (!saver.pending() && !uploads)) return;
      const risky = uploads || saver.failed() || saver.saving() || !isSmall(bodyJson());
      saver.flush();
      if (risky) e.preventDefault();
    });
  }
  return { open, close };
}
