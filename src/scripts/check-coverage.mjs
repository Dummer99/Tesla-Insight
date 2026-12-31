/**
 * 覆盖率门禁（ADR-0015）：
 * - 全局（配置范围）行覆盖率 ≥ 70%；
 * - modules/metric 行覆盖率 ≥ 90%；
 * 由 vitest --coverage 生成 apps/api/coverage/coverage-summary.json 后校验。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SUMMARY = resolve(ROOT, 'apps/api/coverage/coverage-summary.json');

const run = spawnSync(
  'pnpm',
  ['--filter', '@tesla-insight/api', 'exec', 'vitest', 'run', '--coverage'],
  { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' },
);
if (run.status !== 0) {
  console.error('[check-coverage] vitest 运行失败');
  process.exit(run.status ?? 1);
}
if (!existsSync(SUMMARY)) {
  console.error('[check-coverage] 未生成 coverage-summary.json');
  process.exit(1);
}

const summary = JSON.parse(readFileSync(SUMMARY, 'utf8'));
const total = summary.total ?? {};
function linePct(entry) {
  return entry?.lines?.pct ?? 0;
}
function aggregate(prefix) {
  let covered = 0;
  let totalLines = 0;
  for (const [file, entry] of Object.entries(summary)) {
    if (file === 'total') continue;
    if (!file.replace(/\\/g, '/').includes(prefix)) continue;
    covered += entry?.lines?.covered ?? 0;
    totalLines += entry?.lines?.total ?? 0;
  }
  return totalLines > 0 ? Math.round((covered / totalLines) * 10000) / 100 : 0;
}

const overall = linePct(total);
const metric = aggregate('/src/modules/metric/');
console.log(
  `[check-coverage] 全局行覆盖率 ${overall}%（语句 ${total.statements?.pct ?? '—'}% / 函数 ${total.functions?.pct ?? '—'}% / 分支 ${total.branches?.pct ?? '—'}%）· modules/metric ${metric}%`,
);

const errors = [];
if (overall < 70) errors.push(`全局行覆盖率 ${overall}% < 70%`);
if (metric < 90) errors.push(`modules/metric 行覆盖率 ${metric}% < 90%`);
if (errors.length > 0) {
  console.error(`[check-coverage] 失败：${errors.join('；')}`);
  process.exit(1);
}
console.log('[check-coverage] 通过（全局 ≥ 70%，modules/metric ≥ 90%）');
