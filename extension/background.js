// 우클릭 "기록에 추가" · 아이콘 · 단축키 → 그 페이지의 글·주소·사진을 한 번 읽어 작은 창(capture.html)을 띄움.
// 페이지는 이때만 읽음(activeTab — 사용자가 부른 그 탭만). 평소엔 아무 페이지도 보지 않음.
// 아이콘에 붙는 팝업 대신 창인 이유: 팝업은 다른 곳을 누르거나 크롬이 권한을 물으면 쓰던 글과 함께 닫힘.
import { readPage } from './readPage.js';
import { cleanUrl } from './note.js';

const WIDTH = 440;
const HEIGHT = 560;

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'add', title: '기록에 추가', contexts: ['page', 'selection', 'image'] });
  });
});
chrome.contextMenus.onClicked.addListener((info, tab) => capture(tab, info));
chrome.action.onClicked.addListener((tab) => capture(tab, {}));

async function capture(tab, info) {
  let page = {};
  try {
    const [hit] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readPage });
    page = (hit && hit.result) || {};
  } catch (e) { /* 크롬 설정·웹 스토어처럼 못 읽는 페이지 — 탭의 제목·주소만 씀 */ }
  // 우클릭이면 메뉴가 "글을 골랐다"고 할 때만 고른 글로 봄. 줄바꿈은 페이지에서 읽은 쪽에만 있고, 다른 프레임 안의
  // 글은 메뉴가 준 것밖에 없음.
  const selection = info.menuItemId && !info.selectionText ? '' : page.selection || info.selectionText || '';
  const draft = {
    tabId: tab.id,
    url: cleanUrl(tab.url || ''),
    // 웹 페이지가 아니면(새 탭·크롬 설정) 제목이 쓸모없으니 빈 칸 — 그냥 한 줄 적고 싶을 때.
    text: selection || (cleanUrl(tab.url || '') ? page.title || tab.title || '' : ''),
    photo: info.srcUrl || page.image || '',
    // 우클릭한 사진과 상품 페이지의 사진은 처음부터 넣고, 나머지 페이지는 넣을지 고르게.
    photoOn: !!info.srcUrl || (!selection && !!page.product && !!page.image),
  };
  const id = crypto.randomUUID();
  await chrome.storage.session.set({ [id]: draft });
  const win = await chrome.windows.get(tab.windowId).catch(() => null);
  const place = win && win.width ? { left: win.left + Math.max(0, win.width - WIDTH - 24), top: win.top + 80 } : {};
  const open = (at) => chrome.windows.create({ url: `capture.html?id=${id}`, type: 'popup', width: WIDTH, height: HEIGHT, ...at });
  // 크롬 창이 화면 밖에 걸쳐 있으면 자리를 정해서는 못 엶 → 크롬이 정하는 자리에.
  await open(place).catch(() => open({}));
}
