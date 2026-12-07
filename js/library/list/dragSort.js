// 카드를 끌어서 순서 바꾸기(2026-12-07 사용자 요청, 내 기록만). 마우스는 누른 채 조금 움직이면, 손가락은 꾹 누르면
// (그냥 훑으면 스크롤이라) 카드가 떠서 따라오고, 지나가는 자리의 카드들이 비켜남. 놓으면 그 자리, Esc면 원래 자리.
// 누르기만 하면 전처럼 뒤집힘. 순서를 어떻게 저장할지는 모르고 onDrop(옮긴 카드 id, 바로 뒤 카드 id 또는 null)만 부름.
const MOUSE_START = 6; // 이만큼(px) 움직이면 끌기
const HOLD_MS = 350; // 손가락은 이만큼 누르고 있으면 끌기
const HOLD_SLIP = 10; // 그 전에 이만큼 움직이면 스크롤로 봄
const SHIFT_MS = 160; // 비켜나는 카드의 움직임
const EDGE = 80; // 화면 위·아래 끝 이 안에 가면 저절로 스크롤

const isCard = (el) => !!el && el.classList.contains('slot') && !!el.dataset.id;

// gridEl: 카드(.slot[data-id])가 든 격자. enabled(): 지금 끌 수 있는 화면인지(카드 보기·내 기록).
export function attachDragSort(gridEl, { enabled, onDrop }) {
  let press = null; // { slot, id, touch, x, y, timer } — 눌렀지만 아직 안 끎
  let drag = null; // { slot, ghost, pointerId, dx, dy, x, y, home, settle }
  let frame = 0;
  let swallowClick = false;

  const cards = () => [...gridEl.children].filter(isCard);
  const nextCard = (el) => { let n = el.nextElementSibling; while (n && !isCard(n)) n = n.nextElementSibling; return n; };
  const forget = () => { if (press) clearTimeout(press.timer); press = null; };

  // 카드를 옮기고, 자리가 바뀐 카드들은 원래 자리에서 미끄러져 오게.
  function place(slot, before) {
    const was = new Map(cards().map((c) => [c, c.getBoundingClientRect()]));
    gridEl.insertBefore(slot, before);
    if (typeof slot.animate !== 'function') return;
    was.forEach((a, c) => {
      const b = c.getBoundingClientRect();
      if (a.left !== b.left || a.top !== b.top) {
        c.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }], { duration: SHIFT_MS, easing: 'ease-out' });
      }
    });
  }

  // 지금 손 아래 카드의 자리로. 비켜나는 중엔 기다림(움직이는 카드가 손 아래를 지나며 왔다 갔다 하지 않게).
  function retarget() {
    if (!drag || performance.now() < drag.settle) return;
    const at = document.elementFromPoint(drag.x, drag.y);
    const over = at && at.closest('.slot');
    if (!isCard(over) || over === drag.slot || over.parentNode !== gridEl) return;
    const forward = drag.slot.compareDocumentPosition(over) & Node.DOCUMENT_POSITION_FOLLOWING;
    place(drag.slot, forward ? over.nextElementSibling : over);
    drag.settle = performance.now() + SHIFT_MS + 20;
  }

  function tick() {
    if (!drag) return;
    const { y } = drag;
    const speed = y < EDGE ? -(EDGE - y) / 6 : y > window.innerHeight - EDGE ? (y - window.innerHeight + EDGE) / 6 : 0;
    if (speed) window.scrollBy(0, speed);
    retarget();
    frame = requestAnimationFrame(tick);
  }

  const follow = () => { drag.ghost.style.transform = `translate(${drag.x - drag.dx}px, ${drag.y - drag.dy}px) scale(1.03)`; };

  function start() {
    const { slot, id, x, y } = press;
    forget();
    const r = slot.getBoundingClientRect();
    const ghost = slot.cloneNode(true);
    ghost.classList.add('drag-ghost');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.width = `${r.width}px`;
    ghost.style.height = `${r.height}px`;
    document.body.appendChild(ghost);
    slot.classList.add('drag-from');
    document.body.classList.add('drag-sorting');
    const sel = window.getSelection && window.getSelection();
    if (sel) sel.removeAllRanges();
    drag = { slot, ghost, pointerId: id, dx: x - r.left, dy: y - r.top, x, y, home: slot.nextElementSibling, settle: 0 };
    follow();
    frame = requestAnimationFrame(tick);
  }

  function finish(keep) {
    if (!drag) return;
    const { slot, ghost, home } = drag;
    cancelAnimationFrame(frame);
    drag = null;
    ghost.remove();
    slot.classList.remove('drag-from');
    document.body.classList.remove('drag-sorting');
    // 놓으면서 나는 클릭은 카드 뒤집기로 안 침.
    swallowClick = true;
    setTimeout(() => { swallowClick = false; }, 0);
    if (!slot.isConnected) return; // 끄는 사이 목록이 새로 그려짐
    if (!keep) { if (slot.nextElementSibling !== home) place(slot, home); return; }
    if (slot.nextElementSibling === home) return;
    const next = nextCard(slot);
    onDrop(Number(slot.dataset.id), next ? Number(next.dataset.id) : null);
  }

  gridEl.addEventListener('pointerdown', (e) => {
    if (drag) return;
    forget();
    if (!e.isPrimary || e.button !== 0 || !enabled()) return;
    const slot = e.target.closest('.slot');
    if (!isCard(slot) || slot.parentNode !== gridEl || e.target.closest('button, a, input, textarea, select, .note-draft')) return;
    press = { slot, id: e.pointerId, touch: e.pointerType !== 'mouse', x: e.clientX, y: e.clientY, timer: 0 };
    if (press.touch) press.timer = setTimeout(start, HOLD_MS);
  });
  window.addEventListener('pointermove', (e) => {
    if (press && e.pointerId === press.id) {
      const far = Math.hypot(e.clientX - press.x, e.clientY - press.y);
      if (press.touch) { if (far > HOLD_SLIP) forget(); } else if (far > MOUSE_START) start();
    }
    if (!drag || e.pointerId !== drag.pointerId) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    follow();
    retarget();
  });
  window.addEventListener('pointerup', (e) => { forget(); if (drag && e.pointerId === drag.pointerId) finish(true); });
  window.addEventListener('pointercancel', (e) => { forget(); if (drag && e.pointerId === drag.pointerId) finish(false); });
  window.addEventListener('blur', () => { forget(); finish(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag) { e.stopPropagation(); finish(false); } }, true);
  // 끄는 동안엔 손가락으로 페이지가 안 움직이게. 표지 그림의 기본 끌기, 꾹 누르면 뜨는 메뉴도 막음.
  gridEl.addEventListener('touchmove', (e) => { if (drag && e.cancelable) e.preventDefault(); }, { passive: false });
  gridEl.addEventListener('dragstart', (e) => { if (enabled() && e.target.closest('.slot')) e.preventDefault(); });
  gridEl.addEventListener('contextmenu', (e) => { if (drag || (press && press.touch)) e.preventDefault(); });
  window.addEventListener('click', (e) => {
    if (!swallowClick) return;
    swallowClick = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);
}
