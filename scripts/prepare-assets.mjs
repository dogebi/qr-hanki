// 배포 빌드에 중국어 OCR의 로컬 Worker, WebAssembly, 언어 데이터를 복사한다.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const publicDir = join(root, '..', 'public');
const packageDir = join(root, '..', 'node_modules');
const assets = [
  ['tesseract.js/dist/worker.min.js', 'ocr/worker.min.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'ocr/tesseract-core-lstm.wasm.js'],
  ['@tesseract.js-data/chi_sim/4.0.0_best_int/chi_sim.traineddata.gz', 'tessdata/chi_sim.traineddata.gz'],
];

for (const [source, target] of assets) {
  const destination = join(publicDir, target);
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(join(packageDir, source), destination);
}
