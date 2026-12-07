// 옷장 문 ?! 게시판(noteBoards.js) — 종류 판정(모르면 Daily log), 게시판별 정렬(안 한 것 먼저·최신순),
// 옷장 문 네 칸의 내용.
import { describe, expect, it, vi } from 'vitest';
import { noteKind, notesForBoard, noteLine, wardrobeDoorHtml, createBoardDialog } from '../../../js/library/list/noteBoards.js';

const note = (id, extra = {}) => ({ id, cat: 'note', memo: `글${id}`, date: '2026-12-01', ...extra });

describe('종류', () => {
  it('정해진 넷이 아니거나 없으면 Daily log', () => {
    expect(noteKind(note(1, { kind: 'todo' }))).toBe('todo');
    expect(noteKind(note(2, { kind: null }))).toBe('log');
    expect(noteKind(note(3, { kind: 'like' }))).toBe('log');
  });

  it('체크하는 게시판은 안 한 것 먼저, 그 안에선 최신순', () => {
    const list = [
      note(1, { kind: 'todo', date: '2026-12-01' }),
      note(2, { kind: 'todo', date: '2026-12-03', done: true }),
      note(3, { kind: 'todo', date: '2026-12-02' }),
      note(4, { kind: 'buy' }),
    ];
    expect(notesForBoard(list, 'todo').map((n) => n.id)).toEqual([3, 1, 2]);
    expect(notesForBoard(list, 'buy').map((n) => n.id)).toEqual([4]);
  });

  it('한 줄 요약 — 글 첫 줄, 없으면 사진·영상', () => {
    expect(noteLine(note(1, { memo: '첫 줄\n둘째 줄' }))).toBe('첫 줄');
    expect(noteLine({ id: 2, memo: '', photo_url: 'x' })).toBe('사진');
    expect(noteLine({ id: 3, listen_url: 'https://youtu.be/x' })).toBe('영상');
  });
});

describe('옷장 문', () => {
  it('네 칸에 종류 이름만 — 개수는 읽기 프로그램용 이름에', () => {
    document.body.innerHTML = wardrobeDoorHtml([note(1, { kind: 'todo' }), note(2, { kind: 'todo' }), note(3)]);
    const panels = [...document.querySelectorAll('.rv-door-panel')];
    expect(panels.map((p) => p.dataset.board)).toEqual(['todo', 'buy', 'wish', 'log']);
    expect(panels.map((p) => p.textContent.trim())).toEqual(['TODO', 'TO BUY', 'WISH', 'Daily log']);
    expect(panels[0].getAttribute('aria-label')).toBe('TODO 2개 보기');
    expect(panels[3].getAttribute('aria-label')).toBe('Daily log 1개 보기'); // 종류 없음 → Daily log
  });
});

describe('큰 목록 창', () => {
  const setup = (notes) => {
    document.body.innerHTML = '';
    const on = { toggle: vi.fn(), setKind: vi.fn(), add: vi.fn(() => Promise.resolve()), edit: vi.fn(() => Promise.resolve()), remove: vi.fn(), listen: vi.fn() };
    const dialog = createBoardDialog(on);
    dialog.open('todo', notes);
    return { on, el: document.querySelector('.board-dialog') };
  };

  it('삭제는 한 번 더 묻고, "삭제"를 눌러야 remove — "취소"면 그대로', () => {
    const notes = [note(1, { kind: 'todo' })];
    const { on, el } = setup(notes);
    el.querySelector('[data-del]').click();
    expect(on.remove).not.toHaveBeenCalled();
    expect(el.querySelector('.bd-confirm').textContent).toContain('삭제할까요?');
    el.querySelector('[data-del-no]').click();
    expect(el.querySelector('.bd-confirm')).toBeNull();
    el.querySelector('[data-del]').click();
    el.querySelector('[data-del-yes]').click();
    expect(on.remove).toHaveBeenCalledWith(notes[0]);
  });

  it('추가는 평소 버튼만 — 누르면 입력 칸, 저장하면 add(지금 탭, 글·사진·링크) 후 다시 버튼', async () => {
    const { on, el } = setup([]);
    expect(el.querySelector('.bd-add .note-input')).toBeNull();
    expect(el.querySelector('.bd-add-open').textContent).toBe('+ 할 일 추가');
    el.querySelector('.bd-add-open').click();
    const box = el.querySelector('.bd-add .note-input');
    box.value = '은행 가기';
    box.dispatchEvent(new Event('input'));
    el.querySelector('.bd-add [data-ed="save"]').click();
    await new Promise((r) => setTimeout(r, 0));
    expect(on.add).toHaveBeenCalledWith('todo', expect.objectContaining({ memo: '은행 가기' }));
    expect(el.querySelector('.bd-add .note-input')).toBeNull();
    expect(el.querySelector('.bd-add-open')).not.toBeNull();
  });

  it('수정 — 그 줄이 입력 칸이 되고(원래 글), 저장하면 edit(기록, 바뀐 내용), 취소하면 원래 줄', async () => {
    const notes = [note(1, { kind: 'todo', memo: '은행 가기' })];
    const { on, el } = setup(notes);
    el.querySelector('[data-edit]').click();
    const input = el.querySelector('.bd-row .note-input');
    expect(input.value).toBe('은행 가기');
    el.querySelector('.bd-row [data-ed="cancel"]').click();
    expect(el.querySelector('.bd-row .note-editor')).toBeNull();
    el.querySelector('[data-edit]').click();
    const box = el.querySelector('.bd-row .note-input');
    box.value = '은행 가서 통장 정리';
    box.dispatchEvent(new Event('input'));
    el.querySelector('.bd-row [data-ed="save"]').click();
    await new Promise((r) => setTimeout(r, 0));
    expect(on.edit).toHaveBeenCalledWith(notes[0], expect.objectContaining({ memo: '은행 가서 통장 정리' }));
  });

  it('글을 누르면 펼치고 다시 누르면 접음', () => {
    const { el } = setup([note(1, { kind: 'todo', memo: '긴 글 '.repeat(80) })]);
    const row = el.querySelector('.bd-row');
    row.querySelector('.bd-text').click();
    expect(row.classList.contains('open')).toBe(true);
    row.querySelector('.bd-text').click();
    expect(row.classList.contains('open')).toBe(false);
  });

  it('글도 사진도 없으면 저장 버튼이 꺼져 있음', () => {
    const { on, el } = setup([]);
    el.querySelector('.bd-add-open').click();
    expect(el.querySelector('.bd-add [data-ed="save"]').disabled).toBe(true);
    expect(on.add).not.toHaveBeenCalled();
  });
});
