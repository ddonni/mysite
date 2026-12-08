// 홈 화면으로 연 아이폰에서 맨 위를 아래로 당기면 새로고침 — 다른 손동작·쓰던 글을 건드리지 않는지.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PULL, attachPullRefresh } from '../../js/shared/pullRefresh.js';

const reload = vi.fn();
const touch = (target, type, x, y, n = 1) => {
  const e = new Event(type, { bubbles: true });
  Object.defineProperty(e, 'touches', { value: type === 'touchend' ? [] : Array.from({ length: n }, () => ({ clientX: x, clientY: y })) });
  target.dispatchEvent(e);
};
const swipe = (target, dx, dy, n = 1) => {
  touch(target, 'touchstart', 100, 100, n);
  touch(target, 'touchmove', 100 + dx / 2, 100 + dy / 2, n);
  touch(target, 'touchmove', 100 + dx, 100 + dy, n);
  touch(target, 'touchend', 100 + dx, 100 + dy);
};
const $ = (s) => document.querySelector(s);

describe('당겨서 새로고침', () => {
  beforeAll(() => attachPullRefresh(reload));
  beforeEach(() => {
    reload.mockReset();
    document.body.className = '';
    document.body.innerHTML = '<main><div class="room-view"><i id="room"></i></div><div id="box"><p id="in"></p></div><input id="text"></main><div id="popup"></div>';
    window.scrollY = 0;
  });

  it('충분히 당겼다 놓으면 새로고침, 덜 당기면 표시만 사라짐', () => {
    swipe($('#room'), 5, PULL - 10);
    expect(reload).not.toHaveBeenCalled();
    expect($('.pull-refresh')).toBeNull();
    swipe($('#room'), 5, PULL + 10);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('옆으로 밀기·위로 밀기·두 손가락은 새로고침이 아님', () => {
    swipe($('#room'), 200, 100);
    swipe($('#room'), 0, -200);
    swipe($('#room'), 0, 200, 2);
    expect(reload).not.toHaveBeenCalled();
  });

  it('창이 열렸거나, 글을 쓰는 중이거나, 확대했거나, 맨 위가 아니면 안 함', () => {
    swipe($('#popup'), 0, 200);
    swipe($('#text'), 0, 200);
    for (const c of ['modal-open', 'drawer-open', 'drag-sorting']) { document.body.className = c; swipe($('#room'), 0, 200); }
    document.body.className = '';
    $('.room-view').classList.add('zoomed'); swipe($('#room'), 0, 200); $('.room-view').classList.remove('zoomed');
    $('#box').scrollTop = 30; swipe($('#in'), 0, 200);
    window.scrollY = 50; swipe($('#room'), 0, 200); window.scrollY = 0;
    $('main').insertAdjacentHTML('beforeend', '<div class="note-editor"></div>'); swipe($('#room'), 0, 200);
    expect(reload).not.toHaveBeenCalled();
  });
});
