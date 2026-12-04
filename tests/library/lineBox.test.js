// @vitest-environment jsdom
// 기록 입력 칸(아이폰 메모처럼 첫 줄 = 제목)과 첫 줄을 제목으로 떼는 규칙.
import { describe, expect, it } from 'vitest';
import { makeLineBox } from '../../js/library/lineBox.js';
import { joinNote, notePartsFrom, splitTitle } from '../../js/library/noteText.js';

describe('makeLineBox', () => {
  it('textarea처럼 value로 읽고 쓰고, 줄마다 div 하나(첫 div가 제목 모양)', () => {
    const el = makeLineBox(document.createElement('div'));
    el.value = '향수\n향수를 사고 싶어';
    expect([...el.children].map((d) => d.textContent)).toEqual(['향수', '향수를 사고 싶어']);
    expect(el.value).toBe('향수\n향수를 사고 싶어');
    expect(el.classList.contains('is-empty')).toBe(false);
  });

  it('브라우저가 만든 모양(맨 글자 + div, br)도 줄로 읽고, 입력하면 줄마다 div로 정리', () => {
    const el = makeLineBox(document.createElement('div'));
    el.innerHTML = '향수<div>도손 50ml</div><div><br></div><div>선물용</div>';
    expect(el.value).toBe('향수\n도손 50ml\n\n선물용');
    el.dispatchEvent(new Event('input'));
    expect([...el.children].map((d) => d.textContent)).toEqual(['향수', '도손 50ml', '', '선물용']);
  });

  it('비었으면 안내 글(is-empty)', () => {
    const el = makeLineBox(document.createElement('div'), { placeholder: '아무거나' });
    expect(el.classList.contains('is-empty')).toBe(true);
    expect(el.dataset.placeholder).toBe('아무거나');
  });
});

describe('첫 줄 = 제목', () => {
  it('두 줄 이상이면 첫 줄이 제목, 한 줄이면 제목 없이 글', () => {
    expect(splitTitle('향수\n향수를 사고 싶어')).toEqual({ title: '향수', body: '향수를 사고 싶어' });
    expect(splitTitle('\n\n  향수 \n\n향수를 사고 싶어\n')).toEqual({ title: '향수', body: '향수를 사고 싶어' });
    expect(splitTitle('오늘 날씨 좋았다')).toEqual({ title: '', body: '오늘 날씨 좋았다' });
  });

  it('유튜브 주소는 먼저 떼고 나서 나눔 — 글 한 줄 + 링크면 제목 없음', () => {
    const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    expect(notePartsFrom(`좋은 노래\n${YT}`)).toMatchObject({ title: '', memo: '좋은 노래', listen_url: YT });
    expect(notePartsFrom(`노래\n출근길에 들음\n${YT}`)).toMatchObject({ title: '노래', memo: '출근길에 들음', listen_url: YT });
  });

  it('저장된 제목은 입력 칸 첫 줄로 돌아옴(같은 글이면 한 번만)', () => {
    expect(joinNote({ title: '향수', memo: '향수를 사고 싶어' })).toBe('향수\n향수를 사고 싶어');
    expect(joinNote({ title: '향수', memo: '향수' })).toBe('향수');
    const back = notePartsFrom(joinNote({ title: '향수', memo: '향수를 사고 싶어' }));
    expect(back).toMatchObject({ title: '향수', memo: '향수를 사고 싶어' });
  });
});
