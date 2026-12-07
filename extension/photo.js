// 페이지의 사진을 받아 사이트와 같은 방식으로 줄여서 올릴 파일로. 사진 주소만 저장하면 원래 사이트가 지우거나
// 막았을 때 안 보여서, 내 저장소에 올림.
import { shrinkImage } from './shrinkImage.js'; // 사이트 js/library/modal/shrinkImage.js와 같은 파일(테스트가 비교)
import { readImage } from './readPage.js';

const UPLOADABLE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']; // 백엔드 storage.ALLOWED_TYPES
const MAX_BYTES = 10 * 1024 * 1024; // 백엔드 storage.MAX_UPLOAD_BYTES
const ALL_SITES = { origins: ['https://*/*', 'http://*/*'] };

async function download(src) {
  try {
    const res = await fetch(src, { credentials: 'omit' });
    const blob = res.ok ? await res.blob() : null;
    return blob && blob.type.startsWith('image/') ? blob : null;
  } catch (e) { return null; }
}

// → File | null. 먼저 직접 받고, 안 되면 그 페이지에서.
export async function loadPhoto(src, tabId) {
  let blob = await download(src);
  if (!blob) {
    const hits = await chrome.scripting.executeScript({ target: { tabId }, func: readImage, args: [src] }).catch(() => []);
    if (hits[0] && hits[0].result) blob = await download(hits[0].result);
  }
  if (!blob) return null;
  const file = await shrinkImage(new File([blob], 'photo', { type: blob.type }));
  return UPLOADABLE.includes(file.type) && file.size <= MAX_BYTES ? file : null;
}

// 사진은 보통 페이지와 다른 주소에 있어서, 허락 없이는 못 받는 사이트가 많음 — 그런 사진을 처음 저장할 때 한 번만 물음.
export const canReadAll = () => chrome.permissions.contains(ALL_SITES);
export const askReadAll = () => chrome.permissions.request(ALL_SITES).catch(() => false);
