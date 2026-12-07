// "기록"(책/애니/영화) 데이터와 서버 통신을 담당하는 모듈. 이 파일은
// DOM을 전혀 건드리지 않음 — 화면에 어떻게 그릴지는 list.js/modal.js
// 몫이고, 여긴 순수하게 "서버에 뭘 물어보고 뭘 돌려받는지"만 다룸.
// 이렇게 나눠두면 나중에 화면 디자인이 바뀌어도 이 파일은 안 건드려도
// 되고, 반대로 API가 바뀌어도 화면 쪽 코드는 안 건드려도 됨.
import { API_BASE } from '../shared/config.js';

// 기록을 분류하는 카테고리. key는 서버로 보낼 때 쓰는 값, label은 화면에 보여줄 한글.
// ?!(note, 2026-11-26 — 처음 이름은 "잡동사니", 사용자가 바꿈 — 글 한 줄·유튜브 링크 아무거나)는 private: 방 주인만 봄(백엔드가 토큰이 맞을
// 때만 목록에 넣음, schemas.PRIVATE_CATS). 추가·수정은 새 기록 창이 아니라 창 없이 quickNote.js·cardsView.js.
export const CATS = [
  { key: 'book', label: '책' },
  { key: 'anime', label: '애니' },
  { key: 'movie', label: '영화·시리즈' },
  { key: 'music', label: '음악' },
  { key: 'note', label: '기록', private: true },
];
// 작품(책·애니·영화·음악)만 — 새 기록 창·티어리스트는 이것만 다룸.
export const WORK_CATS = CATS.filter((c) => !c.private);
export const isPrivateCat = (cat) => CATS.some((c) => c.key === cat && c.private);

// 이 방 코드를 기준으로 요청 경로를 만들고, 쓰기 요청엔 소유자 토큰을
// 헤더로 실어 보내는 작은 헬퍼들. main.js가 모듈 로드 시점에 한 번
// setRoom()으로 방을 정해주면, 이 파일의 나머지 함수들은 그 방을 씀.
let roomCode = null;
let ownerToken = null;

export function setRoom(code, token) {
  roomCode = code;
  ownerToken = token;
}

// 보는 사람 자신의 방(X-Actor-*) — 카드 공감처럼 "누가"가 필요한 요청에 씀(app/social_routes.py).
let actor = null;
export function setActor(mine) {
  actor = mine;
}
function actorHeaders() {
  return actor ? { 'X-Actor-Code': actor.code, 'X-Actor-Token': actor.token } : {};
}

function authHeaders() {
  return ownerToken ? { 'X-Room-Token': ownerToken } : {};
}

// 전체 기록 목록을 가져옴.
// 보는 사람 헤더를 같이 보내서 카드마다 내가 공감했는지(liked)도 받음. 내 기록이면 토큰도 실어서
// ?!까지 받음(남의 기록이면 setRoom에 토큰이 없어서 작품만 옴).
export function fetchRecords() {
  const headers = Object.assign(actorHeaders(), authHeaders());
  return fetch(API_BASE + '/api/rooms/' + roomCode + '/records', { headers }).then((res) => {
    // res.ok를 안 보고 바로 res.json()을 하면, 방을 못 찾는 404 같은
    // 에러 응답의 바디({"detail":"room not found"})를 정상 목록인 척
    // 그대로 넘겨버림 — list.js가 그걸 배열로 착각하고 .length/.filter를
    // 부르다가 깨져서 화면에 "undefined"가 찍히는 식으로 터짐(reload()의
    // catch가 있어도, 여기서 미리 걸러주지 않으면 그 catch까지 못 옴).
    if (!res.ok) throw new Error('fetch records failed');
    return res.json();
  });
}

// 자동 완성 후보 — field는 'title'(제목 칸) 또는 'creator'(만든 사람 칸). 이 방 +
// 공개된 방들의 기록에서 서버가 골라 줌([{ value, mine, rooms }]).
// signal로 이전 요청을 취소할 수 있음.
export function fetchSuggestions(cat, field, q, signal) {
  const params = new URLSearchParams({ cat, field, q });
  return fetch(API_BASE + '/api/rooms/' + roomCode + '/suggestions?' + params, { signal }).then((res) => {
    if (!res.ok) throw new Error('suggestions failed');
    return res.json();
  });
}

// 책 검색(백엔드가 카카오 책 검색을 대신 불러 다듬어 줌) —
// [{ title, full_title, creator, publisher, year, cover }]. title은 폼에 넣기 좋게
// 판본 표시·부제를 뗀 것, full_title은 목록에서 판본을 구분해 보여줄 원래 제목.
// 서버에 키가 없거나 카카오가 응답을 못 하면(503) 실패로 끝남 — 부르는 쪽은
// 그때 검색 결과 없이 기존 자동 완성만 보여줌. by='author'면 작가 이름으로만 찾음.
export function searchBooks(q, signal, by = 'title') {
  return fetch(API_BASE + '/api/search/book?' + new URLSearchParams({ q, by }), { signal }).then((res) => {
    if (!res.ok) throw new Error('book search failed');
    return res.json();
  });
}

// 음악 검색(백엔드가 유튜브 뮤직에서 앨범을 찾아 줌) —
// [{ album, song, creator, kind, year, cover }]. 로그인 없이는 앨범만 와서 song은
// 보통 null. 유튜브 쪽이 깨지면(503) 실패로 끝남 — 책 검색과 같이 다룸.
// by='artist'면 q를 가수 이름으로 보고 그 가수의 앨범·싱글 목록(일반 검색은 앨범 3개뿐).
export function searchMusic(q, signal, by = 'title') {
  return fetch(API_BASE + '/api/search/music?' + new URLSearchParams({ q, by }), { signal }).then((res) => {
    if (!res.ok) throw new Error('music search failed');
    return res.json();
  });
}

// 영화·애니 검색(백엔드가 TMDB에서 한국어 제목·포스터를 찾아 줌) —
// [{ id, media: 'movie'|'tv', title, original_title, year, cover }]. kind는 'movie'
// (영화 전체) 또는 'anime'(영화·TV 중 애니메이션만). by='title'이면 감독은 안 들어
// 있어서 고른 작품만 fetchScreenCreator로 따로 물어봄. by='director'면 q를 감독 이름으로
// 보고 그 사람의 연출작을 줌(각 결과의 creator에 감독 이름).
export function searchScreen(q, kind, signal, by = 'title') {
  return fetch(API_BASE + '/api/search/screen?' + new URLSearchParams({ q, kind, by }), { signal }).then((res) => {
    if (!res.ok) throw new Error('screen search failed');
    return res.json();
  });
}

// 고른 영화·TV의 감독 이름(못 찾으면 빈 문자열).
export function fetchScreenCreator(media, id) {
  return fetch(API_BASE + '/api/search/screen/creator?' + new URLSearchParams({ media, id })).then((res) => {
    if (!res.ok) throw new Error('screen creator failed');
    return res.json();
  }).then((data) => data.creator || '');
}

// 검색 결과의 앨범 줄에서 고른 노래를 틀 유튜브 주소 — 못 찾으면 null(실패도 null).
export function fetchMusicListen(albumId, song) {
  return fetch(API_BASE + '/api/search/music/listen?' + new URLSearchParams({ album_id: albumId, song }))
    .then((res) => (res.ok ? res.json() : {}))
    .then((data) => data.listen || null, () => null);
}

// 쓰기가 403("not room owner")이면 이 브라우저가 가진 토큰이 더는 그 방 것이 아님 — 다른 기기에서 구글 계정을
// 연결하면 서버가 토큰을 새로 정해서(백엔드 crud.linked_token) 예전 브라우저는 주인 화면 그대로인데 저장만 막힘.
// 그때 "저장에 실패했어요" 대신 다시 로그인하라고 안내(2026-12-04 사용자 "로그인하라고 안 하네").
// main.js가 setOnOwnerLost로 로그인 안내 창을 걸어 둠. 던지는 에러는 code 'login' — 부른 쪽은 따로 실패 안내를 안 띄움.
let onOwnerLost = null;
export function setOnOwnerLost(fn) { onOwnerLost = fn; }
function writeError(res, message) {
  const err = new Error(message);
  if (res.status === 403) {
    err.code = 'login';
    if (onOwnerLost) onOwnerLost();
  }
  return err;
}
// 실패 안내 — 로그인 안내 창을 이미 띄웠으면(code 'login') 또 띄우지 않음.
export const failAlert = (message) => (err) => { if (!(err && err.code === 'login')) alert(message); };

// 공책(notebook/view.js) — 읽기부터 방 주인만. 던지는 에러에 status(HTTP 코드)를 붙임.
function notebookCall(path, options = {}) {
  const headers = Object.assign({}, options.headers, authHeaders());
  return fetch(API_BASE + '/api/rooms/' + roomCode + '/notebook' + path, { ...options, headers }).then((res) => {
    if (!res.ok) throw Object.assign(writeError(res, 'notebook failed'), { status: res.status });
    return res.json();
  });
}
export const fetchNotebook = () => notebookCall(''); // → { count }
export const fetchNotebookPage = (n) => notebookCall('/' + n); // → { rev, strokes, items, count }
// json: { rev, strokes, items }를 문자열로 만든 것. → { rev, count }
export const saveNotebookPage = (n, json, { keepalive = false } = {}) => notebookCall('/' + n, {
  method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: json, keepalive,
});

// 기록 하나를 삭제.
export function deleteRecord(id) {
  return fetch(API_BASE + '/api/rooms/' + roomCode + '/records/' + id, {
    method: 'DELETE',
    headers: authHeaders(),
  }).then((res) => {
    if (!res.ok) throw writeError(res, 'delete failed');
  });
}

// 카드를 끌어 정한 작품 순서를 통째로 저장(ids = 보여 줄 순서대로).
export function saveOrder(ids) {
  return fetch(API_BASE + '/api/rooms/' + roomCode + '/order', {
    method: 'PUT',
    headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders()),
    body: JSON.stringify({ ids }),
  }).then((res) => {
    if (!res.ok) throw writeError(res, 'order save failed');
  });
}

// 사진 파일을 서버(S3)에 업로드하고, 나중에 쓸 수 있는 URL을 돌려받음.
// record 자체를 저장하는 것과는 별개의 요청 — 사진을 안 바꿨으면 이
// 함수는 아예 호출할 필요가 없음 (modal.js가 그 판단을 함).
export function uploadPhoto(file) {
  const form = new FormData();
  form.append('file', file);
  return fetch(API_BASE + '/api/rooms/' + roomCode + '/uploads', {
    method: 'POST',
    headers: authHeaders(),
    body: form,
  })
    .then((res) => {
      if (!res.ok) throw writeError(res, 'photo upload failed');
      return res.json();
    })
    .then((data) => data.url);
}

// 이 기록을 "인생작"으로 켜거나 끔 — 카테고리마다 최대 3개까지(로비의
// 인생작 자리 수). 이미 3개인데 더 켜려고 하면 서버가 400
// "featured_limit"로 거절하고, 그 문자열을 err.code에 담아 던짐 —
// main.js가 일반 실패와 구분해서 안내함. rating/memo 등 다른 필드는 안
// 건드리는 별도 엔드포인트라서, saveRecord처럼 전체를 다시 보낼 필요가 없음.
export function setFeatured(id, featured) {
  return fetch(API_BASE + '/api/rooms/' + roomCode + '/records/' + id + '/feature', {
    method: 'PUT',
    headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders()),
    body: JSON.stringify({ featured }),
  }).then((res) => {
    if (res.ok) return;
    if (res.status === 403) throw writeError(res, 'feature toggle failed');
    return res.json().catch(() => ({})).then((body) => {
      const err = new Error('feature toggle failed');
      err.code = body && body.detail;
      throw err;
    });
  });
}

// 새 기록을 만들거나(editingId가 없을 때), 기존 기록을 덮어씀
// (editingId가 있을 때). record는 { cat, title, creator, rating, memo,
// photo_url, listen_url } 모양의 평범한 객체(listen_url은 음악의 유튜브 주소).
export function saveRecord(record, editingId) {
  const base = API_BASE + '/api/rooms/' + roomCode + '/records';
  const url = editingId ? `${base}/${editingId}` : base;
  return fetch(url, {
    method: editingId ? 'PUT' : 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders()),
    body: JSON.stringify(record),
  }).then((res) => {
    if (!res.ok) throw writeError(res, 'save failed');
    return res.json(); // 저장된 기록(id 포함) — 새 기록 창이 "+ 넣기"를 되돌릴 때 씀
  });
}

// ?!(기록)의 종류를 바꾸거나(TODO·TO BUY·WISH·Daily log — "todo"·"buy"·"wish"·"log") 체크함(지우지 않고 표시만).
// 방 화면 네 모서리 게시판(list/noteBoards.js)이 씀. 성공하면 바뀐 기록.
function putNote(id, what, body) {
  return fetch(API_BASE + '/api/rooms/' + roomCode + '/records/' + id + '/' + what, {
    method: 'PUT',
    headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders()),
    body: JSON.stringify(body),
  }).then((res) => {
    if (!res.ok) throw writeError(res, `note ${what} failed`);
    return res.json();
  });
}
export const setNoteKind = (id, kind) => putNote(id, 'kind', { kind });
export const setNoteDone = (id, done) => putNote(id, 'done', { done });

// 카드 하나에 공감(like=true) 또는 취소. 성공하면 { count, liked }. 구글 로그인이 필요하면(401·403)
// err.code = 'login', 그 밖의 실패는 그냥 실패.
export function likeRecord(id, like) {
  return fetch(API_BASE + '/api/rooms/' + roomCode + '/records/' + id + '/likes', {
    method: like ? 'PUT' : 'DELETE',
    headers: actorHeaders(),
  }).then((res) => {
    if (res.ok) return res.json();
    const err = new Error('record like failed');
    if (res.status === 401 || res.status === 403) err.code = 'login';
    throw err;
  });
}
