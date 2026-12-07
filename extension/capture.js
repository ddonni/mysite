// "기록에 추가" 작은 창 — 종류를 누르면 그 종류로 저장. AI로 나누기는 뺌(2026-12-07 사용자 결정 — 화면을 보며 바로 고르니까).
import { addNote, getRoom, uploadPhoto, wireConnect } from './api.js';
import { KINDS, kindLabel, noteBody, textRoom, youtubeUrl } from './note.js';
import { askReadAll, canReadAll, loadPhoto } from './photo.js';

const $ = (id) => document.getElementById(id);
const id = new URLSearchParams(location.search).get('id');
const draft = (await chrome.storage.session.get(id))[id] || { url: '', text: '', photo: '', photoOn: false };
// 유튜브는 사이트가 영상 썸네일을 보여 주니 페이지 사진은 필요 없음.
if (youtubeUrl(draft.url) && !draft.photoOn) draft.photo = '';

let file = null; // 받아서 줄인 사진
let uploaded = null; // 올린 주소 — 저장만 실패했을 때 두 번 올리지 않게
let needsAsk = false; // 크롬에 사진 권한을 물어야 하는지
let loading = null;
let saving = false;

const say = (text) => { $('msg').textContent = text; };
const photoError = () => Object.assign(new Error('no photo'), { code: 'photo' });

function paintUrl() {
  $('source').hidden = !draft.url;
  $('text').maxLength = textRoom(draft.url);
  if (!draft.url) return;
  $('url').href = draft.url;
  $('url').textContent = draft.url.replace(/^https?:\/\/(www\.)?/, '');
}

// 사진을 미리 받아 둠 — 못 받으면 저장할 때 권한을 물을지 정함.
function preparePhoto() {
  if (file || loading) return;
  loading = loadPhoto(draft.photo, draft.tabId).catch(() => null).then(async (f) => {
    file = f;
    needsAsk = !f && !(await canReadAll());
    if (f || saving || !$('photoOn').checked) return;
    say(needsAsk
      ? '저장할 때 사진을 가져와도 되는지 크롬이 물어봐요. 처음 한 번만 허용하면 돼요.'
      : '이 사진은 가져올 수 없어요. 사진을 빼고 저장해 주세요.');
  }).finally(() => { loading = null; });
}

async function photoUrl() {
  if (uploaded) return uploaded;
  // 권한 창은 누른 직후에만 띄울 수 있음 — 이미 다 받아 봤으면 기다리지 않고 바로 물음.
  if (loading) await loading;
  if (needsAsk) {
    if (!(await askReadAll())) throw photoError();
    needsAsk = false;
    preparePhoto();
    await loading;
  }
  if (!file) throw photoError();
  uploaded = await uploadPhoto(file);
  return uploaded;
}

function setSaving(on) {
  saving = on;
  document.querySelectorAll('#kinds button, #text, #photoOn, #urlOff').forEach((el) => { el.disabled = on; });
}

async function save(kind) {
  if (saving) return;
  const withPhoto = !!draft.photo && $('photoOn').checked;
  const values = { text: $('text').value, url: draft.url, kind };
  if (!noteBody({ ...values, photo_url: withPhoto ? draft.photo : null })) {
    say('남길 내용을 적어 주세요.');
    return;
  }
  setSaving(true);
  say('저장하는 중…');
  try {
    const body = noteBody({ ...values, photo_url: withPhoto ? await photoUrl() : null });
    await addNote(body);
    await chrome.storage.session.remove(id);
    say(`${kindLabel(kind)}에 저장했어요.`);
    setTimeout(() => window.close(), 900);
  } catch (e) {
    setSaving(false);
    if (e.code === 'login') {
      $('connect').hidden = false;
      say('먼저 위에서 연결해 주세요.');
    } else if (e.code === 'photo') say('사진을 가져오지 못했어요. 사진을 빼면 저장할 수 있어요.');
    else say('저장하지 못했어요. 잠시 후 다시 해 보세요.');
  }
}

KINDS.forEach((k) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn';
  b.textContent = k.label;
  b.addEventListener('click', () => save(k.key));
  $('kinds').append(b);
});

const room = textRoom(draft.url);
$('text').value = draft.text.slice(0, room);
if (draft.text.length > room) say(`글이 길어서 앞에서 ${room}자까지만 담았어요.`);
paintUrl();
$('urlOff').addEventListener('click', () => { draft.url = ''; paintUrl(); $('text').focus(); });
// isComposing: 한글을 조합하는 중의 Esc는 조합 취소.
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing) window.close(); });

if (draft.photo) {
  $('photo').hidden = false;
  $('preview').addEventListener('error', () => { $('preview').hidden = true; });
  $('preview').src = draft.photo;
  $('photoOn').checked = draft.photoOn;
  $('photoOn').addEventListener('change', () => { say(''); if ($('photoOn').checked) preparePhoto(); });
  if (draft.photoOn) preparePhoto();
}
wireConnect($('connect'), () => {
  $('connect').hidden = true;
  say('연결했어요. 이제 저장할 수 있어요.');
  $('text').focus();
});
if (!(await getRoom())) $('connect').hidden = false;
// 이어서 한마디 덧붙이기 좋게 글 끝에.
$('text').focus();
$('text').setSelectionRange($('text').value.length, $('text').value.length);
