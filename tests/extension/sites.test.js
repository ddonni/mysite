// 새 탭의 사이트 아이콘 — 직접 넣은 것만 보이고(크롬 북마크는 안 씀), 자주 가는 사이트와 안 겹치기, 검색창의 주소 알아보기.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { addressOf, addSite, drawSites } from '../../extension/sites.js';

let store;
let chromeStub;
beforeEach(() => {
  document.body.innerHTML = '<nav id="b"></nav><nav id="t"></nav>';
  store = {};
  chromeStub = {
    storage: { local: { get: async (k) => ({ [k]: store[k] }), set: async (v) => { Object.assign(store, v); } } },
    topSites: { get: async () => [{ title: 'a', url: 'https://www.naver.com' }, { title: '깃허브', url: 'https://github.com/' }, { title: 'x', url: 'chrome://flags' }] },
    runtime: { getURL: (p) => `chrome-extension://x${p}` },
  };
  vi.stubGlobal('chrome', chromeStub);
});
afterEach(() => vi.unstubAllGlobals());
const $ = (id) => document.getElementById(id);
const names = (id) => [...$(id).querySelectorAll('.tile-name')].map((e) => e.textContent);
const draw = (onAdd = () => {}) => drawSites($('b'), $('t'), onAdd);

it('처음엔 "추가"만, 넣은 사이트는 넣은 순서대로', async () => {
  const onAdd = vi.fn();
  await draw(onAdd);
  expect(names('b')).toEqual(['추가']);
  $('b').querySelector('button').click();
  expect(onAdd).toHaveBeenCalled();
  await addSite('https://naver.com/', '네이버');
  await addSite('https://claude.ai/', ' ');
  await draw();
  expect(names('b')).toEqual(['네이버', 'claude.ai', '추가']);
  expect(names('t')).toEqual(['깃허브']); // 넣은 네이버와 chrome:// 주소는 빠짐
});

it('같은 주소는 두 번 안 들어가고, ×로 뺌', async () => {
  await addSite('https://naver.com/', '네이버');
  await addSite('https://www.naver.com', 'NAVER');
  expect(store.sites.map((s) => s.title)).toEqual(['NAVER']);
  await draw();
  $('b').querySelector('.tile-x').click();
  await vi.waitFor(() => expect(store.sites).toEqual([]));
});

it('자주 가는 사이트 권한이 아직 없어도 넣은 사이트는 보임', async () => {
  delete chromeStub.topSites;
  await addSite('https://naver.com/', '네이버');
  await draw();
  expect(names('b')).toEqual(['네이버', '추가']);
  expect($('t').hidden).toBe(true);
});

it('검색창 — 주소면 열고, 아니면 검색', () => {
  expect(addressOf(' naver.com ')).toBe('https://naver.com/');
  expect(addressOf('github.com/a?b=1')).toBe('https://github.com/a?b=1');
  expect(addressOf('localhost:5500/x')).toBe('http://localhost:5500/x');
  expect(addressOf('127.0.0.1')).toBe('http://127.0.0.1/');
  ['날씨', 'node.js', '3.14', 'naver.com 후기', 'javascript:alert(1)', 'a@b.com', ''].forEach((t) => expect(addressOf(t), t).toBeNull());
});
