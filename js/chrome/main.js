// 크롬 확장 프로그램 설치 방법(chrome.html, 2026-12-08 사용자 요청) — 글은 html에 있고, 여기선 주소 복사와 지금 버전만.
// chrome:// 주소는 크롬이 링크로 못 열게 해서 복사해 붙여 넣게 함.
import { initRoomNav } from '../shared/roomNav.js';
import { wireCopyButtons } from '../shared/voiceShortcut.js';

const $ = (id) => document.getElementById(id);
$('notDesktop').hidden = !/Android|iPhone|iPad|Mobile/.test(navigator.userAgent);
wireCopyButtons(document.querySelector('.guide'), { address: 'chrome://extensions' });
fetch('extension/manifest.json').then((res) => (res.ok ? res.json() : null)).then((m) => {
  if (!m) return;
  $('version').textContent = `지금 버전 ${m.version}`;
  $('version').hidden = false;
}).catch(() => {});

initRoomNav({ navEl: document.querySelector('.site-nav'), currentPage: 'chrome' }).then(({ readOnly, guest }) => {
  document.body.classList.toggle('read-only', readOnly);
  if (readOnly) document.querySelector('.site-nav > .home-link').lastChild.textContent = '방';
  $('myRoomCta').hidden = !readOnly;
  $('forGuest').hidden = !guest;
});
