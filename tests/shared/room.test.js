// room.js는 이 브라우저가 "내 방"으로 여기는 코드/토큰을 localStorage에
// 관리하는 모듈. 주소창 값이 모듈을 불러오는 시점에 영향을 주지 않는지도 보려고
// 시나리오마다 vi.resetModules()로 새로 불러옴.
import { beforeEach, describe, expect, it, vi } from 'vitest';

async function freshRoomModule() {
  vi.resetModules();
  return import('../../js/shared/room.js');
}

beforeEach(() => {
  localStorage.clear();
  window.history.pushState({}, '', '/');
  global.fetch = vi.fn();
});

describe('주소와 저장소의 방 정보', () => {
  it('주소의 ?code=&token=으로는 내 방이 바뀌지 않음 — 남이 만든 링크로 방을 바꿔치기할 수 없게', async () => {
    localStorage.setItem('untitled-canvas.my-room', JSON.stringify({ code: 'MINE01', token: 'tok' }));
    window.history.pushState({}, '', '/index.html?code=other1&token=other-tok');

    const { getStoredRoom } = await freshRoomModule();

    expect(getStoredRoom()).toEqual({ code: 'MINE01', token: 'tok' });
  });

  it('저장된 방 코드에 영문·숫자가 아닌 글자가 있으면 없는 것으로 봄', async () => {
    localStorage.setItem('untitled-canvas.my-room', JSON.stringify({ code: '<I>X</I>', token: 'tok' }));

    const { getStoredRoom, getMyRoom, GUEST } = await freshRoomModule();

    expect(getStoredRoom()).toBeNull();
    expect(await getMyRoom()).toBe(GUEST);
  });
});

describe('getStoredRoom / adoptRoom', () => {
  it('adoptRoom으로 저장한 값을 getStoredRoom이 그대로 돌려줌', async () => {
    const { getStoredRoom, adoptRoom } = await freshRoomModule();

    expect(getStoredRoom()).toBeNull();
    adoptRoom({ code: 'ZZZ111', token: 'tok' });
    expect(getStoredRoom()).toEqual({ code: 'ZZZ111', token: 'tok' });
  });
});

describe('getMyRoom', () => {
  it('이미 저장된 방이 있으면 fetch 없이 그 방을 돌려줌', async () => {
    const { getStoredRoom, adoptRoom, getMyRoom } = await freshRoomModule();
    adoptRoom({ code: 'MINE01', token: 'tok' });

    const room = await getMyRoom();

    expect(room).toEqual(getStoredRoom());
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('저장된 방이 없으면 방을 만들지 않고 손님(GUEST)을 돌려줌 — 서버에 아무것도 안 물음', async () => {
    const { getMyRoom, getStoredRoom, GUEST } = await freshRoomModule();
    const room = await getMyRoom();
    expect(room).toBe(GUEST);
    expect(room).toEqual({ code: null, token: null, guest: true });
    expect(getStoredRoom()).toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

describe('getViewingRoomCode', () => {
  it('?room=이 없으면 내 방 코드를 그대로 돌려줌', async () => {
    const { getViewingRoomCode } = await freshRoomModule();
    expect(getViewingRoomCode('MINE01')).toBe('MINE01');
  });

  it('?room=이 있으면 그 코드를 대문자로 돌려줌(내 방과 달라도)', async () => {
    window.history.pushState({}, '', '/library.html?room=abcdef');
    const { getViewingRoomCode } = await freshRoomModule();
    expect(getViewingRoomCode('MINE01')).toBe('ABCDEF');
  });
});

describe('roomLink', () => {
  it('내 방을 보는 중이면 ?room=을 안 붙임', async () => {
    const { roomLink } = await freshRoomModule();
    expect(roomLink('library', 'MINE01', 'MINE01')).toBe('library');
  });

  it('남의 방을 보는 중이면 ?room=을 붙임', async () => {
    const { roomLink } = await freshRoomModule();
    expect(roomLink('library', 'OTHER1', 'MINE01')).toBe('library?room=OTHER1');
  });

  it('이미 쿼리가 있는 주소엔 &로 붙임(상단 메뉴의 library?cat=book)', async () => {
    const { roomLink } = await freshRoomModule();
    expect(roomLink('library?cat=book', 'OTHER1', 'MINE01')).toBe('library?cat=book&room=OTHER1');
    expect(roomLink('library?cat=book', 'MINE01', 'MINE01')).toBe('library?cat=book');
  });
});
