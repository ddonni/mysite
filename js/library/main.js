// 첫 화면(index.html — 기록 카드)의 시작점. list.js(카드 격자)와 modal.js(추가/수정 창),
// welcome.js(처음 온 사람 안내)를 만들어서 서로 연결하고, 첫 목록을 불러옴.
// (예전엔 첫 화면이 3D 방이었고 이 화면은 library.html "기록 보관소"였음 — library.html은
// 이제 쿼리를 들고 여기로 넘어오기만 함.)
import { fetchRecords, deleteRecord, setFeatured, setRoom, setActor, likeRecord, setNoteKind, setNoteDone, saveOrder, setOnOwnerLost, failAlert, WORK_CATS } from './records.js';
import { createList, isBoardTab } from './list.js';
import { createModal } from './modal.js';
import { saveNote } from './quickNote.js';
import { initWelcome } from './welcome.js';
import { initProfileHeader } from './profileHeader.js';
import { initSocial } from './social.js';
import { initRoomNav } from '../shared/roomNav.js';
import { displayTitle, featureLabel, withEunNeun, withEulReul } from './list/itemFormat.js';
import { watchForSlow, SLOW_MESSAGE } from '../shared/slow.js';
import { getPlayer } from '../shared/youtube.js';
import { API_BASE, DEVELOPER_ROOM_CODE } from '../shared/config.js';
import { forgetMyRoom, roomLink } from '../shared/room.js';
import { initGoogleAuth } from '../shared/googleAuth.js';

// 남의 방을 구경하는 사람의 "내 방으로" 버튼 문구 — 내 방이 비었으면 "만들기"(방은 이
// 페이지를 연 순간 이미 만들어져 있고, 이 링크는 거기로 이동만 함), 모르면 "돌아가기".
export function myRoomLabel(empty) {
  return empty === true ? '나도 내 기록 만들기' : '내 방으로';
}

// 서버에서 기록을 다시 불러와 목록을 새로 그림. 추가/수정/삭제가 성공한
// 뒤에는 항상 이 함수를 불러서 화면을 최신 상태로 맞춤. 처음 불러올 때는
// index.html이 넣어둔 "불러오는 중…" placeholder가 그대로 보이다가,
// 3초가 지나도 안 끝나면(연결이 느린 경우) 안내를 바꿔줌 — list.render가
// 끝내 그 자리를 덮어쓰므로 별도로 치울 필요는 없음.
function reload() {
  const listEl = document.getElementById('list');
  const isPlaceholder = () => listEl.children.length === 1 && listEl.firstElementChild.classList.contains('empty');
  const stopWatch = watchForSlow(() => {
    if (isPlaceholder()) listEl.firstElementChild.textContent = SLOW_MESSAGE;
  });
  return fetchRecords()
    .then((items) => { stopWatch(); currentItems = items; list.render(items); return items; })
    .catch(() => {
      stopWatch();
      // list.render()가 실행되기 전(=최초 로딩)에만 이 자리를 대신 채움 —
      // 이미 목록이 그려진 뒤라면(새로고침 실패) 있던 목록을 그대로 둠.
      if (isPlaceholder()) listEl.firstElementChild.textContent = '기록을 불러오지 못했어요. 새로고침해 보세요.';
      return null;
    });
}

// 방 코드가 서버에 없으면(404) 알려줌 — 남의 방이면 내 방으로 돌려보내고, 내 방이면
// (로컬/운영 서버를 오가며 테스트했거나 방이 실제로 사라진 경우) 낡은 방 정보를 지우고
// 새로고침해서 로그인 화면(손님)으로 보냄. 있으면 true.
function checkRoomExists({ viewingCode, readOnly, guest }) {
  return fetch(`${API_BASE}/api/rooms/${encodeURIComponent(viewingCode)}`)
    .then((res) => {
      if (res.status !== 404) return true;
      if (!readOnly) {
        alert('내 기록을 찾지 못했어요. 구글로 다시 로그인해 주세요.');
        forgetMyRoom();
        window.location.reload();
      } else {
        alert(`기록 ${viewingCode}을(를) 찾을 수 없어요. 내 기록으로 돌아갈게요.`);
        // 손님은 ./가 다시 개발자의 방으로 보내니(그 방이 없어진 경우 끝없이 돌지 않게) 로그인 안내로.
        window.location.replace(guest ? GUEST_START : './');
      }
      return false;
    }, () => true); // 연결 실패는 여기서 판단하지 않음(reload가 안내함)
}

// 남의 방을 보는 중이면 "+ 기록" 자리에 내 방으로 가는 버튼 — 서랍의 "내 방으로 돌아가기"는
// 열어 봐야 보여서, 링크로 들어온 사람이 자기 방 가는 길을 놓치지 않게 하나 더 둠.
function showMyRoomCta(mine) {
  const cta = document.getElementById('myRoomCta');
  if (!cta) return;
  // 손님(로그인 전) — 로그인 안내 화면(./?start=1)으로. 그냥 ./는 개발자의 방을 보여 줌(아래 GUEST_START).
  cta.href = mine.guest ? GUEST_START : './';
  cta.textContent = myRoomLabel(mine.guest ? true : null);
  cta.hidden = false;
  if (mine.guest) return;
  fetch(`${API_BASE}/api/rooms/${encodeURIComponent(mine.code)}/records`)
    .then((res) => (res.ok ? res.json() : null), () => null)
    .then((records) => { if (Array.isArray(records)) cta.textContent = myRoomLabel(records.length === 0); });
}

// 손님의 로그인 안내 화면 주소 — roomNav.js의 서랍 링크도 같은 주소.
export const GUEST_START = './?start=1';

let list; // readOnly를 알아야 목록을 그릴 수 있어서, 방을 안 뒤에 만듦
let currentItems = []; // 마지막으로 받은 기록 — 새 기록 창 검색 결과에 "기록함"을 표시하려고

const navEl = document.querySelector('.site-nav');

// 손님(이 브라우저에 내 기록 없음)이 첫 화면에 바로 오면 — 기록 대신 로그인 안내(2026-12-03 사용자 결정 "보는 건
// 그대로, 기록하려면 구글 로그인"). 남의 기록 구경(기록 둘러보기·개발자의 기록)은 로그인 없이.
function showGuestLanding(mine) {
  document.body.classList.add('guest-home');
  const el = document.getElementById('guestLanding');
  el.hidden = false;
  initGoogleAuth(document.getElementById('guestGoogle'), mine);
  const dev = document.getElementById('guestDev');
  if (DEVELOPER_ROOM_CODE) dev.href = roomLink('./', DEVELOPER_ROOM_CODE.toUpperCase(), null);
  else dev.hidden = true;
}

initRoomNav({ navEl, currentPage: './', settings: true }).then((ctx) => {
  const { mine, viewingCode, readOnly } = ctx;
  // 손님이 첫 화면에 그냥 오면 로그인 안내 대신 개발자의 방부터(2026-12-04 사용자 — 포트폴리오를 보러 온 인사 담당자가
  // 처음부터 구글 로그인 화면을 보는 게 별로). 로그인 안내는 "나도 내 기록 만들기"(./?start=1)를 눌렀을 때만.
  if (ctx.guest && !viewingCode) {
    const wantsStart = new URLSearchParams(location.search).get('start') === '1';
    if (!wantsStart && DEVELOPER_ROOM_CODE) { window.location.replace(roomLink('./', DEVELOPER_ROOM_CODE.toUpperCase(), null)); return; }
    showGuestLanding(mine);
    return;
  }
  setRoom(viewingCode, readOnly ? null : mine.token);
  setActor(mine);
  document.body.classList.toggle('read-only', readOnly);
  if (readOnly) showMyRoomCta(mine);
  initProfileHeader(ctx);
  const social = initSocial(ctx);
  // 저장이 403이면(다른 기기에서 구글 연결해 토큰이 바뀜 등) 실패 대신 다시 로그인 안내(records.js의 setOnOwnerLost).
  setOnOwnerLost(() => social.askLogin('이 브라우저의 로그인이 풀렸어요. 구글 계정으로 다시 로그인하면 이어서 저장할 수 있어요.'));

  // 특정 카테고리를 먼저 보여주고 싶을 때 ./?cat=music 형태로 들어옴.
  const initialTab = new URLSearchParams(location.search).get('cat');

  // 위 줄은 하나(2026-12-07 사용자 설계 — "방 기록 편집하기"를 없애고 카테고리를 바로): 내 방 · 전체 · 책 · 애니 ·
  // 영화·시리즈 · 음악 · (자물쇠) TODO · TO BUY · WISH · Daily log · 티어리스트 · +. 첫 화면은 내 방, ?cat=로 들어오면
  // 그 카테고리. 남의 기록도 같음(자물쇠 쪽·+만 없음). 3D 도서관은 ☰ 서랍.
  const paintMode = (view) => document.body.classList.toggle('mode-room', view === 'room');
  const initialView = initialTab ? 'cards' : 'room';
  paintMode(initialView);

  // 순서 저장은 한 번에 하나씩 차례로 — 잇달아 옮겼을 때 먼저 보낸 게 나중에 도착해 덮지 않게.
  let ordering = Promise.resolve();

  const modal = createModal({ onSaved: reload, getItems: () => currentItems });
  // ?!는 창 없이 — 맨 앞 "+ ?!" 칸과 카드의 "수정"이 그 자리에서 입력 칸으로(quickNote.js).
  list = createList({
    readOnly,
    initialTab,
    initialView,
    onEdit: (item) => modal.openEdit(item),
    onSaveNote: (item, parts) => saveNote(parts, item && item.id).then(reload),
    // 옷장 문 ?! 게시판(TODO · TO BUY · WISH · Daily log)의 큰 목록 — 종류 바꾸기·체크·그 종류로 바로 추가.
    onNoteKind: (item, kind) => setNoteKind(item.id, kind).then(reload).catch(failAlert('저장에 실패했어요. 잠시 후 다시 시도해주세요.')),
    onNoteDone: (item, done) => setNoteDone(item.id, done).then(reload).catch(failAlert('저장에 실패했어요. 잠시 후 다시 시도해주세요.')),
    // parts = 입력 칸(quickNote.js의 mountNoteEditor)의 글·사진·유튜브 링크 — 사진은 거기서 이미 올라가 있음.
    onNoteAdd: (kind, parts) => saveNote(parts, null, kind).then(reload),
    onDelete: (id) => deleteRecord(id).then(reload).catch(failAlert('삭제에 실패했어요. 잠시 후 다시 시도해주세요.')),
    onFeature: (item) => setFeatured(item.id, !item.featured).then(reload).catch((err) => {
      if (err && err.code === 'login') return; // 로그인 안내 창을 이미 띄움(records.js)
      const label = featureLabel(item.cat);
      alert(err && err.code === 'featured_limit'
        ? `${withEunNeun(label)} 3개까지예요. 다른 ${withEulReul(label)} 먼저 빼 주세요.`
        : '저장에 실패했어요. 잠시 후 다시 시도해주세요.');
    }),
    // 유튜브 링크가 있는 음악을 화면 구석의 작은 플레이어로 틂.
    // ?!의 유튜브 영상도 같은 플레이어로(제목 칸이 없어서 글 첫 줄을 제목으로).
    onListen: (item) => getPlayer().play(item.cat === 'note' ? { ...item, title: displayTitle(item) } : item),
    // 남의 기록 카드에 공감 — 구글 연동이 안 됐으면 로그인 안내 창(social.js).
    onLike: async (item) => {
      const why = '공감은 구글 계정을 연동한 사람만 누를 수 있어요.';
      if (!item.liked && !(await social.isLinked())) { social.askLogin(why); return null; }
      try {
        const res = await likeRecord(item.id, !item.liked);
        social.showToast(res.liked ? `"${displayTitle(item)}"에 공감했어요 ♥` : '공감을 취소했어요');
        return res;
      } catch (err) {
        if (err.code === 'login') social.askLogin(why);
        else social.showToast('지금은 공감할 수 없어요');
        return null;
      }
    },
    // 칩을 바꾸면 아래로 내려와 있었어도 맨 위로(그 카테고리를 처음부터 보게).
    onTabChange: () => { paintMode(list.view()); window.scrollTo({ top: 0 }); },
    // 카드를 끌어 순서를 바꾸면 — 못 저장하면 서버 순서로 되돌림.
    onOrder: (ids) => {
      ordering = ordering.then(() => saveOrder(ids)).catch((err) => {
        failAlert('순서를 저장하지 못했어요. 잠시 후 다시 시도해주세요.')(err);
        return reload();
      });
    },
    // 맨 앞 "+"의 작품 기록(전체면 책).
    onAdd: (tab) => modal.openAdd(tab),
  });

  const roomBtn = document.getElementById('roomViewBtn');
  // 남의 방이면 "방"(지금 보는 그 사람 방 — 검게 눌린 모양), 내 방으로 가는 건 오른쪽 "내 방으로"(myRoomCta).
  if (readOnly) roomBtn.lastChild.textContent = '방';
  roomBtn.addEventListener('click', () => {
    if (list.view() === 'room') return;
    list.setView('room');
    paintMode('room');
    // 새로고침해도 방이 열리게 카테고리는 주소에서 뺌.
    const url = new URL(location.href);
    url.searchParams.delete('cat');
    history.replaceState(null, '', url);
    window.scrollTo({ top: 0 });
  });
  // + — 보던 카테고리로 추가: 책을 보던 중이면 책, TODO …면 그 목록의 추가 칸, 방·전체면 기본(작품 기록 창 — modal.js).
  document.getElementById('addBtn').addEventListener('click', () => {
    const tab = list.view() === 'room' ? 'all' : list.activeTab();
    if (!isBoardTab(tab)) { modal.openAdd(tab); return; }
    window.scrollTo({ top: 0 });
    list.openBoardAdd();
  });

  // 티어리스트 페이지로 — 지금 보는 기록(남의 기록이면 그 기록)과 칩(카테고리)을 그대로 들고 감.
  document.getElementById('tierBtn').addEventListener('click', () => {
    const tab = list.activeTab();
    const isWork = WORK_CATS.some((c) => c.key === tab); // 전체·TODO …면 티어리스트 전체로
    window.location.href = roomLink(isWork ? `tier?cat=${tab}` : 'tier', viewingCode, mine.code);
  });


  // 처음 온 사람 환영 카드에서 카테고리를 고르면 그 카테고리로 새 기록 창.
  const startWith = (cat) => {
    if (list.view() !== 'room') list.selectTab(cat);
    modal.openAdd(cat);
    document.getElementById('fTitle').focus();
  };
  const welcome = initWelcome(ctx, { onStart: startWith });

  // ./?cat=book&new=1로 오면 새 기록 창을 바로 엶. 새로고침하면 또 열리지 않도록 주소에서
  // new는 지움.
  const params = new URLSearchParams(location.search);
  const openNew = params.get('new') === '1';
  if (openNew) {
    params.delete('new');
    const rest = params.toString();
    history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
    if (!readOnly) startWith(initialTab);
  }

  checkRoomExists(ctx).then((ok) => {
    if (!ok) return;
    reload().then((items) => { if (!openNew) welcome.showIfFirstVisit(items); });
  });
});
