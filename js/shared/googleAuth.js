// 구글 로그인 — 2026-12-03부터 기록을 쓰려면 필수(보는 건 로그인 없이). 처음 오는 사람(이 브라우저에
// 방이 없는 손님)은 로그인하면 서버가 그 계정의 방을 돌려주거나 새로 만들어 줌. 이미 방이 있는
// 브라우저(예전에 로그인 없이 만든 방)는 지금처럼 그 방에 계정을 연결하거나, 계정에 연결된 방을 되찾음. 서버(POST /api/auth/google)
// 가 "이 구글 계정이 이미 어떤 방에 연결돼 있으면 그 방을 돌려주고,
// 아니면 지금 브라우저가 갖고 있는 방에 새로 연결"을 한 번에 처리해줘서,
// 버튼도 콜백도 하나로 끝남 — "연결하기"/"복구하기" 버튼을 따로 안 둠.
import { API_BASE, GOOGLE_CLIENT_ID } from './config.js';
import { getStoredRoom, adoptRoom } from './room.js';
import { escapeHtml } from './dom.js';
import { isInAppBrowser } from './inAppBrowser.js';

// index.html이 <script src=".../gsi/client">를 THREE.js처럼 모듈
// 스크립트보다 먼저 (async/defer 없이) 불러와서, 이 모듈이 실행되는
// 시점엔 전역 google이 이미 준비돼 있음.
function renderGoogleButton(containerEl) {
  if (!GOOGLE_CLIENT_ID || typeof google === 'undefined' || !containerEl) return; // 설정 안 했으면 버튼 자체를 안 띄움
  // 카톡·인스타 웹뷰에선 구글이 로그인을 막아서 눌러도 오류 화면만 뜸 —
  // 버튼 대신 어디서 하면 되는지 알려줌.
  if (isInAppBrowser()) {
    containerEl.innerHTML = '<span class="google-linked">구글 계정 연동은 크롬·사파리에서 할 수 있어요</span>';
    return;
  }

  google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: handleCredential });
  // 버튼 글자는 구글이 정한 몇 가지 중에서만 고를 수 있어서("연동"은 없음) "Google 계정으로 로그인"
  // 그대로 둠(사용자 결정). "구글 계정 연동"이라는 제목은 버튼 위에 따로 있음(roomSettings.js).
  google.accounts.id.renderButton(containerEl, { type: 'standard', theme: 'outline', size: 'medium', text: 'signin_with' });
}

// 이미 이 방에 구글 계정이 연동돼 있으면 로그인 버튼 대신 어느 계정인지
// 보여주고, 아직이면 기존처럼 로그인 버튼을 그림. 소유자만 자기 방의
// 연동 상태를 볼 수 있으므로(room.js의 mine 토큰 필요) 남의 방을 보는
// 중엔 호출하지 않아야 함. unlinkEl을 주면 연동된 상태일 때 거기에
// "연동 해제"를 눈에 안 띄게 따로 둠.
export function initGoogleAuth(containerEl, mine, unlinkEl) {
  if (!GOOGLE_CLIENT_ID || !containerEl || !mine) return;
  // 손님(내 기록 없음)은 물어볼 방이 없으니 바로 로그인 버튼.
  if (!mine.code) { renderGoogleButton(containerEl); return; }

  fetch(`${API_BASE}/api/rooms/${mine.code}/google`, { headers: { 'X-Room-Token': mine.token } })
    .then((res) => (res.ok ? res.json() : null))
    .then((status) => {
      if (status && status.linked) {
        containerEl.innerHTML = `<span class="google-linked">${escapeHtml(status.email || '')} 계정과 연동됨</span>`;
        if (unlinkEl) renderUnlink(unlinkEl, mine);
        return;
      }
      renderGoogleButton(containerEl);
    })
    .catch(() => renderGoogleButton(containerEl)); // 상태 조회 실패해도 로그인은 계속 가능해야 함
}

// 연동 해제 — 자주 쓰는 기능도 아니고 잘못 누르면 곤란해서, 화면 아래쪽에
// 작고 흐린 글자로만 두고 누르면 한 번 더 확인함. 방과 기록은 그대로이고
// 구글 계정과의 연결만 끊김(서버가 sub/이메일만 지움).
function renderUnlink(unlinkEl, mine) {
  unlinkEl.innerHTML = '<button type="button" class="google-unlink">구글 계정 연동 해제</button>';
  unlinkEl.querySelector('button').addEventListener('click', () => {
    if (!confirm('구글 계정 연동을 해제할까요?\n해제하면 이 계정으로는 이 기록을 다시 불러올 수 없어요. (기록은 그대로예요)')) return;
    fetch(`${API_BASE}/api/rooms/${mine.code}/google`, { method: 'DELETE', headers: { 'X-Room-Token': mine.token } })
      .then((res) => (res.ok ? window.location.reload() : Promise.reject()))
      .catch(() => alert('연동 해제에 실패했어요. 잠시 후 다시 시도해주세요.'));
  });
}

function handleCredential(response) {
  const stored = getStoredRoom();
  fetch(`${API_BASE}/api/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id_token: response.credential,
      current_code: stored && stored.code,
      current_token: stored && stored.token,
    }),
  })
    .then((res) => (res.ok ? res.json() : Promise.reject()))
    .then(({ code, token, linked_new, current_empty, created }) => {
      // 손님(이 브라우저에 방이 없음)이 로그인 — 계정의 방(있던 것이든 새로 만든 것이든)으로 바로 들어감.
      if (!stored) {
        adoptRoom({ code, token });
        window.location.reload();
        return;
      }
      // 저장돼 있던 방 token이 틀려서(다른 기기에서 바뀌었거나 지워진 방) 서버가 이 계정의 새 방을 만든 경우.
      if (created) {
        adoptRoom({ code, token });
        alert('이 브라우저에 저장된 기록 정보가 맞지 않아, 이 구글 계정으로 새 기록을 만들었어요.');
        window.location.reload();
        return;
      }
      if (linked_new) {
        // 처음 연결된 것 — 지금 방은 그대로지만 token은 바뀜(서버가 구글 계정으로
        // 다시 만들 수 있는 token으로 교체, 백엔드 crud.linked_token). 그래서 응답의
        // token을 꼭 저장해야 함 — 안 그러면 이 브라우저가 옛 token을 들고 있다가 403.
        // 새로고침해서 로그인 버튼이 "연동됨" 표시로 곧바로 바뀌게 함.
        adoptRoom({ code, token });
        alert('구글 계정을 연동했어요. 다른 기기에서도 이 계정으로 연동하면 내 기록을 불러올 수 있어요.');
        window.location.reload();
        return;
      }
      if (stored && stored.code === code) {
        // 같은 방이어도 token은 저장 — 예전에 연결해 둔 방은 이때 한 번 새 token으로 바뀜.
        adoptRoom({ code, token });
        alert('이미 이 기록에 연결된 계정이에요.');
        return;
      }
      // 이미 다른 방에 연결된 계정으로 로그인한 경우. 새 브라우저가 저절로
      // 만든 빈 방이면(current_empty) 잃을 게 없으니 묻지 않고 바로 넘어감 —
      // 새 기기에서 로그인한 사람 대부분이 이 경우. 기록이 있는 방이면 그
      // 기록을 두고 가는 되돌리기 어려운 전환이라 한 번 확인함.
      if (stored && current_empty !== true) {
        const ok = confirm(
          `이 구글 계정에는 다른 기록(${code})이 연결돼 있어요.\n` +
          `불러오면 지금 이 브라우저의 기록(${stored.code})은 더 이상 볼 수 없어요.\n\n` +
          '[확인] 연결된 기록 불러오기\n[취소] 지금 기록에 그대로 있기',
        );
        if (!ok) {
          alert(
            `지금 기록(${stored.code})에 그대로 있어요.\n` +
            `이 구글 계정은 기록 ${code}에 연결돼 있어서, 지금 기록은 다른 구글 계정으로만 연결할 수 있어요.`,
          );
          return;
        }
      }
      adoptRoom({ code, token });
      alert(`구글 계정에 연결된 기록(${code})을 불러왔어요.`);
      window.location.reload();
    })
    .catch(() => alert('구글 계정 연동에 실패했어요. 잠시 후 다시 시도해주세요.'));
}
