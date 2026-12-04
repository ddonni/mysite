// 기록 입력 칸 — 아이폰 메모처럼 한 칸 안에서 첫 줄은 크고 굵은 제목, 둘째 줄부터 본문(2026-12-04 사용자 요청
// "제목 입력 칸을 나누지 말고 한 칸 안에서"). textarea는 줄마다 글자 크기를 다르게 못 해서 편집 가능한 div로 만들고,
// 줄마다 <div> 하나로 유지함(css/notes.css가 첫 <div>를 제목 모양으로). 쓰는 쪽(quickNote.js)은 textarea처럼
// el.value로 글을 읽고 씀 — 줄은 "\n"으로 이어진 평범한 글.
import { escapeHtml } from '../shared/dom.js';

// 노드 안의 글을 줄 단위로 — 브라우저가 Enter마다 만드는 <div>, 맨 앞의 맨 글자, <br>을 모두 줄로 봄.
function linesOf(node) {
  const lines = [];
  let cur = null; // 아직 줄이 안 끝난 글(맨 글자·span 등)
  const flush = () => { if (cur !== null) { lines.push(cur); cur = null; } };
  node.childNodes.forEach((n) => {
    if (n.nodeType === 3) { cur = (cur || '') + n.textContent; return; }
    if (n.nodeName === 'BR') { lines.push(cur || ''); cur = null; return; }
    if (n.nodeName === 'DIV' || n.nodeName === 'P') {
      flush();
      const inner = linesOf(n);
      lines.push(...(inner.length ? inner : ['']));
      return;
    }
    cur = (cur || '') + n.textContent; // span·b 같은 글자 안 요소
  });
  flush();
  return lines;
}

const readText = (el) => linesOf(el).join('\n');

// 줄마다 <div> 하나인 "정리된" 모양인지 — 아니면 다시 그림(빈 칸에 처음 쓴 글은 맨 글자로 들어감 등).
const isTidy = (el) => [...el.childNodes].every((n) => n.nodeName === 'DIV'
  && [...n.childNodes].every((c) => c.nodeType === 3 || c.nodeName === 'BR'));

function render(el, text) {
  const lines = String(text || '').split('\n');
  el.innerHTML = lines.map((l) => `<div>${l ? escapeHtml(l) : '<br>'}</div>`).join('');
}

// 커서 위치 ↔ 글 안의 몇 번째 글자(다시 그릴 때 커서를 지키려고).
function caretOffset(el) {
  const sel = typeof window !== 'undefined' && window.getSelection && window.getSelection();
  if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return null;
  const r = sel.getRangeAt(0).cloneRange();
  r.selectNodeContents(el);
  r.setEnd(sel.anchorNode, sel.anchorOffset);
  return linesOf(r.cloneContents()).join('\n').length;
}
function placeCaret(el, offset) {
  const sel = typeof window !== 'undefined' && window.getSelection && window.getSelection();
  if (!sel || !document.createRange) return;
  let left = offset;
  const rows = [...el.children];
  for (let i = 0; i < rows.length; i++) {
    const len = rows[i].textContent.length;
    if (left <= len || i === rows.length - 1) {
      const t = rows[i].firstChild && rows[i].firstChild.nodeType === 3 ? rows[i].firstChild : null;
      const range = document.createRange();
      if (t) range.setStart(t, Math.min(left, t.length)); else range.setStart(rows[i], 0);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      return;
    }
    left -= len + 1; // 줄바꿈 한 글자
  }
}

// el(빈 div)을 입력 칸으로. maxLength를 넘게 붙여 넣으면 저장할 때 자름(noteText.notePartsFrom).
export function makeLineBox(el, { placeholder = '' } = {}) {
  el.setAttribute('contenteditable', 'true');
  el.setAttribute('role', 'textbox');
  el.setAttribute('aria-multiline', 'true');
  el.dataset.placeholder = placeholder;
  Object.defineProperty(el, 'value', {
    configurable: true,
    get: () => readText(el),
    set: (v) => { render(el, v); paintEmpty(); },
  });
  const paintEmpty = () => el.classList.toggle('is-empty', !readText(el).trim());

  // 브라우저가 만든 모양(맨 글자, 붙여 넣은 HTML 등)을 줄마다 <div>로 — 커서는 그대로.
  el.addEventListener('input', () => {
    if (!isTidy(el) || !el.childNodes.length) {
      const at = caretOffset(el);
      render(el, readText(el));
      if (at !== null) placeCaret(el, at);
    }
    paintEmpty();
  });
  // 글만 붙여 넣음(굵게·색 같은 서식은 버림). 그림은 quickNote.js가 먼저 가로챔.
  el.addEventListener('paste', (e) => {
    if (e.defaultPrevented || (e.clipboardData && e.clipboardData.files && e.clipboardData.files.length)) return;
    const text = e.clipboardData && e.clipboardData.getData('text/plain');
    if (text == null) return;
    e.preventDefault();
    if (document.execCommand) document.execCommand('insertText', false, text);
  });
  el.focusEnd = () => {
    el.focus();
    placeCaret(el, readText(el).length);
  };
  if (!el.childNodes.length) render(el, '');
  paintEmpty();
  return el;
}
