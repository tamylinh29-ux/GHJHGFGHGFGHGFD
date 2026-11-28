// build.js — MA NGUON MO: chi sao chep src/ sang dist/ nguyen ven, khong lam roi/an giau gi ca.
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, 'src');
const DIST = path.join(__dirname, 'dist');

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

for (const f of fs.readdirSync(SRC)) {
  fs.copyFileSync(path.join(SRC, f), path.join(DIST, f));
}

console.log('Build xong: dist/ la ban sao y het src/ (mo hoan toan, de doc, de kiem tra).');
