import { rmSync } from 'node:fs';
import { resolve } from 'node:path';

const target = process.argv[2];
if (!target || target === '.' || target === '/') {
  console.error('用法: node clean-dir.mjs <relative-dir>');
  process.exit(1);
}

rmSync(resolve(process.cwd(), target), { recursive: true, force: true });
console.log(`[clean-dir] 已清理 ${target}`);
