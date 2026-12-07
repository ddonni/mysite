// 새 탭의 검색창과 사이트 아이콘 — "추가"로 직접 넣은 사이트와, 크롬이 알려 주는 자주 가는 사이트.
// 크롬 북마크는 읽지도 바꾸지도 않음(2026-12-07 사용자 결정 — 처음엔 북마크바를 그대로 보였음). 넣은 사이트는 이 크롬의
// 확장 프로그램 저장소에만 있고 서버로 안 보냄.
const OFTEN = 5;

const isWeb = (url) => /^https?:\/\//.test(url || '');
const bare = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

// 쓴 글이 주소면 열 주소, 아니면 null(검색). "node.js" 같은 파일·기술 이름은 주소로 안 봄.
const HOST = /^(localhost|(\d{1,3}\.){3}\d{1,3}|([^\s/?#:@.]+\.)+[a-z가-힣]{2,})(:\d+)?([/?#]\S*)?$/i;
const NOT_HOST = /^[^/?#:]+\.(js|ts|jsx|tsx|css|html?|json|txt|pdf|xml|yml|yaml|java|cpp|exe)$/i;
export function addressOf(text) {
  const t = text.trim();
  let url = null;
  if (/^https?:\/\/\S+$/i.test(t)) url = t;
  else if (HOST.test(t) && !NOT_HOST.test(t)) url = `${/^(localhost|[\d.]+(:|\/|$))/i.test(t) ? 'http' : 'https'}://${t}`;
  try { return url && new URL(url).href; } catch (e) { return null; }
}

// ---- 넣은 사이트 [{ title, url }] — 바꿀 때마다 새로 읽음(다른 새 탭에서 넣은 것을 덮지 않게) ----
const mySites = async () => (await chrome.storage.local.get('sites')).sites || [];
const others = (list, url) => list.filter((s) => bare(s.url) !== bare(url));

// 이미 있는 주소면 이름만 바꾼 셈(두 번 안 들어감).
export async function addSite(url, title) {
  await chrome.storage.local.set({ sites: [...others(await mySites(), url), { title: title.trim() || bare(url), url }] });
}
export async function removeSite(url) {
  await chrome.storage.local.set({ sites: others(await mySites(), url) });
}

// ---- 그리기 ----
function tile(tag, title) {
  const el = document.createElement(tag);
  el.className = 'tile';
  el.title = title;
  const icon = document.createElement('span');
  icon.className = 'tile-icon';
  const name = document.createElement('span');
  name.className = 'tile-name';
  name.textContent = title;
  el.append(icon, name);
  return { el, icon };
}

function siteTile({ title, url }) {
  const { el, icon } = tile('a', title);
  el.href = url;
  const img = document.createElement('img');
  img.alt = '';
  // 크롬이 가진 아이콘 — 못 받으면 이름 첫 글자.
  img.addEventListener('error', () => { icon.textContent = title.slice(0, 1).toUpperCase(); });
  img.src = chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(url)}&size=64`);
  icon.append(img);
  return el;
}

function myTile(site) {
  const box = document.createElement('div');
  box.className = 'tile-box';
  const x = document.createElement('button');
  x.type = 'button';
  x.className = 'tile-x';
  x.textContent = '×';
  x.title = '빼기';
  x.setAttribute('aria-label', `${site.title} 빼기`);
  x.addEventListener('click', () => removeSite(site.url)); // 저장소가 바뀌면 newtab.js가 다시 그림
  box.append(siteTile(site), x);
  return box;
}

export async function drawSites(myBox, topBox, onAdd) {
  const mine = await mySites();
  const { el: add, icon } = tile('button', '추가');
  add.type = 'button';
  icon.classList.add('sign');
  icon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  add.addEventListener('click', onAdd);
  myBox.replaceChildren(...mine.map(myTile), add);

  // 권한을 더한 뒤 확장 프로그램을 새로고침하기 전이면 topSites가 아예 없음 — 그때도 넣은 사이트는 보여야 해서 따로.
  const top = chrome.topSites ? await chrome.topSites.get().catch(() => []) : [];
  const have = new Set(mine.map((s) => bare(s.url)));
  const often = top.filter((s) => isWeb(s.url) && !have.has(bare(s.url))).slice(0, OFTEN);
  topBox.hidden = !often.length;
  topBox.replaceChildren(...often.map((s) => siteTile({ title: s.title || bare(s.url), url: s.url })));
}
