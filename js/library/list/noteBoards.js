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

// 글 속 주소를 누를 수 있게(2026-12-07 — 크롬 확장 프로그램이 글 끝에 페이지 주소를 붙여 저장함, extension/note.js).
// 긴 주소는 목록을 다 차지해서 앞부분만 보이고, 저장된 글은 그대로.
const LINK = /https?:\/\/[^\s<>"']+/g;
export function linkedHtml(text) {
  let html = '';
  let at = 0;
  for (const m of text.matchAll(LINK)) {
    const shown = m[0].replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    html += `${escapeHtml(text.slice(at, m.index))}<a class="bd-link" href="${escapeAttr(m[0])}" target="_blank" rel="noopener noreferrer">${escapeHtml(shown.length > 40 ? `${shown.slice(0, 39)}…` : shown)}</a>`;
    at = m.index + m[0].length;
  }
  return html + escapeHtml(text.slice(at));
}

// 옷장 문(roomView.js의 boxHtml side 면)에 넣을 네 칸 — 칸마다 종류 이름만 크게(사용자 요청 — 기운 면이라 목록 글씨는
// 어차피 잘 안 보여서). 내용은 누르면 뜨는 큰 목록에서.
export function wardrobeDoorHtml(notes) {
  return `<div class="rv-door" role="group" aria-label="기록 목록">${NOTE_BOARDS.map((b) =>
    `<button type="button" class="rv-door-panel" data-board="${b.key}" aria-label="${b.label} ${notesForBoard(notes, b.key).length}개 보기"><span class="rv-door-title">${b.label}</span></button>`,
  ).join('')}</div>`;
}

// ---- 목록 본체 — 맨 위 추가 칸(글·사진), 줄마다 체크·종류 바꾸기·수정·삭제. 위 줄의 TODO … Daily log 화면(list.js)과
// 옷장 문을 누르면 뜨는 창(createBoardDialog)이 같이 씀 ----
// on: { toggle(it), setKind(it, kind), add(kind, parts) → Promise, edit(it, parts) → Promise, remove(it), listen(it) }.
// 추가 칸과 수정은 카드 화면과 같은 입력 칸(quickNote.js의 mountNoteEditor) — 글과 사진(붙여넣기·끌어다 놓기·"사진"
// 버튼)·유튜브 링크가 한 기록으로 같이 들어감(사용자 요청 — 처음엔 사진 버튼·미리보기가 추가 칸 밖에 따로 있었음).
// → { el, key(), show(key, notes) — 추가 칸을 접고 새로, setKey(key) — 추가 칸은 그대로, update(notes), openAdd() }
export function createBoardPanel(on) {
  const el = document.createElement('div');
  el.className = 'bd-paper';
  el.innerHTML = '<div class="bd-add"></div><ul class="bd-list"></ul>';
  const addBox = el.querySelector('.bd-add');
  let key = 'todo';
  let notes = [];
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
          ${it.memo && it.memo !== it.title ? `<p class="${it.title ? 'bd-memo' : 'bd-text'}">${linkedHtml(it.memo)}</p>` : ''}
          ${it.photo_url ? `<img class="bd-photo" src="${escapeAttr(photoSrc(it.photo_url))}" alt="" loading="lazy" crossorigin="anonymous">` : ''}
          ${it.listen_url ? `<button type="button" class="nb-video" data-listen aria-label="영상 보기">${thumb ? `<img src="${escapeAttr(thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<span class="nb-play">▶</span></button>` : ''}
          <div class="bd-foot">
            <time class="bd-date">${escapeHtml(noteWhen(it))}</time>
            <select class="bd-kind" data-kind aria-label="종류 바꾸기" title="종류 바꾸기">${kinds}</select>
            <button type="button" class="bd-del" data-edit>수정</button>
            <button type="button" class="bd-del" data-del>삭제</button>
          </div>
        </div>
      </li>`;
  };
  const paint = () => {
    const board = boardOf(key);
    // 추가 칸은 접혀 있음 — 종류를 바꾸면 버튼 글자만, 이미 열려 있으면 안내 글만 그 종류로.
    const openBtn = addBox.querySelector('.bd-add-open');
    if (openBtn) openBtn.textContent = `+ ${board.add} 추가`;
    const hint = addBox.querySelector('.note-editor-hint');
    if (hint) hint.textContent = `${board.add} 추가 · Ctrl+Enter 저장`;
    const list = notesForBoard(notes, key);
    el.querySelector('.bd-list').innerHTML = list.length ? list.map(rowHtml).join('') : `<li class="bd-empty">${board.empty}</li>`;
  };
  // 맨 위 추가 — 평소엔 "+ 할 일 추가" 버튼만(입력 칸이 늘 떠 있으면 어수선해서, 사용자 요청), 누르면 입력 칸.
  // 저장하거나 취소하면 다시 버튼으로.
  function collapseAdd() {
    addBox.innerHTML = `<button type="button" class="back-btn ghost bd-add-open">+ ${boardOf(key).add} 추가</button>`;
    addBox.querySelector('.bd-add-open').addEventListener('click', openAdd);
  }
  function openAdd() {
    if (addBox.querySelector('.note-editor')) return; // 이미 쓰는 중이면 쓰던 글을 그대로 둠
    mountNoteEditor(addBox, {
      hint: `${boardOf(key).add} 추가 · Ctrl+Enter 저장`,
      onSave: (parts) => Promise.resolve(on.add(key, parts)).then(() => collapseAdd()),
      onCancel: () => collapseAdd(),
    });
  }
  const itemAt = (target) => {
    const row = target.closest('.bd-row');
    return row && notes.find((n) => String(n.id) === row.dataset.id);
  };
  el.addEventListener('click', (e) => {
    const it = itemAt(e.target);
    if (!it) return;
    if (e.target.closest('[data-done]')) on.toggle(it);
    else if (e.target.closest('[data-listen]') && on.listen) on.listen(it);
    else if (e.target.closest('[data-edit]')) {
      const row = e.target.closest('.bd-row');
      row.classList.add('editing'); // 체크 칸도 숨김(css) — 고치는 중에 누르면 쓰던 글이 날아가서
      mountNoteEditor(row.querySelector('.bd-body'), {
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
    // 화면에 펼친 목록은 긴 글을 두 줄로 줄여 보여 줌(css/room.css의 .bd-inline) — 글을 누르면 펼치고 접기. 글자를 긁는 중이면 그대로.
    else if (!e.target.closest('a') && e.target.closest('.bd-text, .bd-memo') && !String(window.getSelection() || '')) e.target.closest('.bd-row').classList.toggle('open');
  });
  el.addEventListener('change', (e) => {
    const sel = e.target.closest('[data-kind]');
    const it = sel && itemAt(sel);
    if (it && sel.value !== noteKind(it)) on.setKind(it, sel.value);
  });
  return {
    el,
    key: () => key,
    show(k, list) { key = boardOf(k).key; notes = list; collapseAdd(); paint(); },
    setKey(k) { key = boardOf(k).key; paint(); },
    update(list) { notes = list; paint(); },
    openAdd,
  };
}

// ---- 큰 목록 창 — 위에 탭 넷(TODO · TO BUY · WISH · Daily log), 아래는 목록 본체 ----
// → { open(key, notes), update(notes) — 데이터가 다시 오면 열려 있을 때만 다시 그림, close }
export function createBoardDialog(on) {
  let el = null;
  let panel = null;
  let notes = [];
  let returnFocus = null;
  const isOpen = () => el && !el.hidden;
  const close = () => {
    if (!isOpen()) return;
    el.hidden = true;
    document.body.classList.remove('modal-open');
    if (returnFocus && returnFocus.focus) returnFocus.focus();
  };
  const paintTabs = () => el.querySelectorAll('.bd-tab').forEach((t) => {
    t.setAttribute('aria-selected', String(t.dataset.tab === panel.key()));
    t.querySelector('.rv-board-count').textContent = notesForBoard(notes, t.dataset.tab).length;
  });
  const build = () => {
    el = document.createElement('div');
    el.className = 'board-dialog';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', '기록 목록');
    el.hidden = true;
    panel = createBoardPanel(on);
    panel.el.insertAdjacentHTML('afterbegin', `
      <header class="bd-head">
        <div class="bd-tabs" role="tablist">${NOTE_BOARDS.map((b) => `<button type="button" class="bd-tab" role="tab" data-tab="${b.key}">${b.label}<span class="rv-board-count"></span></button>`).join('')}</div>
        <button type="button" class="nb-close" aria-label="닫기">×</button>
      </header>`);
    el.appendChild(panel.el);
    document.body.appendChild(el);
    el.querySelector('.nb-close').addEventListener('click', close);
    const pressedOut = trackBackdropPress(el);
    el.addEventListener('click', (e) => {
      if (e.target === el) { if (pressedOut()) close(); return; }
      const tab = e.target.closest('.bd-tab');
      if (tab) { panel.setKey(tab.dataset.tab); paintTabs(); }
    });
    // Esc는 창 닫기 — 줄을 고치는 중이면 그 입력 칸의 취소만(창은 그대로).
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.target.closest('.note-editor')) close(); });
  };
  function open(k, list) {
    if (!el) build();
    notes = list;
    returnFocus = document.activeElement;
    el.hidden = false;
    document.body.classList.add('modal-open');
    panel.show(k, list);
    paintTabs();
    el.querySelector('.bd-tab[aria-selected="true"]').focus();
  }
  function update(list) {
    notes = list;
    if (isOpen()) { panel.update(list); paintTabs(); }
  }
  return { open, update, close };
}
