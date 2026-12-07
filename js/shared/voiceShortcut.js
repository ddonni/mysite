// ☰ 서랍의 "아이폰 단축어" — 아이폰 동작 버튼(또는 뒷면 탭)으로 말하면 사이트를 열지 않고 ?!에 바로 저장되는
// 단축어(2026-12-03 사용자 요청)에 넣을 방 코드·토큰을 복사하게 해 줌. 단축어는 사용자가 단축어 앱으로 만든
// 틀을 iCloud 링크로 나눠 줌(가져오기 질문으로 코드·토큰을 물어봄) — 그 링크가 SHORTCUT_URL(config.js),
// 비어 있으면 "단축어 받기"를 안 띄움. 단축어가 보내는 요청: POST /api/rooms/{코드}/records,
// 헤더 X-Room-Token, 본문 {"cat":"note","title":"음성","memo":받아쓴 글}. 내 방일 때만(roomSettings.js가 부름).
import { copyToClipboard } from './dom.js';
import { SHORTCUT_URL } from './config.js';

// root 안의 [data-copy="code" | "token"] 버튼을 누르면 내 코드·토큰을 복사(설정 방법 페이지 js/shortcut/main.js도 씀).
export function wireCopyButtons(root, mine) {
  root.querySelectorAll('[data-copy]').forEach((btn) => {
    const label = btn.textContent;
    btn.addEventListener('click', () => {
      copyToClipboard(mine[btn.dataset.copy])
        .then(() => { btn.textContent = '복사됨'; setTimeout(() => { btn.textContent = label; }, 1500); })
        .catch(() => {});
    });
  });
}

export function renderVoiceShortcut(el, mine, shortcutUrl = SHORTCUT_URL) {
  el.innerHTML = `
    <div class="drawer-section-title">아이폰 단축어</div>
    <p class="shortcut-hint">버튼 하나로 말하면 기록에 바로 저장돼요. 단축어를 추가할 때 묻는 코드와 토큰을 여기서 복사하세요.</p>
    <div class="shortcut-row">
      <button type="button" class="shortcut-copy" data-copy="code">코드 복사</button>
      <button type="button" class="shortcut-copy" data-copy="token">토큰 복사</button>
      ${shortcutUrl ? '<a class="shortcut-get" target="_blank" rel="noopener">단축어 받기</a>' : ''}
      ${shortcutUrl ? '<a class="shortcut-get shortcut-guide" href="shortcut">설정 방법</a>' : ''}
    </div>
    <p class="shortcut-warn">토큰은 내 기록의 비밀번호예요. 남에게 보여 주지 마세요.</p>`;
  const get = el.querySelector('.shortcut-get');
  if (get) get.href = shortcutUrl;
  wireCopyButtons(el, mine);
}
