// 방 옷장 문의 기록(?!) 게시판(2026-12-03 사용자 설계) — 처음엔 방 바깥 네 귀퉁이에 붙였다가 사용자가 "별로, 옷장 문에
// 4개 다 보이게"로 바꿈. 옷장 문(방 안쪽을 보는 면)을 네 칸으로 나눠 TODO · TO BUY · WISH · Daily log를 몇 줄씩 보이고,
// 칸을 누르면 큰 목록 창(createBoardDialog). TODO·TO BUY·WISH는 체크(했음·샀음·이룸 — 지우지 않고 표시만, 큰 목록에서).
// 종류는 서버의 AI가 정하고(백엔드 app/classify.py), 안 정해졌으면(NULL) Daily log. 틀리면 큰 목록에서 바꿈.
// 주인만 — ?!는 주인한테만 오고, 남의 방 옷장은 그냥 닫힌 문(list.js·roomView.js).
import { escapeHtml, escapeAttr, trackBackdropPress } from '../../shared/dom.js';
import { photoSrc } from '../../shared/photoSrc.js';
import { youtubeThumb } from '../noteText.js';
import { noteWhen, notesNewestFirst } from './notebook.js';
import { mountNoteEditor } from '../quickNote.js';

export const NOTE_BOARDS = [
  { key: 'todo', label: 'TODO', corner: 'tl', check: true, add: '할 일', empty: '할 일을 적어 보세요' },
  { key: 'buy', label: 'TO BUY', corner: 'tr', check: true, add: '살 것', empty: '살 것을 적어 보세요' },
  { key: 'wish', label: 'WISH', corner: 'bl', check: true, add: '바라는 것', empty: '바라는 것을 적어 보세요' },
  { key: 'log', label: 'Daily log', corner: 'br', check: false, add: '오늘의 기록', empty: '오늘 있었던 일을 적어 보세요' },
];
const boardOf = (key) => NOTE_BOARDS.find((b) => b.key === key) || NOTE_BOARDS[3];

// 이 기록의 종류 — 아직 안 정했거나 모르는 값이면 Daily log.
export const noteKind = (it) => (NOTE_BOARDS.some((b) => b.key === it.kind) ? it.kind : 'log');

// 한 게시판의 기록 — 최신순, 체크하는 게시판은 안 한 것 먼저(한 것은 아래로).
export function notesForBoard(notes, key) {
  const list = notesNewestFirst(notes.filter((n) => noteKind(n) === key));
  return boardOf(key).check ? [...list.filter((n) => !n.done), ...list.filter((n) => n.done)] : list;
}

// 한 줄 요약 — 글이면 첫 줄, 없으면 사진·영상.
export function noteLine(it) {
  const text = (it.memo || '').trim().split('\n')[0];
  if (text) return text;
  if (it.photo_url) return '사진';
  if (it.listen_url) return '영상';
  return '';
}

// 옷장 문(roomView.js의 boxHtml side 면)에 넣을 네 칸 — 칸마다 종류 이름만 크게(사용자 요청 — 기운 면이라 목록 글씨는
// 어차피 잘 안 보여서). 내용은 누르면 뜨는 큰 목록에서.
export function wardrobeDoorHtml(notes) {
  return `<div class="rv-door" role="group" aria-label="기록 목록">${NOTE_BOARDS.map((b) =>
    `<button type="button" class="rv-door-panel" data-board="${b.key}" aria-label="${b.label} ${notesForBoard(notes, b.key).length}개 보기"><span class="rv-door-title">${b.label}</span></button>`,
  ).join('')}</div>`;
}

// ---- 큰 목록 창 — 탭 넷(TODO · TO BUY · WISH · Daily log), 맨 위 추가 칸(글·사진), 줄마다 체크·종류 바꾸기·수정·삭제 ----
// on: { toggle(it), setKind(it, kind), add(kind, parts) → Promise, edit(it, parts) → Promise, remove(it), listen(it) }.
// 추가 칸과 수정은 편집 화면과 같은 입력 칸(quickNote.js의 mountNoteEditor) — 글과 사진(붙여넣기·끌어다 놓기·"사진"
// 버튼)·유튜브 링크가 한 기록으로 같이 들어감(사용자 요청 — 처음엔 사진 버튼·미리보기가 추가 칸 밖에 따로 있었음).
// → { open(key, notes, { focusAdd }), update(notes) — 데이터가 다시 오면 열려 있을 때만 다시 그림, close }
export function createBoardDialog(on) {
  let el = null;
  let key = 'todo';
  let notes = [];
  let returnFocus = null;
  const isOpen = () => el && !el.hidden;
  const close = () => {
    if (!isOpen()) return;
    el.hidden = true;
    document.body.classList.remove('modal-open');
    if (returnFocus && returnFocus.focus) returnFocus.focus();
  };
  const rowHtml = (it) => {
    const board = boardOf(noteKind(it));
    const thumb = youtubeThumb(it.listen_url);
    const kinds = NOTE_BOARDS.map((b) => `<option value="${b.key}"${b.key === board.key ? ' selected' : ''}>${b.label}</option>`).join('');
    return `
      <li class="bd-row${it.done ? ' done' : ''}" data-id="${escapeAttr(String(it.id))}">
        ${board.check ? `<button type="button" class="rv-check" data-done aria-pressed="${!!it.done}" aria-label="${it.done ? '체크 풀기' : '체크'}">${it.done ? '✓' : ''}</button>` : ''}
        <div class="bd-body">
          ${it.title ? `<p class="bd-text">${escapeHtml(it.title)}</p>` : ''}
          ${/* AI가 핵심만 제목으로 뽑았으면 원래 문장은 그 아래 작게(세부 — 용량·조건 등이 남게) */ ''}
          ${it.memo && it.memo !== it.title ? `<p class="${it.title ? 'bd-memo' : 'bd-text'}">${escapeHtml(it.memo)}</p>` : ''}
          ${it.photo_url ? `<img class="bd-photo" src="${escapeAttr(photoSrc(it.photo_url))}" alt="" loading="lazy" crossorigin="anonymous">` : ''}
          ${it.listen_url ? `<button type="button" class="nb-video" data-listen aria-label="영상 보기">${thumb ? `<img src="${escapeAttr(thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<span class="nb-play">▶</span></button>` : ''}
          <time class="bd-date">${escapeHtml(noteWhen(it))}</time>
        </div>
        <div class="bd-side">
          <select class="bd-kind" data-kind aria-label="종류 바꾸기" title="종류 바꾸기">${kinds}</select>
          <button type="button" class="bd-del" data-edit>수정</button>
          <button type="button" class="bd-del" data-del>삭제</button>
        </div>
      </li>`;
  };
  const paint = () => {
    const board = boardOf(key);
    el.querySelectorAll('.bd-tab').forEach((t) => {
      t.setAttribute('aria-selected', String(t.dataset.tab === key));
      t.querySelector('.rv-board-count').textContent = notesForBoard(notes, t.dataset.tab).length;
    });
    // 추가 칸은 접혀 있음 — 탭을 바꾸면 버튼 글자만, 이미 열려 있으면 안내 글만 그 종류로.
    const openBtn = el.querySelector('.bd-add-open');
    if (openBtn) openBtn.textContent = `+ ${board.add} 추가`;
    const hint = el.querySelector('.bd-add .note-editor-hint');
    if (hint) hint.textContent = `${board.add} 추가 · Ctrl+Enter 저장`;
    const list = notesForBoard(notes, key);
    el.querySelector('.bd-list').innerHTML = list.length ? list.map(rowHtml).join('') : `<li class="bd-empty">${board.empty}</li>`;
  };
  const build = () => {
    el = document.createElement('div');
    el.className = 'board-dialog';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', '기록 목록');
    el.hidden = true;
    el.innerHTML = `
      <div class="bd-paper">
        <header class="bd-head">
          <div class="bd-tabs" role="tablist">${NOTE_BOARDS.map((b) => `<button type="button" class="bd-tab" role="tab" data-tab="${b.key}">${b.label}<span class="rv-board-count"></span></button>`).join('')}</div>
          <button type="button" class="nb-close" aria-label="닫기">×</button>
        </header>
        <div class="bd-add"></div>
        <ul class="bd-list"></ul>
      </div>`;
    document.body.appendChild(el);
    el.querySelector('.nb-close').addEventListener('click', close);
    const pressedOut = trackBackdropPress(el);
    el.addEventListener('click', (e) => {
      if (e.target === el) { if (pressedOut()) close(); return; }
      const tab = e.target.closest('.bd-tab');
      if (tab) { key = tab.dataset.tab; paint(); return; }
      const row = e.target.closest('.bd-row');
      const it = row && notes.find((n) => String(n.id) === row.dataset.id);
      if (!it) return;
      if (e.target.closest('[data-done]')) on.toggle(it);
      else if (e.target.closest('[data-listen]') && on.listen) on.listen(it);
      else if (e.target.closest('[data-edit]')) {
        row.classList.add('editing');
        const body = row.querySelector('.bd-body');
        row.querySelectorAll('.rv-check, .bd-side').forEach((x) => { x.hidden = true; });
        mountNoteEditor(body, {
          item: it,
          hint: 'Ctrl+Enter 저장',
          onSave: (parts) => Promise.resolve(on.edit(it, parts)),
          onCancel: () => paint(),
        });
      } else if (e.target.closest('[data-del]')) {
        // 바로 지우지 않고 그 자리에서 한 번 더 물음.
        e.target.closest('[data-del]').outerHTML = '<span class="bd-confirm">삭제할까요? <button type="button" class="bd-del yes" data-del-yes>삭제</button><button type="button" class="bd-del" data-del-no>취소</button></span>';
      } else if (e.target.closest('[data-del-yes]')) on.remove(it);
      else if (e.target.closest('[data-del-no]')) paint();
    });
    el.addEventListener('change', (e) => {
      const sel = e.target.closest('[data-kind]');
      const row = sel && sel.closest('.bd-row');
      const it = row && notes.find((n) => String(n.id) === row.dataset.id);
      if (it && sel.value !== noteKind(it)) on.setKind(it, sel.value);
    });
    // Esc는 창 닫기 — 줄을 고치는 중이면 그 입력 칸의 취소만(창은 그대로).
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.target.closest('.note-editor')) close(); });
  };
  // 맨 위 추가 — 평소엔 "+ 할 일 추가" 버튼만(입력 칸이 늘 떠 있으면 어수선해서, 사용자 요청), 누르면 입력 칸.
  // 저장하거나 취소하면 다시 버튼으로.
  function collapseAdd() {
    const box = el.querySelector('.bd-add');
    box.innerHTML = `<button type="button" class="back-btn ghost bd-add-open">+ ${boardOf(key).add} 추가</button>`;
    box.querySelector('.bd-add-open').addEventListener('click', expandAdd);
  }
  function expandAdd() {
    mountNoteEditor(el.querySelector('.bd-add'), {
      hint: `${boardOf(key).add} 추가 · Ctrl+Enter 저장`,
      onSave: (parts) => Promise.resolve(on.add(key, parts)).then(() => collapseAdd()),
      onCancel: () => collapseAdd(),
    });
  }
  function open(k, list, { focusAdd = false } = {}) {
    if (!el) build();
    key = boardOf(k).key;
    notes = list;
    returnFocus = document.activeElement;
    el.hidden = false;
    document.body.classList.add('modal-open');
    collapseAdd();
    paint();
    if (focusAdd) expandAdd(); else el.querySelector('.bd-tab[aria-selected="true"]').focus();
  }
  function update(list) {
    notes = list;
    if (isOpen()) paint();
  }
  return { open, update, close };
}
