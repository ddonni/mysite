// 크롬 확장 프로그램(extension/)을 사이트에서 받는 압축 파일(downloads/my-record-extension.zip)로 묶음 —
// extension/을 고쳤으면 manifest.json의 version을 올리고 `npm run pack-extension`. 안 묶으면 테스트가 실패함
// (tests/extension/pack.test.js가 다시 묶어서 비교). 패키지 없이, 압축하지 않고 담기만 하는 zip(다 합쳐 60KB쯤).
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// 폴더 없이 파일만 담음 — 윈도우·맥은 압축을 풀 때 이 이름으로 폴더를 만들어서, 안에 또 넣으면 같은 폴더가 두 겹이 됨.
export const ZIP_PATH = join(root, 'downloads', 'my-record-extension.zip');
const TEXT = /\.(js|json|html|css)$/;

function crc32(buf) {
  let c = ~0;
  for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xEDB88320 : 0); }
  return ~c >>> 0;
}

function listFiles(dir, base = '') {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (
    e.isDirectory() ? listFiles(join(dir, e.name), `${base}${e.name}/`) : [`${base}${e.name}`])).sort();
}

// 같은 내용이면 어느 PC에서 묶어도 같은 파일 — 시각은 고정, 윈도우 줄바꿈(git autocrlf)은 되돌림.
export function pack(dir = join(root, 'extension')) {
  const bodies = []; const index = []; let offset = 0;
  const files = listFiles(dir);
  for (const name of files) {
    const raw = readFileSync(join(dir, name));
    const data = TEXT.test(name) ? Buffer.from(raw.toString('utf8').replace(/\r\n/g, '\n')) : raw;
    const path = Buffer.from(name);
    const head = Buffer.alloc(26); // 파일 머리와 목록이 같이 쓰는 부분
    head.writeUInt16LE(20, 0);
    head.writeUInt16LE(0x0800, 2); // 이름은 UTF-8
    head.writeUInt16LE(0x21, 8); // 1980-01-01
    head.writeUInt32LE(crc32(data), 10);
    head.writeUInt32LE(data.length, 14);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt16LE(path.length, 22);
    bodies.push(Buffer.from('PK\x03\x04', 'latin1'), head, path, data);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    index.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), head, tail, path);
    offset += 30 + path.length + data.length;
  }
  const dirBuf = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dirBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...bodies, dirBuf, end]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync(dirname(ZIP_PATH), { recursive: true });
  writeFileSync(ZIP_PATH, pack());
  console.log(`${ZIP_PATH} (버전 ${JSON.parse(readFileSync(join(root, 'extension', 'manifest.json'), 'utf8')).version})`);
}
