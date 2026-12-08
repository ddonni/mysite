// @vitest-environment node
// 사이트에서 받는 확장 프로그램 파일이 지금 extension/ 코드와 같은지 — 다르면 `npm run pack-extension`.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ZIP_PATH, pack } from '../../tools/pack-extension.mjs';

it('downloads/의 압축 파일이 extension/과 같음(다르면 npm run pack-extension)', () => {
  expect(readFileSync(ZIP_PATH).equals(pack())).toBe(true);
});
