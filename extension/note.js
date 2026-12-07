// 글·주소 → 저장할 값. 브라우저 기능을 안 쓰는 순수 함수만.
// 확장 프로그램은 이 폴더 밖의 파일을 못 불러와서 사이트의 js/shared/youtube.js·js/library/noteText.js 규칙을
// 필요한 만큼만 옮겨 둠 — 서로 어긋나지 않는지는 tests/extension/note.test.js가 사이트 쪽과 비교함.
export const NOTE_MAX = 2000; // 백엔드 schemas.NOTE_MAX
export const TITLE_MAX = 100; // 백엔드 schemas.NOTE_TITLE_MAX
// 제목이 이 값이면 서버가 아이폰 단축어에서 온 기록으로 알고 제목을 지움(백엔드 schemas.SHORTCUT_TITLE).
const SHORTCUT_TITLE = '음성';

export const KINDS = [
  { key: 'todo', label: 'TODO' },
  { key: 'buy', label: 'TO BUY' },
  { key: 'wish', label: 'WISH' },
  { key: 'log', label: 'Daily log' },
];
export const kindLabel = (key) => (KINDS.find((k) => k.key === key) || KINDS[3]).label;

const YT_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'];
const YT_ID = /^[A-Za-z0-9_-]{6,64}$/;

// 유튜브 영상·재생목록 주소면 저장할 주소, 아니면 null. 영상은 번호만 남김(서버가 300자까지만 받아서).
export function youtubeUrl(url) {
  let u;
  try { u = new URL(url); } catch (e) { return null; }
  if (u.protocol !== 'https:') return null;
  const onSite = YT_HOSTS.includes(u.hostname);
  if (!onSite && u.hostname !== 'youtu.be') return null;
  const id = onSite
    ? u.searchParams.get('v') || (u.pathname.startsWith('/shorts/') ? u.pathname.slice(8) : null)
    : u.pathname.slice(1);
  if (id && YT_ID.test(id)) return `https://www.youtube.com/watch?v=${id}`;
  const list = onSite ? u.searchParams.get('list') : null;
  return list && YT_ID.test(list) ? `https://www.youtube.com/playlist?list=${list}` : null;
}

// 광고 추적용 꼬리표만 뗌 — 나머지 값은 상품 번호일 수 있어서 그대로 둠. 웹 페이지 주소가 아니면 ''.
const TRACKING = /^(utm_.+|fbclid|gclid|igshid)$/i;
export function cleanUrl(url) {
  let u;
  try { u = new URL(url); } catch (e) { return ''; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
  const drop = [...u.searchParams.keys()].filter((k) => TRACKING.test(k));
  // 지울 게 없으면 searchParams를 안 건드림 — 건드리면 나머지 값의 인코딩까지 달라질 수 있음.
  drop.forEach((k) => u.searchParams.delete(k));
  // 기록 한 칸을 거의 다 차지하는 주소는 뒤의 값을 떼고 페이지까지만.
  return u.href.length > NOTE_MAX / 2 ? (u.origin + u.pathname).slice(0, NOTE_MAX / 2) : u.href;
}

// 글 칸에 쓸 수 있는 길이 — 주소가 글 끝에 한 줄로 붙으니 그만큼 뺌.
export const textRoom = (url) => NOTE_MAX - (url && !youtubeUrl(url) ? url.length + 1 : 0);

// { text, url, photo_url, kind } → POST /records 본문. 남길 게 없으면 null.
// 첫 줄이 제목, 나머지와 주소가 글 — 첫 줄이 제목 칸보다 길면 잘리지 않게 통째로 글에 둠.
export function noteBody({ text = '', url = '', photo_url = null, kind }) {
  const listen_url = youtubeUrl(url);
  const body = text.trim().slice(0, textRoom(url)).trim();
  const link = listen_url ? '' : url;
  if (!body && !link && !listen_url && !photo_url) return null;
  const whole = [body, link].filter(Boolean).join('\n');
  const base = { cat: 'note', listen_url, photo_url, kind };
  const cut = whole.indexOf('\n');
  const first = cut > 0 ? whole.slice(0, cut).trim() : '';
  if (first && first.length <= TITLE_MAX && first !== SHORTCUT_TITLE) {
    return { ...base, title: first, memo: whole.slice(cut + 1).trim() };
  }
  return { ...base, title: '', memo: whole };
}

// 기록의 한 줄 이름과 열어 볼 주소(새 탭 목록용).
const LINK = /https?:\/\/[^\s<>"']+/;
export const linkOf = (it) => it.listen_url || (LINK.exec(it.memo || '') || [null])[0];
export function lineOf(it) {
  if (it.title) return it.title;
  const first = (it.memo || '').split('\n').map((l) => l.trim()).find(Boolean);
  return first || (it.listen_url ? '유튜브 영상' : '사진');
}

// 한 종류의 아직 안 한 것, 최신순.
export function openItems(notes, kind) {
  return notes.filter((n) => n.cat === 'note' && n.kind === kind && !n.done)
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id - a.id);
}
