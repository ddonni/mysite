// 서버 요청과 연결(방 코드·토큰). 토큰은 이 크롬의 확장 프로그램 저장소(storage.local)에만 둠 — 기기끼리 동기화되는
// storage.sync는 안 씀.
import { API, SITE } from './config.js';

const SITE_KEY = 'untitled-canvas.my-room'; // 사이트 js/shared/room.js의 KEY

export async function getRoom() {
  return (await chrome.storage.local.get('room')).room || null;
}

// code 'login': 연결이 안 됐거나 풀림(다른 기기에서 로그인해 토큰이 바뀐 경우 포함) → 다시 연결하게 안내.
function failure(message, code) {
  return Object.assign(new Error(message), { code });
}

async function request(path, options = {}) {
  const room = await getRoom();
  if (!room) throw failure('not connected', 'login');
  const res = await fetch(`${API}/api/rooms/${encodeURIComponent(room.code)}${path}`, {
    ...options, headers: { ...options.headers, 'X-Room-Token': room.token },
  });
  if (res.status === 403) throw failure('not room owner', 'login');
  if (!res.ok) throw failure(`request failed: ${res.status}`, 'server');
  return res.json();
}
const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// 목록 GET은 토큰이 틀려도 403이 아니라 ?!만 빼고 줌(빈 목록처럼 보임) — 비었으면 토큰이 맞는지 따로 확인.
export async function fetchNotes() {
  const notes = await request('/records?cat=note');
  if (!notes.length) await request('/google');
  return notes;
}
export const addNote = (body) => request('/records', json('POST', body));
export const setDone = (id, done) => request(`/records/${id}/done`, json('PUT', { done }));
export async function uploadPhoto(file) {
  const form = new FormData();
  form.append('file', file, file.name || 'photo');
  return (await request('/uploads', { method: 'POST', body: form })).url;
}

// ---- 연결: 이 크롬에서 로그인해 둔 사이트의 방을 읽어 옴 ----
async function readRoom(tabId) {
  const [hit] = await chrome.scripting.executeScript({
    target: { tabId }, func: (key) => localStorage.getItem(key), args: [SITE_KEY],
  });
  try {
    const room = JSON.parse((hit && hit.result) || 'null');
    return room && room.code && room.token ? { code: room.code, token: room.token } : null;
  } catch (e) { return null; }
}

function loaded(tabId) {
  return new Promise((resolve, reject) => {
    let timer;
    const finish = (fn, value) => { clearTimeout(timer); chrome.tabs.onUpdated.removeListener(onUpdated); fn(value); };
    function onUpdated(id, info) { if (id === tabId && info.status === 'complete') finish(resolve); }
    timer = setTimeout(() => finish(reject, failure('site did not load', 'server')), 15000);
    chrome.tabs.onUpdated.addListener(onUpdated);
    // 듣기 시작하기 전에 이미 다 열렸을 수도 있음.
    chrome.tabs.get(tabId).then((t) => { if (t.status === 'complete' && t.url && t.url.startsWith(SITE)) finish(resolve); }, () => {});
  });
}

// → true(연결됨) | false(사이트에 로그인이 안 돼 있음). 사이트를 뒤에서 잠깐 열었다 닫음.
export async function connect() {
  const tab = await chrome.tabs.create({ url: SITE, active: false });
  let room;
  try {
    await loaded(tab.id);
    room = await readRoom(tab.id);
  } finally {
    chrome.tabs.remove(tab.id).catch(() => {});
  }
  if (!room) return false;
  const res = await fetch(`${API}/api/rooms/${encodeURIComponent(room.code)}/google`, { headers: { 'X-Room-Token': room.token } });
  if (res.status === 403 || res.status === 404) return false;
  if (!res.ok) throw failure('could not check the room', 'server');
  await chrome.storage.local.set({ room });
  return true;
}

// 새 탭·기록 창이 같이 쓰는 연결 칸. onDone: 연결되면.
export function wireConnect(root, onDone) {
  const btn = root.querySelector('[data-connect]');
  const msg = root.querySelector('[data-connect-msg]');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    msg.textContent = '연결하는 중…';
    try {
      if (await connect()) {
        msg.textContent = '';
        onDone();
      } else {
        msg.textContent = '사이트에 로그인한 뒤 다시 연결을 눌러 주세요.';
        chrome.tabs.create({ url: `${SITE}?start=1` });
      }
    } catch (e) {
      msg.textContent = '지금은 연결할 수 없어요. 잠시 후 다시 해 보세요.';
    }
    btn.disabled = false;
  });
}
