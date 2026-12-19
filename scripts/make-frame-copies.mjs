/**
 * 패턴 프레임 원본(src/assets/Frame/P1~P10.png, 1414×2000, 장당 2~7MB)으로
 *  - 결과물 크기에 맞춘 사본: src/assets/Frame/full/P*.jpg  (1273×1800, 결과물 높이 1800px 기준)
 *  - 꾸미기 화면용 썸네일:   src/assets/Frame/thumb/P*.jpg (120×170)
 *  - 겨울 랜딩 배경:         src/assets/Frame/landing/P2-landscape.jpg (P2를 시계 방향 90° 돌린 1800×1273)
 * 을 만든다. 원본이 바뀌었을 때만 다시 실행하면 된다:  npm run frames
 */
import { Jimp } from 'jimp';
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';

const SRC_DIR = path.resolve('src/assets/Frame');
const FULL_DIR = path.join(SRC_DIR, 'full');
const THUMB_DIR = path.join(SRC_DIR, 'thumb');

await mkdir(FULL_DIR, { recursive: true });
await mkdir(THUMB_DIR, { recursive: true });

const files = (await readdir(SRC_DIR)).filter((f) => /^P\d+\.png$/i.test(f));
for (const file of files) {
  const name = path.basename(file, path.extname(file));
  const img = await Jimp.read(path.join(SRC_DIR, file));
  const full = img.clone().cover({ w: 1273, h: 1800 });
  await full.write(path.join(FULL_DIR, `${name}.jpg`), { quality: 84 });
  const thumb = img.clone().cover({ w: 120, h: 170 });
  await thumb.write(path.join(THUMB_DIR, `${name}.jpg`), { quality: 80 });
  console.log(`✔ ${name}`);
}

const LANDING_DIR = path.join(SRC_DIR, 'landing');
await mkdir(LANDING_DIR, { recursive: true });
const p2 = await Jimp.read(path.join(SRC_DIR, 'P2.png'));
// Jimp의 각도는 반시계 방향 기준이라 -90 = 시계 방향 90°
const landing = p2.rotate({ deg: -90 }).cover({ w: 1800, h: 1273 });
await landing.write(path.join(LANDING_DIR, 'P2-landscape.jpg'), { quality: 82 });
console.log('✔ landing/P2-landscape');
