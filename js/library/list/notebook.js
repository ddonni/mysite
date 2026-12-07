// ?! 기록의 날짜·시각 표시와 최신순(list/noteBoards.js가 씀).
// "2026-11-25" → "2026.11.25"
export const noteDate = (d) => (d || '').replace(/-/g, '.');

// 처음 쓴 시각 "14:05"(한국 시간) — 시각 칸(created_at)이 생기기 전 기록이거나 모르면 ''(날짜만 보임).
export function noteTime(it) {
  if (!it || !it.created_at) return '';
  const t = new Date(it.created_at);
  if (Number.isNaN(t.getTime())) return '';
  return t.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Seoul' });
}
// 날짜 + 시각 "2026.11.25 14:05"(시각을 모르면 날짜만).
export const noteWhen = (it) => [noteDate(it.date), noteTime(it)].filter(Boolean).join(' ');

// 최신순(날짜, 같은 날이면 나중에 넣은 것 먼저).
export function notesNewestFirst(notes) {
  return notes.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.id || 0) - (a.id || 0));
}
