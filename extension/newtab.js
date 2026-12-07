// 새 탭 — 시계, 구글 검색, 내가 넣은 사이트·자주 가는 사이트(sites.js), TODO·TO BUY. 하루에 수십 번 여는 화면이라 지난번 목록을 먼저 그리고 새로 받음.
import { SITE } from './config.js';
import { addNote, fetchNotes, getRoom, setDone, wireConnect } from './api.js';
import { lineOf, linkOf, noteBody, openItems } from './note.js';
import { addressOf, addSite, drawSites } from './sites.js';

const $ = (id) => document.getElementById(id);
const LISTS = [
  { key: 'todo', label: 'TODO', add: '할 일 추가', empty: '할 일이 없어요' },
  { key: 'buy', label: 'TO BUY', add: '살 것 추가', empty: '살 것이 없어요' },
];
let notes = [];
const checked = new Set(); // 이 탭에서 방금 체크한 것 — 잘못 눌렀을 때 풀 수 있게 줄은 남겨 둠
const busy = new Set();

function tick() {
  const now = new Date();
  $('clock').textContent = now.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  $('today').textContent = now.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });
}

const say = (text) => { $('msg').textContent = text; };
function make(tag, cls = '', text = '') {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}

function row(it) {
  const done = checked.has(it.id);
  const li = make('li', done ? 'done' : '');
  const label = make('label');
  const box = make('input');
  box.type = 'checkbox';
  box.checked = done;
  box.disabled = busy.has(it.id);
  box.addEventListener('change', () => toggle(it.id, box.checked));
  label.append(box);
  if (it.photo_url) {
    const img = make('img');
    img.referrerPolicy = 'no-referrer';
    img.alt = '';
    img.src = it.photo_url;
    label.append(img);
  }
  label.append(make('span', '', lineOf(it)));
  li.append(label);
  const link = linkOf(it);
  if (link) {
    const a = make('a', '', '열기');
    a.href = link;
    a.setAttribute('aria-label', `${lineOf(it)} 열기`);
    li.append(a);
  }
  return li;
}

function paint() {
  const shown = notes.map((n) => (checked.has(n.id) ? { ...n, done: false } : n));
  LISTS.forEach(({ key, empty }) => {
    const list = openItems(shown, key);
    $(`count-${key}`).textContent = list.filter((n) => !checked.has(n.id)).length || '';
    $(`list-${key}`).replaceChildren(...(list.length ? list.map(row) : [make('li', 'empty', empty)]));
  });
}

// 다음 새 탭이 바로 그릴 수 있게 — 화면에 쓰는 것(안 한 TODO·TO BUY)만 둠.
const remember = () => chrome.storage.local.set({ cache: LISTS.flatMap((l) => openItems(notes, l.key)) });

function failed(e, text) {
  if (e.code !== 'login') { say(text); return; }
  $('connect').hidden = false;
  $('main').hidden = true;
}

async function load() {
  try {
    notes = await fetchNotes();
    remember();
    paint();
    return true;
  } catch (e) {
    failed(e, '목록을 새로 받지 못했어요. 잠시 후 새로고침해 주세요.');
    return false;
  }
}

async function toggle(id, done) {
  const mark = (on) => { if (on) checked.add(id); else checked.delete(id); };
  busy.add(id);
  mark(done);
  paint();
  try {
    await setDone(id, done);
    notes = notes.map((n) => (n.id === id ? { ...n, done } : n));
    remember();
    say('');
  } catch (e) {
    mark(!done);
    failed(e, '체크를 저장하지 못했어요. 다시 해 보세요.');
  }
  busy.delete(id);
  paint();
}

// 입력 칸 하나를 저장 — 실패하면 쓴 글을 그대로 둠. → 저장된 기록 | null
async function submit(input, kind) {
  const body = noteBody({ text: input.value, kind });
  if (!body || input.readOnly) return null;
  input.readOnly = true; // disabled는 커서를 잃어서 이어 쓰기가 불편함
  try {
    const saved = await addNote(body);
    input.value = '';
    say('');
    return saved;
  } catch (e) {
    failed(e, '저장하지 못했어요. 잠시 후 다시 해 보세요.');
    return null;
  } finally {
    input.readOnly = false;
  }
}

LISTS.forEach(({ key, label, add }) => {
  const title = make('a', '', label);
  title.href = `${SITE}?cat=${key}`;
  const count = make('span');
  count.id = `count-${key}`;
  const head = make('h2');
  head.append(title, count);
  const input = make('input');
  input.placeholder = `+ ${add}`;
  input.setAttribute('aria-label', add);
  input.maxLength = 2000;
  input.autocomplete = 'off';
  const form = make('form');
  form.append(input);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const saved = await submit(input, key);
    if (!saved) return;
    notes = [saved, ...notes];
    remember();
    paint();
  });
  const ul = make('ul');
  ul.id = `list-${key}`;
  const section = make('section');
  section.append(head, form, ul);
  $('lists').append(section);
});

function start() {
  $('connect').hidden = true;
  $('main').hidden = false;
  paint();
  return load();
}

$('roomLink').href = SITE;
tick();
setInterval(tick, 1000);

// ---- 검색창: 주소를 쓰면 바로 열고, 아니면 구글 검색(form의 action) ----
$('search').addEventListener('submit', (e) => {
  const url = addressOf($('q').value);
  if (!url) return;
  e.preventDefault();
  location.href = url;
});
// 새 탭을 막 열면 커서가 크롬 주소창에 있어서, 화면을 한 번 누른 뒤부터 먹음(그 전엔 크롬 주소창 검색이 됨).
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('q').select(); }
});

// ---- 사이트 추가 ----
const showSites = () => drawSites($('mySites'), $('topSites'), () => {
  $('addForm').reset();
  $('addMsg').textContent = '';
  $('addSite').showModal();
});
$('addCancel').addEventListener('click', () => $('addSite').close());
$('addForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = addressOf($('addUrl').value);
  if (!url) { $('addMsg').textContent = '주소를 다시 확인해 주세요.'; return; }
  try {
    await addSite(url, $('addName').value);
    $('addSite').close();
  } catch (err) {
    $('addMsg').textContent = '추가하지 못했어요. 다시 해 보세요.';
  }
});
// 넣거나 뺐을 때 — 열려 있는 다른 새 탭도 같이.
chrome.storage.onChanged.addListener((changes) => { if (changes.sites) showSites(); });
showSites();

wireConnect($('connect'), start);
// 다른 탭에서 기록을 넣고 이 탭으로 돌아오면 새로 받음.
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('main').hidden) load(); });

if (await getRoom()) {
  notes = (await chrome.storage.local.get('cache')).cache || [];
  start();
} else $('connect').hidden = false;
