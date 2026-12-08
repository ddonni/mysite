// 아이폰 홈 화면에 추가해서 연 사이트 — 맨 위에서 아래로 당기면 새로고침(2026-12-08 사용자 "홈 화면으로 쓰는데
// 새로고침이 어렵네"). 홈 화면으로 열면 주소창·새로고침 버튼이 없고, 아이폰은 당겨서 새로고침도 안 해 줌.
// 브라우저로 열었을 때와 안드로이드는 원래 되므로 손대지 않음(navigator.standalone은 아이폰·아이패드에만 있음).
// 모양(동그라미)도 여기서 바로 줌 — 캐시 때문에 CSS와 JS가 다른 버전으로 섞여도 안 깨지게.
export const PULL = 90; // 이만큼(px) 당겼다 놓으면 새로고침
const DECIDE = 10; // 이만큼 움직였을 때 아래로 당기는 건지 정함

// 지금 여기서 당겨도 되는지 — 창·서랍이 열렸거나, 글을 쓰는 중이거나(새로고침하면 날아감), 방을 확대했거나(끌기 = 보는
// 자리 옮기기), 안에서 따로 스크롤되는 칸이 아직 맨 위가 아니면 안 됨. 떠 있는 창들은 본문(main·머리말·위 줄) 밖에 있음.
function canPull(target) {
  if (window.scrollY > 0 || !target.closest) return false;
  if (document.body.matches('.modal-open, .drawer-open, .drag-sorting')) return false;
  if (document.querySelector('.note-editor')) return false;
  if (!target.closest('main, .profile-head, .site-nav') || target.closest('input, textarea, select, [contenteditable="true"], .room-view.zoomed')) return false;
  for (let el = target; el && el !== document.body; el = el.parentElement) if (el.scrollTop > 0) return false;
  return true;
}

export function attachPullRefresh(reload = () => window.location.reload()) {
  let pull = null; // { x, y, on } — on = 아래로 당기는 걸로 정해짐
  let badge = null;
  const show = (dy) => {
    if (!badge) {
      badge = document.createElement('div');
      badge.className = 'pull-refresh';
      badge.setAttribute('aria-hidden', 'true');
      badge.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 3v4h-4"/></svg>';
      badge.style.cssText = 'position:fixed;left:50%;top:env(safe-area-inset-top,0px);z-index:95;width:40px;height:40px;margin-left:-20px;display:flex;align-items:center;justify-content:center;border-radius:50%;background:#fff;color:#17181C;box-shadow:0 2px 10px rgba(23,24,28,.25);pointer-events:none';
      document.body.appendChild(badge);
    }
    const k = Math.min(1, dy / PULL);
    badge.style.transform = `translateY(${-44 + k * 64}px) rotate(${k * 270}deg)`;
    badge.style.opacity = k < 1 ? String(0.3 + k * 0.4) : '1'; // 다 당기면 또렷해짐 = 놓으면 새로고침
  };
  const cancel = () => { pull = null; if (badge) { badge.remove(); badge = null; } };

  document.addEventListener('touchstart', (e) => {
    cancel();
    if (e.touches.length !== 1 || !canPull(e.target)) return;
    pull = { x: e.touches[0].clientX, y: e.touches[0].clientY, on: false };
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!pull) return;
    // 카드를 꾹 눌러 끌기 시작했거나 손가락이 늘었으면 그만.
    if (e.touches.length !== 1 || document.body.classList.contains('drag-sorting') || window.scrollY > 0) { cancel(); return; }
    const dx = e.touches[0].clientX - pull.x;
    const dy = e.touches[0].clientY - pull.y;
    if (!pull.on) {
      if (Math.hypot(dx, dy) < DECIDE) return;
      if (dy < Math.abs(dx) * 1.5) { cancel(); return; } // 옆으로(방 벽 넘기기·카테고리 줄) 또는 위로
      pull.on = true;
    }
    pull.dy = dy;
    show(Math.max(0, dy));
  }, { passive: true });
  document.addEventListener('touchend', () => {
    const go = pull && pull.on && pull.dy >= PULL;
    if (!go) { cancel(); return; }
    pull = null;
    reload();
  });
  document.addEventListener('touchcancel', cancel);
}

if (window.navigator.standalone === true) attachPullRefresh();
