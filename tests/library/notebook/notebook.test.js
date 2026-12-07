// 책상 위 공책 — 내용 규칙(model), 자동 저장(saver), 화면(view: 그리기·글·옮기기·되돌리기·장 넘기기).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RATIO, addPoint, isBlank, movedTo, placePhoto, scaledBy, toSave } from '../../../js/library/notebook/model.js';
import { createSaver } from '../../../js/library/notebook/saver.js';

const api = vi.hoisted(() => ({ fetchNotebook: vi.fn(), fetchNotebookPage: vi.fn(), saveNotebookPage: vi.fn(), uploadPhoto: vi.fn() }));
vi.mock('../../../js/library/records.js', () => api);
import { createNotebook } from '../../../js/library/notebook/view.js';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('model', () => {
  it('너무 가까운 점은 안 넣고, 소수 넷째 자리까지만', () => {
    const p = [];
    expect(addPoint(p, 0.123456, 0.5)).toBe(true);
    expect(addPoint(p, 0.1236, 0.5)).toBe(false);
    expect(addPoint(p, 0.2, 0.5)).toBe(true);
    expect(p).toEqual([[0.1235, 0.5], [0.2, 0.5]]);
  });

  it('사진은 누른 자리가 가운데, 아주 긴 사진도 종이 안에', () => {
    const it1 = placePhoto('u', 0.5, { x: 0.5, y: 0.5 });
    expect([it1.x, it1.y, it1.w]).toEqual([0.25, 0.375, 0.5]);
    const tall = placePhoto('u', 10);
    expect(tall.w * tall.ratio).toBeLessThan(RATIO);
  });

  it('옮기거나 키워도 종이에서 사라지지 않음', () => {
    expect(movedTo({ type: 'text', size: 0.04 }, 5, -3)).toEqual({ x: 0.9, y: 0 });
    expect(movedTo({ type: 'photo', w: 0.4, ratio: 1 }, -9, 0.1)).toEqual({ x: -0.2, y: 0.1 });
    expect(scaledBy({ type: 'photo', w: 0.4 }, 0.001).w).toBeGreaterThan(0);
    expect(scaledBy({ type: 'text', size: 0.04 }, 2)).toEqual({ size: 0.08 });
  });

  it('빈 글 칸은 저장하지 않고 빈 장으로 봄', () => {
    const s = { strokes: [], items: [{ type: 'text', id: 'a', text: ' \n' }] };
    expect(isBlank(s)).toBe(true);
    expect(toSave(s).items).toEqual([]);
  });
});

describe('saver', () => {
  it('저장은 한 번에 하나 — 저장하는 사이 바뀐 건 이어서 한 번 더', async () => {
    const done = [];
    const save = vi.fn(() => new Promise((r) => done.push(r)));
    const s = createSaver({ save, delay: 0 });
    s.touch();
    const p = s.flush();
    s.touch();
    s.touch();
    expect(save).toHaveBeenCalledTimes(1);
    done[0]();
    await tick();
    expect(save).toHaveBeenCalledTimes(2);
    done[1]();
    expect(await p).toBe(true);
    expect(s.pending()).toBe(false);
  });

  it('실패하면 false, 내용은 남아서 다시 저장할 수 있음', async () => {
    const save = vi.fn().mockRejectedValueOnce(Object.assign(new Error('x'), { fatal: true })).mockResolvedValue();
    const onStatus = vi.fn();
    const s = createSaver({ save, onStatus });
    s.touch();
    expect(await s.flush()).toBe(false);
    expect(onStatus).toHaveBeenLastCalledWith('error', expect.any(Error));
    expect(s.pending()).toBe(true);
    expect(await s.flush()).toBe(true);
  });
});

describe('view', () => {
  let nb;
  const $ = (s) => document.querySelector(s);
  const toolBtn = (k) => $(`.pad-tools [data-tool="${k}"]`);
  const ptr = (type, x, y, target = $('.pad-paper')) => {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
    Object.defineProperties(e, { pointerId: { value: 1 }, isPrimary: { value: true } });
    target.dispatchEvent(e);
  };
  const drag = (a, b, target) => { ptr('pointerdown', ...a, target); ptr('pointermove', ...b); ptr('pointerup', ...b); ptr('click', ...b); };
  const tap = (x, y, target) => { ptr('pointerdown', x, y, target); ptr('pointerup', x, y); ptr('click', x, y); };
  const type = (t) => { $('.pad-editor').value = t; $('.pad-editor').dispatchEvent(new Event('input')); };
  const lastSaved = () => JSON.parse(api.saveNotebookPage.mock.calls.at(-1)[1]);

  beforeEach(async () => {
    document.body.innerHTML = '';
    Object.values(api).forEach((f) => f.mockReset());
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    // 종이 폭 300px(300 × 400)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
    api.fetchNotebook.mockResolvedValue({ count: 0 });
    let rev = 0;
    api.saveNotebookPage.mockImplementation(async (n) => ({ rev: ++rev, count: n }));
    nb = createNotebook();
    nb.open();
    await tick();
  });
  afterEach(async () => { window.confirm = () => true; await nb.close(); vi.restoreAllMocks(); });

  it('새 공책은 빈 1장 — 빈 채로는 다음 장이 없고, 그냥 닫으면 저장도 안 함', async () => {
    expect($('.pad-num').textContent).toBe('1 / 1');
    expect($('.pad-next').disabled).toBe(true);
    await nb.close();
    expect($('.pad').hidden).toBe(true);
    expect(api.saveNotebookPage).not.toHaveBeenCalled();
  });

  it('펜으로 긋고 되돌리기 — 좌표는 종이 폭 기준', async () => {
    drag([30, 60], [150, 300]);
    expect(toolBtn('undo').disabled).toBe(false);
    $('.pad-next').click();
    await tick();
    expect(lastSaved()).toMatchObject({ rev: 0, strokes: [{ tool: 'pen', points: [[0.1, 0.2], [0.5, 1]] }], items: [] });
    expect($('.pad-num').textContent).toBe('2 / 2');
    expect(toolBtn('undo').disabled).toBe(true); // 되돌리기는 그 장 안에서만
    api.fetchNotebookPage.mockResolvedValue({ rev: 1, count: 1, strokes: lastSaved().strokes, items: [] });
    $('.pad-prev').click();
    await tick();
    drag([0, 0], [90, 90]);
    toolBtn('undo').click();
    await nb.close();
    expect(lastSaved().rev).toBe(1);
    expect(lastSaved().strokes.length).toBe(1);
  });

  it('글: 누른 자리에 쓰고, 빈 칸이면 없던 일로, 쓰던 중 바깥을 누르면 끝내기만', () => {
    toolBtn('text').click();
    tap(60, 120);
    expect($('.pad-editor').hidden).toBe(false);
    tap(200, 300);
    expect($('.pad-editor').hidden).toBe(true);
    expect(document.querySelectorAll('.pad-text').length).toBe(0);
    expect(toolBtn('undo').disabled).toBe(true);
    tap(60, 120);
    type('아무 데나\n쓰기');
    tap(200, 300);
    const t = $('.pad-text');
    expect(t.textContent).toBe('아무 데나\n쓰기');
    expect(t.style.left).toBe('60px');
    tap(60, 120, t); // 있는 글을 누르면 그 글을 고침
    expect($('.pad-editor').value).toBe('아무 데나\n쓰기');
    type('');
    tap(200, 300);
    expect($('.pad-text')).toBeNull();
    toolBtn('undo').click();
    expect($('.pad-text').textContent).toBe('아무 데나\n쓰기');
  });

  it('선택: 옮기기, 크기·색, Delete로 지우기, Esc는 선택부터 풂', () => {
    toolBtn('text').click();
    tap(60, 120);
    type('글');
    toolBtn('select').click();
    const t = () => $('.pad-text');
    const top = parseFloat(t().style.top);
    drag([60, 120], [90, 180], t());
    expect(parseFloat(t().style.left)).toBeCloseTo(90, 1);
    expect(parseFloat(t().style.top)).toBeCloseTo(top + 60, 1);
    expect(t().classList.contains('on')).toBe(true);
    $('.pad-options [data-size="0.07"]').click();
    expect(parseFloat(t().style.fontSize)).toBeCloseTo(21, 1);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(t().classList.contains('on')).toBe(false);
    expect($('.pad').hidden).toBe(false);
    tap(90, 180, t());
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }));
    expect(t()).toBeNull();
  });

  it('저장이 안 되면 장을 안 넘기고, 닫기 전에 물어봄', async () => {
    api.saveNotebookPage.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    window.confirm = vi.fn(() => false);
    drag([30, 60], [150, 300]);
    $('.pad-next').click();
    await tick();
    expect($('.pad-num').textContent).toBe('1 / 1');
    expect($('.pad-status').textContent).toContain('저장이 안 됐어요');
    await nb.close();
    expect(window.confirm).toHaveBeenCalled();
    expect($('.pad').hidden).toBe(false);
  });

  it('다른 곳에서 고친 장은 안 덮음 — 내용이 같으면(응답만 놓친 저장) 그대로 이어 감', async () => {
    const taken = () => Promise.reject(Object.assign(new Error('x'), { status: 409 }));
    api.saveNotebookPage.mockImplementation(taken);
    api.fetchNotebookPage.mockResolvedValue({ rev: 4, count: 1, strokes: [], items: [] });
    drag([30, 60], [150, 300]);
    $('.pad-next').click();
    await tick();
    expect($('.pad-status').textContent).toContain('다른 곳에서 이 장을 고쳤어요');
    api.fetchNotebookPage.mockResolvedValue({ rev: 5, count: 1, strokes: lastSaved().strokes, items: [] });
    $('.pad-next').click();
    await tick();
    expect($('.pad-num').textContent).toBe('2 / 2');
  });

  it('못 불러왔으면 빈 종이에 쓰게 하지 않음(있던 내용을 덮지 않게)', async () => {
    await nb.close();
    api.fetchNotebook.mockRejectedValue(new Error('offline'));
    nb.open();
    await tick();
    expect($('.pad-fail').hidden).toBe(false);
    drag([30, 60], [150, 300]);
    await nb.close();
    expect(api.saveNotebookPage).not.toHaveBeenCalled();
  });
});
