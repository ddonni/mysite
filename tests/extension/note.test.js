// 크롬 확장 프로그램(extension/) — 페이지에서 담은 글·주소를 저장할 값으로 바꾸기, 사이트와 같은 규칙인지.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanUrl, lineOf, linkOf, NOTE_MAX, noteBody, openItems, TITLE_MAX, youtubeUrl } from '../../extension/note.js';
import { readPage } from '../../extension/readPage.js';
import { parseYouTube } from '../../js/shared/youtube.js';
import * as site from '../../js/library/noteText.js';

const SHOP = 'https://shop.test/item?id=3';
const VIDEO = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

describe('사이트와 같은 규칙', () => {
  it('유튜브 주소를 알아보는 기준', () => {
    ['https://youtu.be/dQw4w9WgXcQ?t=3', 'https://www.youtube.com/shorts/dQw4w9WgXcQ', `${VIDEO}&list=PLabcdef123`,
      'https://music.youtube.com/playlist?list=OLAK5uy_abcdef', 'https://www.youtube.com/@someone', 'http://youtu.be/dQw4w9WgXcQ',
      'https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ', SHOP, ''].forEach((url) => {
      const mine = youtubeUrl(url);
      const theirs = parseYouTube(url);
      expect(!!mine, url).toBe(!!theirs);
      if (mine) expect(parseYouTube(mine)).toEqual(theirs);
    });
  });

  it('길이 제한과 사진 줄이기', () => {
    expect([NOTE_MAX, TITLE_MAX]).toEqual([site.NOTE_MAX, site.NOTE_TITLE_MAX]);
    const read = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
    expect(read('extension/shrinkImage.js')).toBe(read('js/library/modal/shrinkImage.js'));
  });
});

describe('noteBody', () => {
  it('종류를 고르면 첫 줄이 제목, 주소는 글 끝에', () => {
    expect(noteBody({ text: '캔버스화', url: SHOP, kind: 'buy' })).toMatchObject({ title: '캔버스화', memo: SHOP, kind: 'buy', listen_url: null });
    expect(noteBody({ text: '캔버스화\n250', url: SHOP, kind: 'buy' })).toMatchObject({ title: '캔버스화', memo: `250\n${SHOP}` });
    expect(noteBody({ text: '빨래', kind: 'todo' })).toMatchObject({ title: '', memo: '빨래' });
  });

  it('첫 줄이 제목 칸보다 길면 잘리지 않게 글에', () => {
    const long = '가'.repeat(TITLE_MAX + 1);
    expect(noteBody({ text: long, url: SHOP, kind: 'log' })).toMatchObject({ title: '', memo: `${long}\n${SHOP}` });
  });

  it('주소만 있어도 되고, 아무것도 없으면 null, 첫 줄이 단축어 표시("음성")면 글에 남김', () => {
    expect(noteBody({ url: SHOP, kind: 'log' })).toMatchObject({ title: '', memo: SHOP, kind: 'log' });
    expect(noteBody({ text: '  ', kind: 'log' })).toBeNull();
    expect(noteBody({ text: '음성\n메모', kind: 'log' })).toMatchObject({ title: '', memo: '음성\n메모' });
  });

  it('유튜브는 영상 칸으로, 긴 글은 주소 자리를 남기고', () => {
    expect(noteBody({ text: '좋은 영상', url: `${VIDEO}&t=10`, kind: 'log' })).toMatchObject({ listen_url: VIDEO, memo: '좋은 영상' });
    const { memo } = noteBody({ text: '가'.repeat(5000), url: SHOP, kind: 'log' });
    expect(memo.length).toBe(NOTE_MAX);
    expect(memo.endsWith(`\n${SHOP}`)).toBe(true);
  });
});

it('주소 — 추적 꼬리표만 떼고, 웹 페이지가 아니면 안 담음', () => {
  expect(cleanUrl(`${SHOP}&utm_source=x&fbclid=1`)).toBe(SHOP);
  expect(cleanUrl('https://a.test/?q=%EA%B0%80+b')).toBe('https://a.test/?q=%EA%B0%80+b');
  expect(cleanUrl('chrome://settings/')).toBe('');
  expect(cleanUrl(`https://a.test/p?x=${'1'.repeat(3000)}`)).toBe('https://a.test/p');
});

it('새 탭 목록 — 안 한 것만 최신순, 이름과 열어 볼 주소', () => {
  const n = (id, more) => ({ id, cat: 'note', kind: 'todo', date: '2026-12-07', done: false, ...more });
  expect(openItems([n(1), n(2), n(3, { done: true }), n(4, { kind: 'buy' }), n(5, { kind: null })], 'todo').map((x) => x.id)).toEqual([2, 1]);
  expect(lineOf({ title: '신발', memo: SHOP })).toBe('신발');
  expect(lineOf({ title: '', memo: '\n빨래\n하기' })).toBe('빨래');
  expect(linkOf({ memo: `250\n${SHOP}` })).toBe(SHOP);
  expect(linkOf({ memo: 'javascript:alert(1)' })).toBeNull();
});

describe('readPage', () => {
  afterEach(() => { document.head.innerHTML = ''; });
  it('상품 페이지면 대표 사진까지', () => {
    document.head.innerHTML = '<title> 캔버스화 </title><meta property="og:image" content="/a.jpg"><script type="application/ld+json">{"@type": "Product"}</script>';
    expect(readPage()).toMatchObject({ title: '캔버스화', image: new URL('/a.jpg', document.baseURI).href, product: true });
  });
  it('보통 글은 상품이 아님', () => {
    document.head.innerHTML = '<title>글</title><meta property="og:type" content="article">';
    expect(readPage()).toMatchObject({ image: '', product: false });
  });
});
