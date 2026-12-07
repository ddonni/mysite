// 아이폰 단축어 설정 방법(shortcut.html, 2026-12-07 사용자 요청) — 글은 html에 있고, 여기선 내 코드·토큰 복사와 단축어
// 링크만 채움. ?room=으로 남의 방을 보다 왔어도 늘 이 브라우저의 내 코드·토큰. 토큰은 화면에 안 적고 복사만.
import { initRoomNav } from '../shared/roomNav.js';
import { SHORTCUT_URL } from '../shared/config.js';
import { wireCopyButtons } from '../shared/voiceShortcut.js';

const $ = (id) => document.getElementById(id);
$('getShortcut').href = SHORTCUT_URL;
$('notIphone').hidden = /iPhone/.test(navigator.userAgent);

initRoomNav({ navEl: document.querySelector('.site-nav'), currentPage: 'shortcut' }).then(({ mine, readOnly, guest }) => {
  document.body.classList.toggle('read-only', readOnly);
  if (readOnly) document.querySelector('.site-nav > .home-link').lastChild.textContent = '방';
  $('myRoomCta').hidden = !readOnly;
  $('forGuest').hidden = !guest;
  $('forOwner').hidden = guest;
  if (guest) return;
  $('myCode').textContent = mine.code;
  wireCopyButtons($('forOwner'), mine);
});
