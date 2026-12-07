// 화면 위쪽의 카테고리 칩(전체/책/애니/영화/음악)과 그 아래 카드 격자를 그리는 모듈.
// "지금 어느 칩인지"만 상태로 들고, 카드를 어떻게 그리는지(뒷면의 수정·삭제·인생작 버튼 포함)는
// list/cardsView.js에 맡김.
//
// "기록을 어떻게 서버와 주고받는지"는 모르고, 건네받은 items 배열을 화면에
// 뿌리기만 함. 뒷면의 "수정"/"삭제"/인생작 별을 눌렀을 때 실제로 무슨
// 일이 일어날지는 createList를 부른 쪽(main.js)이 onEdit/onDelete/onFeature
// 콜백으로 정해줌.
import { WORK_CATS, isPrivateCat } from './records.js';
import { renderCards, deal } from './list/cardsView.js';
import { renderCompact, createCardDialog } from './list/compactViews.js';
import { renderRoom } from './list/roomView.js';
import { createNotebook } from './list/notebook.js';
import { NOTE_BOARDS, createBoardDialog, createBoardPanel, noteKind } from './list/noteBoards.js';
import { attachDragSort } from './list/dragSort.js';

// 보기 방식 — 'cards'(뒤집는 카드, 기본) · 'dense'(촘촘히) · 'list'(목록). 고른 건 이 브라우저에 기억함.
export const VIEWS = ['cards', 'dense', 'list'];
const VIEW_KEY = 'mysite:view';
function storedView() {
  try { const v = localStorage.getItem(VIEW_KEY); return VIEWS.includes(v) ? v : 'cards'; } catch (e) { return 'cards'; }
}

const EMPTY_ALL = '아직 기록이 없어요.';
const EMPTY_CAT = '아직 이 카테고리엔 기록이 없어요.';
const EMPTY_READONLY = '아직 기록이 없어요.';

// 칩 — 전체 · 책 · 애니 · 영화·시리즈 · 음악 · (자물쇠) TODO · TO BUY · WISH · Daily log(2026-12-07 사용자 설계 — ?! 칩
// 하나를 종류 넷으로 나눔, "작품만"은 뺌). "전체"는 작품만(같은 날 사용자 결정 — 전엔 ?!까지 섞음), TODO …는 카드 대신 목록(noteBoards.js).
// 남의 기록엔 ?!가 안 오니(백엔드가 뺌) 작품 칩만.
export const isBoardTab = (key) => NOTE_BOARDS.some((b) => b.key === key);
export function tabsFor(readOnly) {
  const works = [{ key: 'all', label: '전체' }, ...WORK_CATS];
  return readOnly ? works : [...works, ...NOTE_BOARDS.map((b) => ({ key: b.key, label: b.label, private: true }))];
}
export function itemsForTab(items, tab) {
  if (tab === 'all') return items.filter((i) => !isPrivateCat(i.cat));
  if (isBoardTab(tab)) return items.filter((i) => i.cat === 'note' && noteKind(i) === tab);
  return items.filter((i) => i.cat === tab);
}

// 순서를 한 번도 안 정한 기록은 무작위(2026-11-26 사용자 요청 — 날짜순 기록장이 아니라 취향을 모아 둔 방이라). 페이지를 열 때마다
// 새로 섞이고, 연 동안은 그대로(seed — 칩·보기를 바꾸거나 기록을 고쳐도 자리가 안 뒤바뀜). 이번에 연 뒤 새로 넣은
// 것(known에 없는 id)은 맨 앞에 최신순 — 방금 넣은 게 어디 갔는지 찾지 않게.
function mix(n) { // 32비트 정수 섞기(같은 입력이면 늘 같은 값)
  let x = n | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) >>> 0;
}
export function shuffleForGrid(list, seed, known = null) {
  const isNew = (it) => known && !known.has(it.id);
  return list.slice().sort((a, b) =>
    (isNew(b) ? 1 : 0) - (isNew(a) ? 1 : 0)
    || (isNew(a) ? (b.id || 0) - (a.id || 0) : mix((a.id || 0) ^ seed) - mix((b.id || 0) ^ seed))
    || (a.id || 0) - (b.id || 0));
}

// 화면에 보일 순서(카드·방 벽 같이) — 카드를 끌어 정한 순서(pos, 서버에 저장 — 구경하는 사람에게도 같음). 순서를 정한
// 뒤에 넣은 새 작품(pos 없음)은 맨 앞에 최신순. 아무것도 안 정했으면 위의 무작위.
export function arrange(list, seed, known = null) {
  const has = (it) => it.pos != null;
  if (!list.some(has)) return shuffleForGrid(list, seed, known);
  return list.slice().sort((a, b) =>
    (has(a) ? 1 : 0) - (has(b) ? 1 : 0)
    || (has(a) ? a.pos - b.pos : 0)
    || (b.id || 0) - (a.id || 0));
}
// 최신순 — 기록한 날짜가 늦은 것부터(서버 목록과 같은 순서).
export function newestFirst(list) {
  return list.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.id || 0) - (a.id || 0));
}
// 전체 순서(ids)에서 id를 빼서 beforeId 앞으로. beforeId가 null이면(보이는 것 중 맨 뒤에 놓음) afterId 바로 뒤로 —
// 카테고리 안에서 옮겨도 다른 카테고리 작품의 순서는 그대로.
export function moveInOrder(ids, id, beforeId, afterId = null) {
  const rest = ids.filter((x) => x !== id);
  const at = beforeId != null ? rest.indexOf(beforeId) : rest.indexOf(afterId) + 1;
  rest.splice(at < 0 ? rest.length : at, 0, id);
  return rest;
}

// 격자 맨 앞의 "+"(2026-11-26 사용자 제안 — 위 줄 버튼을 못 찾는 사람이 많고, "아직 안 채운 카드"처럼 보이게). 보기마다
// 모양만 다름: 카드 = 점선 빈 카드, 촘촘히 = 맨 앞 작은 점선 칸, 목록 = 맨 위 점선 줄. 내 기록이 비어 있어도 안내 글 대신
// 이것만. 전체는 "+ 작품", 카테고리는 "+ 책"처럼(TODO …는 목록 안에 추가 칸이 따로 있음). 누르면 새 기록 창(onAdd).
export function addCardLabel(tab) {
  const cat = WORK_CATS.find((c) => c.key === tab);
  return cat ? cat.label : '작품';
}
function addCardEl(tab, onAdd, view) {
  const slot = document.createElement('div');
  slot.className = `add-slot add-${view}` + (view === 'cards' ? ' slot' : '');
  slot.innerHTML = `<div class="add-card"><button type="button" data-add="${tab}"><span class="plus" aria-hidden="true">+</span><span class="add-label">${addCardLabel(tab)}</span></button></div>`;
  slot.querySelector('[data-add]').addEventListener('click', () => onAdd(tab));
  return slot;
}

// onAdd(cat): 맨 앞 "+"의 작품 기록 — 새 기록 창을 엶.
// onSaveNote(it, parts) → Promise: ?! 고치기.
// onOrder(ids): 카드를 끌어 순서를 바꾸면 — 작품 전부의 id를 새 순서대로.
// onNoteKind(it, kind)·onNoteDone(it, done)·onNoteAdd(kind, parts)·onSaveNote(it, parts)·onDelete(id): 옷장 문 ?! 게시판의 큰 목록
// (list/noteBoards.js) — 내 기록만.
export function createList({ onEdit, onDelete, onFeature, onListen, onLike, onTabChange, onAdd, onSaveNote, onNoteKind, onNoteDone, onNoteAdd, onOrder, readOnly, initialTab, initialView }) {
  const tabsEl = document.getElementById('tabs');
  const listEl = document.getElementById('list');

  const tabs = tabsFor(readOnly);
  const firstTab = initialTab === 'note' ? 'log' : initialTab; // 예전 ?! 칩 주소(?cat=note)
  let activeTab = tabs.some((c) => c.key === firstTab) ? firstTab : 'all';
  let currentItems = [];
  let shownIds = null; // 지금 격자에 있는 카드 id — 다시 그릴 때 새로 생긴 카드만 나눠주려고
  const seed = Math.floor(Math.random() * 0x7fffffff); // 카드 순서 섞기(shuffleForGrid) — 페이지를 열 때마다 새로
  let knownIds = null; // 처음 받은 기록의 id들 — 그 뒤에 넣은 건 맨 앞에
  // initialView: 'room'(내 방) 또는 'cards'(카테고리) — main.js. 안 주면 마지막으로 고른 카드·촘촘히·목록.
  let view = initialView === 'room' || initialView === 'cards' ? initialView : storedView();
  // 내 방은 화면 크기에 맞춰 그려서, 창 크기가 바뀌면 다시(한 프레임에 한 번).
  let resizeFrame = 0;
  window.addEventListener('resize', () => {
    if (view !== 'room') return;
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => renderBody());
  });
  // 내 방 책상 위 공책 → ?! 모음(날짜 + 내용), 유튜브는 작은 플레이어로.
  const notebook = createNotebook({ onListen });
  // 옷장 문 게시판을 누르면 뜨는 큰 목록(TODO · TO BUY · WISH · Daily log).
  const boardActions = {
    toggle: (it) => onNoteDone(it, !it.done),
    setKind: (it, kind) => onNoteKind(it, kind),
    add: (kind, parts) => onNoteAdd(kind, parts),
    edit: (it, parts) => onSaveNote(it, parts),
    remove: (it) => onDelete(it.id),
    listen: onListen,
  };
  const boardDialog = createBoardDialog(boardActions);
  // 위 줄의 TODO … Daily log를 누르면 카드 격자 자리에 같은 목록.
  const boardPanel = createBoardPanel(boardActions);
  boardPanel.el.classList.add('bd-inline');
  const allNotes = () => currentItems.filter((it) => it.cat === 'note');
  // 내 방 옷장 문의 칸을 누르면 그 종류의 큰 목록(남의 방엔 없음).
  const onBoard = readOnly || !onNoteAdd ? null : (key) => boardDialog.open(key, allNotes());
  const cardDialog = createCardDialog({ onEdit, onDelete, onFeature, onListen, onLike, onSaveNote, readOnly });
  // 카드 위의 내 순서 · 최신순 — 열 때마다 내 순서부터(방 벽은 늘 내 순서). 최신순으로 보는 동안엔 끌기를 끔.
  const sortEl = document.getElementById('cardSort');
  let sort = 'mine';
  if (sortEl) {
    if (readOnly) sortEl.querySelector('[data-sort="mine"]').textContent = '기본 순서'; // 남의 기록 — 그 사람이 정한 순서
    sortEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sort]');
      if (!btn || btn.dataset.sort === sort) return;
      sort = btn.dataset.sort;
      sortEl.querySelectorAll('[data-sort]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      renderBody({ animate: false });
    });
  }

  // 카드를 끌어 순서 바꾸기(내 기록의 카드 보기) — 화면은 이미 옮겨져 있어서 순서 값만 맞추고 저장은 밖에서.
  if (!readOnly && onOrder) {
    attachDragSort(listEl, {
      enabled: () => view === 'cards' && sort === 'mine' && !isBoardTab(activeTab),
      onDrop: (id, beforeId) => {
        const works = arrange(itemsForTab(currentItems, 'all'), seed, knownIds);
        const shown = itemsForTab(works, activeTab).filter((it) => it.id !== id);
        const ids = moveInOrder(works.map((it) => it.id), id, beforeId, shown.length ? shown[shown.length - 1].id : null);
        const at = new Map(ids.map((x, i) => [x, i]));
        works.forEach((it) => { it.pos = at.get(it.id); });
        onOrder(ids);
      },
    });
  }

  // 칩 바꾸기 — 이 페이지의 칩을 누르거나, 상단 메뉴의 책·애니·영화·음악을 눌렀을 때
  // (main.js가 페이지를 다시 불러오지 않고 이걸 부름).
  // 내 방에서 누르면(지금 칩이어도) 카드 보기로 — 방은 칩과 따로라서(사용자 요청).
  function selectTab(key) {
    if (!tabs.some((c) => c.key === key)) return;
    const leavingRoom = view === 'room';
    if (activeTab === key && !leavingRoom) return;
    if (leavingRoom) view = 'cards';
    activeTab = key;
    // 새로고침하거나 주소를 공유해도 같은 칩이 열리게 주소에도 남김.
    const url = new URL(location.href);
    url.searchParams.set('cat', key); // 전체도 남김 — cat이 없으면 내 방(main.js)
    history.replaceState(null, '', url);
    renderTabs();
    // 칩을 바꿀 땐 덱에서 나눠주는 효과 없이 바로(사용자 요청) — 처음 열 때·새로 넣은 카드만 날아옴.
    renderBody({ dealAll: true, animate: false });
    if (onTabChange) onTabChange(key);
  }

  function renderTabs() {
    const scrolled = tabsEl.scrollLeft;
    tabsEl.innerHTML = '';
    let locked = null; // 나만 보는 칩 묶음(자물쇠 + TODO … Daily log)
    tabs.forEach((t) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.dataset.cat = t.key;
      // 나만 보는 칩들은 옅은 회색 한 묶음으로, 맨 앞에 자물쇠 하나(css/cards.css의 .chips-private).
      if (t.private && !locked) {
        locked = document.createElement('span');
        locked.className = 'chips-private';
        locked.innerHTML = '<span class="chip-lock" role="img" aria-label="나만 볼 수 있어요" title="나만 볼 수 있어요"></span>';
        tabsEl.appendChild(locked);
      }
      // 내 방에선 어느 칩도 안 눌린 모양(방은 칩과 따로 — 모든 작품을 보여 줌).
      const on = view !== 'room' && t.key === activeTab;
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = t.label;
      // 지금 칩에만 그 칩의 기록 개수(renderBody가 채움).
      if (on) btn.insertAdjacentHTML('beforeend', '<span class="chip-count" aria-hidden="true"></span>');
      btn.addEventListener('click', () => selectTab(t.key));
      (t.private ? locked : tabsEl).appendChild(btn);
    });
    // 폰에선 칩이 옆으로 밀림 — 다시 그려도 밀어 둔 자리 그대로, 고른 칩이 가려져 있으면 보이게.
    tabsEl.scrollLeft = scrolled;
    const onEl = tabsEl.querySelector('.chip[aria-pressed="true"]');
    if (onEl) {
      const box = tabsEl.getBoundingClientRect();
      const r = onEl.getBoundingClientRect();
      if (r.left < box.left + 24) tabsEl.scrollLeft -= box.left + 24 - r.left;
      else if (r.right > box.right - 24) tabsEl.scrollLeft += r.right - box.right + 24;
    }
    tabsEl.dispatchEvent(new Event('scroll')); // 양 끝 흐림 다시 계산(roomNav.js의 trackNavScroll)
  }

  // dealAll: 카드 전부를 덱에서 나눠줌(처음 열 때·칩을 바꿀 때). 아니면(추가/수정 뒤
  // 다시 그릴 때) 새로 생긴 카드만.
  function renderBody({ dealAll = false, animate = true } = {}) {
    const shown = itemsForTab(currentItems, activeTab);
    const list = sort === 'date' ? newestFirst(shown) : arrange(shown, seed, knownIds);
    const emptyText = readOnly ? EMPTY_READONLY
      : activeTab === 'all' ? EMPTY_ALL : EMPTY_CAT;
    const onBoardTab = view !== 'room' && isBoardTab(activeTab);
    listEl.dataset.view = onBoardTab ? 'board' : view;
    if (sortEl) sortEl.hidden = view === 'room' || onBoardTab || list.length < 2;
    // 내 방은 칩과 따로 — 어느 칩이었든 모든 작품(책·애니·영화, roomView.js가 음악·?!를 뺌)을 벽에.
    if (view === 'room') {
      renderRoom(listEl, arrange(currentItems, seed, knownIds), {
        onOpen: (it, order) => cardDialog.open(it, { front: true, list: order }),
        // 책상 위 공책 = Daily log로 가는 또 다른 입구(사용자 결정) — 그 종류만.
        onNotebook: (notes) => notebook.open(notes.filter((n) => noteKind(n) === 'log')),
        onBoard,
      });
      shownIds = null; // 방에서 나올 땐 카드를 처음부터 나눠줌
      return;
    }
    const countEl = tabsEl.querySelector('.chip-count');
    // 개수는 바로 최종 숫자(1부터 세며 올라가던 효과는 사용자 요청으로 뺌).
    if (countEl) countEl.textContent = String(list.length);
    // TODO … Daily log — 카드 대신 목록. 이미 보던 목록이면(체크·저장 뒤) 쓰던 추가 칸은 두고 줄만 새로.
    if (onBoardTab) {
      if (boardPanel.el.parentNode === listEl && boardPanel.key() === activeTab) boardPanel.update(allNotes());
      else { listEl.replaceChildren(boardPanel.el); boardPanel.show(activeTab, allNotes()); }
      shownIds = null;
      return;
    }
    // 촘촘히·목록은 덱에서 나눠주는 효과 없이 바로(수백 개를 한눈에 보는 게 목적이라).
    const slots = view === 'cards'
      ? renderCards(listEl, list, { onEdit, onDelete, onFeature, readOnly, onListen, onLike, onSaveNote, emptyText, onExpand: cardDialog.open })
      : (renderCompact(listEl, list, { view, emptyText, onOpen: cardDialog.open }), []);
    // 내 기록이면 격자 맨 앞에 "+"(addCardEl) — 비어 있어도 안내 글 대신 이것만(사용자 요청).
    if (!readOnly && onAdd) {
      const emptyEl = listEl.querySelector('.empty');
      if (emptyEl) emptyEl.remove();
      listEl.prepend(addCardEl(activeTab, onAdd, view));
    }
    const before = shownIds;
    shownIds = new Set(list.map((i) => i.id));
    if (animate) deal(dealAll || !before ? slots : slots.filter((s) => !before.has(Number(s.dataset.id)) && !before.has(s.dataset.id)));
  }

  return {
    // 보기 방식 바꾸기(위 줄의 전환 버튼) — 다시 그리고 기억함.
    view: () => view,
    // 'room'(내 방)은 기억하지 않음 — 첫 화면은 늘 카드 쪽(사용자: "메인은 아직 카드 보기").
    setView(next) {
      if (!(VIEWS.includes(next) || next === 'room') || next === view) return;
      view = next;
      if (view !== 'room') {
        try { localStorage.setItem(VIEW_KEY, view); } catch (e) { /* 기억 못 해도 지금은 바뀜 */ }
      }
      renderTabs(); // 방에선 칩이 안 눌린 모양, 나오면 다시
      renderBody({ dealAll: true });
    },
    // 지금 보고 있는 칩('all' · 카테고리 · 'todo' …) — 위 줄 "+"의 기본 카테고리로 씀.
    activeTab: () => activeTab,
    // 위 줄 "+" — TODO …를 보는 중이면 그 목록의 추가 칸을 엶.
    openBoardAdd: () => boardPanel.openAdd(),
    selectTab,
    // 새로 받아온 items 배열로 칩+목록을 다시 그림. 서버에서 기록을
    // 새로 불러올 때마다(로드/추가/수정/삭제 후) main.js가 이 함수를 부름.
    render(items) {
      currentItems = items;
      if (!knownIds) knownIds = new Set(items.map((i) => i.id)); // 처음 받은 기록 — 그 뒤에 생긴 건 맨 앞
      renderTabs();
      renderBody();
      boardDialog.update(allNotes()); // 큰 목록이 열려 있으면(체크·추가 뒤) 새 데이터로
    },
  };
}
