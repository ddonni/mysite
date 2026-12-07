// 카드 순서 — 정한 순서(pos)대로, 새 작품은 맨 앞, 안 정했으면 무작위. 끌어서 옮기면 작품 전부의 순서를 저장하고,
// 카테고리 안에서 옮겨도 다른 카테고리의 순서는 그대로. 남의 기록·그냥 누르기·Esc는 순서를 안 바꿈.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { arrange, createList, moveInOrder } from '../../../js/library/list.js';

const ids = (list) => list.map((i) => i.id);
const work = (id, cat, pos) => ({ id, cat, title: `작품${id}`, rating: 4, pos });

describe('순서', () => {
  it('정한 순서대로, 그 뒤에 넣은 새 작품은 맨 앞에 최신순', () => {
    expect(ids(arrange([work(1, 'book', 1), work(2, 'book', 0), work(8, 'book', null), work(9, 'book')], 5))).toEqual([9, 8, 2, 1]);
  });

  it('카테고리 안에서 옮기기 — 다른 작품끼리의 순서는 그대로', () => {
    expect(moveInOrder([1, 2, 3, 4, 5], 5, 1)).toEqual([5, 1, 2, 3, 4]);
    expect(moveInOrder([1, 2, 3, 4, 5], 1, null, 3)).toEqual([2, 3, 1, 4, 5]); // 보이는 것 중 맨 뒤(3) 다음
    expect(moveInOrder([1, 2], 1, null, 2)).toEqual([2, 1]);
  });
});

describe('끌어서 옮기기', () => {
  // 놓은 뒤 클릭 막기(setTimeout 0)가 다음 테스트로 안 넘어가게 한 박자 기다림.
  afterEach(async () => { delete document.elementFromPoint; vi.useRealTimers(); await new Promise((r) => setTimeout(r, 0)); });
  const ptr = (target, type, x, extra = {}) => {
    const e = new MouseEvent(type, { clientX: x, clientY: 200, bubbles: true, cancelable: true, button: 0 });
    Object.defineProperties(e, { pointerId: { value: 1 }, isPrimary: { value: true }, pointerType: { value: extra.type || 'mouse' } });
    target.dispatchEvent(e);
  };
  const mount = (opts = {}) => {
    document.body.innerHTML = '<div id="tabs"></div><div id="list"></div>';
    const onOrder = vi.fn();
    const list = createList({ readOnly: false, initialView: 'cards', onAdd() {}, onEdit() {}, onDelete() {}, onFeature() {}, onOrder, ...opts });
    list.render([work(1, 'book', 0), work(2, 'movie', 1), work(3, 'book', 2), work(4, 'book', 3), { id: 5, cat: 'note', memo: '메모' }]);
    const slot = (id) => document.querySelector(`#list > .slot[data-id="${id}"]`);
    const shown = () => [...document.querySelectorAll('#list > .slot[data-id]')].map((s) => Number(s.dataset.id));
    const hover = (id) => { document.elementFromPoint = () => slot(id); };
    return { onOrder, slot, shown, hover };
  };

  it('전체에서 — 맨 뒤 작품을 맨 앞으로, 저장은 작품만', () => {
    const { onOrder, slot, shown, hover } = mount();
    expect(shown()).toEqual([1, 2, 3, 4]);
    hover(1);
    ptr(slot(4).querySelector('.card'), 'pointerdown', 100);
    ptr(window, 'pointermove', 140);
    expect(document.querySelector('.drag-ghost')).not.toBeNull();
    ptr(window, 'pointerup', 140);
    expect(document.querySelector('.drag-ghost')).toBeNull();
    expect(shown()).toEqual([4, 1, 2, 3]);
    expect(onOrder).toHaveBeenCalledWith([4, 1, 2, 3]);
    // 놓으면서 나는 클릭으로 카드가 뒤집히지 않음
    slot(4).querySelector('.card').click();
    expect(slot(4).querySelector('.card').getAttribute('aria-pressed')).toBe('false');
  });

  it('책에서 맨 뒤로 — 영화는 제자리', () => {
    const { onOrder, slot, hover } = mount({ initialTab: 'book' });
    hover(4);
    ptr(slot(1).querySelector('.card'), 'pointerdown', 100);
    ptr(window, 'pointermove', 140);
    ptr(window, 'pointerup', 140);
    expect(onOrder).toHaveBeenCalledWith([2, 3, 4, 1]);
  });

  it('그냥 누르기·Esc·남의 기록은 안 바뀜', () => {
    const { onOrder, slot, shown, hover } = mount();
    hover(1);
    ptr(slot(4).querySelector('.card'), 'pointerdown', 100);
    ptr(window, 'pointerup', 101);
    slot(4).querySelector('.card').click();
    expect(slot(4).querySelector('.card').getAttribute('aria-pressed')).toBe('true');
    ptr(slot(4).querySelector('.card'), 'pointerdown', 100);
    ptr(window, 'pointermove', 140);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(shown()).toEqual([1, 2, 3, 4]);
    expect(onOrder).not.toHaveBeenCalled();
    const other = mount({ readOnly: true });
    ptr(other.slot(4).querySelector('.card'), 'pointerdown', 100);
    ptr(window, 'pointermove', 140);
    expect(document.querySelector('.drag-ghost')).toBeNull();
  });

  it('최신순으로 보는 동안엔 날짜순, 끌기 꺼짐 — 내 순서로 돌아오면 그대로', () => {
    document.body.innerHTML = '<div id="cardSort"><button data-sort="mine"></button><button data-sort="date"></button></div><div id="tabs"></div><div id="list"></div>';
    const onOrder = vi.fn();
    const list = createList({ readOnly: false, initialView: 'cards', onAdd() {}, onEdit() {}, onDelete() {}, onFeature() {}, onOrder });
    list.render([{ ...work(1, 'book', 0), date: '2026-11-01' }, { ...work(2, 'book', 1), date: '2026-12-01' }, { ...work(3, 'book', 2), date: '2026-11-20' }]);
    const shown = () => [...document.querySelectorAll('#list > .slot[data-id]')].map((s) => Number(s.dataset.id));
    document.querySelector('[data-sort="date"]').click();
    expect(shown()).toEqual([2, 3, 1]);
    ptr(document.querySelector('#list > .slot[data-id="1"] .card'), 'pointerdown', 100);
    ptr(window, 'pointermove', 140);
    expect(document.querySelector('.drag-ghost')).toBeNull();
    ptr(window, 'pointerup', 140);
    document.querySelector('[data-sort="mine"]').click();
    expect(shown()).toEqual([1, 2, 3]);
    list.setView('room');
    expect(document.getElementById('cardSort').hidden).toBe(true);
  });

  it('손가락은 꾹 눌러야 — 바로 움직이면 스크롤', () => {
    vi.useFakeTimers();
    const { slot, hover } = mount();
    hover(1);
    const touch = { type: 'touch' };
    ptr(slot(4).querySelector('.card'), 'pointerdown', 100, touch);
    ptr(window, 'pointermove', 130, touch);
    vi.advanceTimersByTime(500);
    expect(document.querySelector('.drag-ghost')).toBeNull();
    ptr(window, 'pointerup', 130, touch);
    ptr(slot(4).querySelector('.card'), 'pointerdown', 100, touch);
    vi.advanceTimersByTime(400);
    expect(document.querySelector('.drag-ghost')).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  });
});
