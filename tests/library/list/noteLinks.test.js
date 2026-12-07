// 기록 글 속 주소 — 누를 수 있는 링크로, 나머지 글은 그대로(HTML은 글자로).
import { expect, it, vi } from 'vitest';
import { createBoardPanel, linkedHtml } from '../../../js/library/list/noteBoards.js';

it('주소만 링크로 바꾸고 긴 주소는 앞부분만 보임', () => {
  const box = document.createElement('div');
  const long = `https://www.shop.test/${'a'.repeat(60)}`;
  box.innerHTML = linkedHtml(`<b>250</b>\n${long}\njavascript:alert(1)`);
  const links = box.querySelectorAll('a');
  expect(links).toHaveLength(1);
  expect(links[0].getAttribute('href')).toBe(long);
  expect(links[0].textContent).toHaveLength(40);
  expect(box.querySelector('b')).toBeNull();
  expect(box.textContent).toContain('<b>250</b>');
});

it('링크를 눌러도 줄이 펼쳐지거나 접히지 않음', () => {
  const panel = createBoardPanel({ toggle: vi.fn() });
  panel.show('buy', [{ id: 1, cat: 'note', kind: 'buy', title: '신발', memo: 'https://shop.test/1', date: '2026-12-07' }]);
  const link = panel.el.querySelector('.bd-link');
  link.addEventListener('click', (e) => e.preventDefault());
  link.click();
  expect(panel.el.querySelector('.bd-row').classList.contains('open')).toBe(false);
  panel.el.querySelector('.bd-memo').click();
  expect(panel.el.querySelector('.bd-row').classList.contains('open')).toBe(true);
});
