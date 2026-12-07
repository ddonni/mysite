// 페이지 안에서 실행되는 함수들(chrome.scripting) — 글자로 바뀌어 건너가므로 함수 바깥 것을 쓰면 안 됨.
export function readPage() {
  const meta = (name) => {
    const el = document.querySelector(`meta[property="${name}"], meta[name="${name}"]`);
    return el ? (el.getAttribute('content') || '').trim() : '';
  };
  const absolute = (src) => {
    try { return src ? new URL(src, document.baseURI).href : ''; } catch (e) { return ''; }
  };
  const product = /product/i.test(meta('og:type'))
    || !!document.querySelector('meta[property^="product:"], [itemtype$="schema.org/Product"]')
    || [...document.querySelectorAll('script[type="application/ld+json"]')].some((s) => /"@type"\s*:\s*\[?\s*"Product"/.test(s.textContent));
  return {
    // og:title이 아니라 탭 제목 — 화면만 바꾸는 사이트(유튜브 등)는 og:title이 처음 연 페이지 것으로 남음.
    title: document.title.trim(),
    selection: String(window.getSelection() || '').trim().slice(0, 5000),
    image: absolute(meta('og:image')),
    product,
  };
}

// 확장 프로그램이 직접 못 받는 사진(로그인한 사람만 보이는 것, blob: 주소)을 그 페이지에서 받음 → data: 주소.
export async function readImage(src) {
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch (e) { return null; }
}
