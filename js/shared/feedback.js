// 모든 페이지 상단 메뉴의 "의견 보내기" — 피드백을 카톡으로 따로 받아 손으로
// 옮겨 적던 걸 사이트 안에서 바로 받으려고 만듦. 백엔드 POST /api/feedback에
// 저장만 하고, 읽는 건 운영자 전용 페이지(admin.html, 구글 로그인)에서.
//
// 페이지마다 main.js가 따로라서, 각 html이 이 파일을 <script type="module">로
// 따로 불러옴 — 페이지 본체 스크립트가 실패해도 의견은 보낼 수 있게.
// 창(dialog)은 처음 누를 때 여기서 만들어 body에 붙임.
import { trackBackdropPress } from './dom.js';
import { API_BASE } from './config.js';
import { getStoredRoom, getViewingRoomCode } from './room.js';

// 백엔드 schemas.FeedbackIn의 길이 제한과 같아야 함.
export const MESSAGE_MAX = 1000;
export const NAME_MAX = 30;

// 서버 응답을 화면 문구로 바꿈. 429는 IP당 한 시간 60개 제한(백엔드 main.py).
export function errorMessage(status) {
  if (status === 429) return '짧은 시간에 너무 많이 보내셨습니다. 잠시 후 다시 보내 주세요.';
  return '보내지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

// 성공하면 resolve, 실패하면 화면에 보여줄 문구를 담아 reject.
// page/room_code는 "어느 화면·어느 방을 보다가 썼는지" 맥락용.
export function sendFeedback({ message, name }) {
  const stored = getStoredRoom();
  const body = {
    message,
    name: name || null,
    page: location.pathname,
    room_code: getViewingRoomCode(stored ? stored.code : null) || null,
  };
  return fetch(API_BASE + '/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).then(
    (res) => { if (!res.ok) throw new Error(errorMessage(res.status)); },
    () => { throw new Error(errorMessage(0)); },
  );
}

function buildDialog() {
  const dialog = document.createElement('div');
  dialog.className = 'feedback-dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'feedbackTitle');
  dialog.hidden = true;
  dialog.innerHTML = `
    <form class="feedback-card" novalidate>
      <h2 id="feedbackTitle">의견 보내기</h2>
      <p class="feedback-lead">있었으면 하는 기능, 불편했던 점 등 무엇이든 편하게 적어 주세요. 개발자만 읽습니다.</p>
      <label class="feedback-field">
        <span>내용</span>
        <textarea name="message" rows="5" maxlength="${MESSAGE_MAX}" placeholder="예: 기록을 별점순으로도 볼 수 있으면 좋겠습니다"></textarea>
      </label>
      <label class="feedback-field">
        <span>이름 (선택)</span>
        <input type="text" name="name" maxlength="${NAME_MAX}" autocomplete="nickname" placeholder="적어 주시면 나중에 더 여쭤볼 수 있습니다">
      </label>
      <p class="feedback-status" role="status" aria-live="polite"></p>
      <div class="feedback-actions">
        <button type="button" class="feedback-cancel">닫기</button>
        <button type="submit" class="feedback-send">보내기</button>
      </div>
      <!-- 보낸 뒤 — 입력 칸 대신 이것만 보임(.done). 예전엔 아래 작은 초록 글씨만 1.5초 뜨고 창이
           저절로 닫혀서, 폰에선 보내졌는지 알아채기 어려웠음(사용자 피드백). 직접 닫을 때까지 둠. -->
      <div class="feedback-done" role="status">
        <div class="feedback-done-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7"/></svg></div>
        <p class="feedback-done-title">감사합니다! 잘 받았습니다.</p>
        <p class="feedback-done-sub">보내 주신 의견은 개발자만 읽습니다.</p>
        <div class="feedback-actions">
          <button type="button" class="feedback-again">하나 더 보내기</button>
          <button type="button" class="feedback-done-close">닫기</button>
        </div>
      </div>
    </form>`;
  document.body.appendChild(dialog);
  return dialog;
}

// 창 상태는 모듈 하나에 하나 — 상단 메뉴 서랍(roomNav.js)도 같은 창을 openFeedback()으로 엶.
let dialog = null;
let returnFocus = null;

function close() {
  if (!dialog || dialog.hidden) return;
  dialog.hidden = true;
  if (returnFocus && returnFocus.focus) returnFocus.focus();
}

function setup() {
  dialog = buildDialog();
  const form = dialog.querySelector('form');
  const messageEl = form.elements.message;
  const nameEl = form.elements.name;
  const statusEl = dialog.querySelector('.feedback-status');
  const sendBtn = dialog.querySelector('.feedback-send');

  dialog.querySelector('.feedback-cancel').addEventListener('click', close);
  dialog.querySelector('.feedback-done-close').addEventListener('click', close);
  dialog.querySelector('.feedback-again').addEventListener('click', () => {
    dialog.classList.remove('done');
    messageEl.focus();
  });
  // 카드 바깥(어두운 배경)을 눌러도 닫힘. 쓰던 내용은 그대로 남아 있음.
  const pressedOut = trackBackdropPress(dialog);
  dialog.addEventListener('click', (e) => { if (e.target === dialog && pressedOut()) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const message = messageEl.value.trim();
    if (!message) {
      statusEl.textContent = '내용을 적어 주세요.';
      statusEl.dataset.kind = 'error';
      messageEl.focus();
      return;
    }
    sendBtn.disabled = true;
    statusEl.textContent = '보내는 중…';
    statusEl.dataset.kind = '';
    sendFeedback({ message, name: nameEl.value.trim() })
      .then(() => {
        form.reset();
        statusEl.textContent = '';
        statusEl.dataset.kind = '';
        dialog.classList.add('done');
        dialog.querySelector('.feedback-done-close').focus();
      })
      .catch((err) => {
        statusEl.textContent = err.message;
        statusEl.dataset.kind = 'error';
      })
      .finally(() => { sendBtn.disabled = false; });
  });
}

// 의견 창을 엶(처음 부를 때 창을 만듦). 서랍은 페이지가 뜬 뒤에 만들어져서 아래
// initFeedback의 버튼 연결에 안 걸리므로, roomNav.js가 이 함수를 직접 부름.
export function openFeedback() {
  if (!dialog || !dialog.isConnected) setup();
  returnFocus = document.activeElement;
  // 보내고 닫은 뒤 다시 열면 "보냈어요" 화면 대신 빈 입력 칸부터(실패 문구는 남겨 둠).
  dialog.classList.remove('done');
  dialog.hidden = false;
  dialog.querySelector('textarea').focus();
}

// 페이지에 처음부터 있는 [data-feedback-open] 버튼에 연결.
export function initFeedback() {
  document.querySelectorAll('[data-feedback-open]').forEach((btn) => btn.addEventListener('click', openFeedback));
}

initFeedback();
