// 기록의 날짜·시각 표시 — 처음 쓴 시각(created_at)은 한국 시간 시:분으로, 모르면 날짜만.
import { describe, expect, it } from 'vitest';
import { noteTime, noteWhen } from '../../../js/library/list/notebook.js';

describe('기록 시각', () => {
  it('처음 쓴 시각을 한국 시간 시:분으로', () => {
    expect(noteTime({ created_at: '2026-12-03T05:05:00+00:00' })).toBe('14:05');
    expect(noteWhen({ date: '2026-12-03', created_at: '2026-12-03T05:05:00+00:00' })).toBe('2026.12.03 14:05');
  });

  it('시각 칸이 생기기 전 기록이면 날짜만', () => {
    expect(noteTime({ created_at: null })).toBe('');
    expect(noteWhen({ date: '2026-11-25', created_at: null })).toBe('2026.11.25');
  });
});
