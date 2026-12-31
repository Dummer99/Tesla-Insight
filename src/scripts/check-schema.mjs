/**
 * G05 辅助门禁：Prisma schema 只允许映射 app schema。
 * - datasource.schemas 必须为 ["app"]
 * - 禁止 view / public / private 模型
 * - 每个 model 必须 PascalCase 且声明 @@schema("app") 与 @@map("snake_case")
 */
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_PATH = resolve(ROOT, 'apps/api/prisma/schema.prisma');
const errors = [];

let schema;
try {
  schema = readFileSync(SCHEMA_PATH, 'utf8');
} catch (error) {
  console.error(`[check-schema] 无法读取 ${relative(ROOT, SCHEMA_PATH)}: ${error.message}`);
  process.exit(1);
}

const stripped = schema.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');

const datasourceMatch = stripped.match(/datasource\s+\w+\s*\{([\s\S]*?)\}/);
if (!datasourceMatch) {
  errors.push('缺少 datasource 块');
} else {
  const schemasMatch = datasourceMatch[1].match(/schemas\s*=\s*\[([^\]]*)\]/);
  if (!schemasMatch) {
    errors.push('datasource 必须声明 schemas = ["app"]');
  } else {
    const schemas = schemasMatch[1]
      .split(',')
      .map((item) => item.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean);
    if (schemas.length !== 1 || schemas[0] !== 'app') {
      errors.push(`datasource.schemas 只允许 ["app"]，实际为 ${JSON.stringify(schemas)}`);
    }
  }
}

const blockPattern = /^\s*(model|view)\s+(\w+)\s*\{([\s\S]*?)^\s*\}/gm;
let modelCount = 0;

for (const match of stripped.matchAll(blockPattern)) {
  const kind = match[1];
  const name = match[2];
  const body = match[3];

  if (kind === 'view') {
    errors.push(`禁止在 schema.prisma 中定义 view: ${name}`);
    continue;
  }

  modelCount += 1;

  if (!/^[A-Z][A-Za-z0-9]*$/.test(name)) {
    errors.push(`Model 名必须为 PascalCase: ${name}`);
  }

  const schemaRefs = [...body.matchAll(/@@schema\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1]);
  if (schemaRefs.length !== 1 || schemaRefs[0] !== 'app') {
    errors.push(`Model ${name} 必须且只能声明 @@schema("app")`);
  }

  const mapMatch = body.match(/@@map\(\s*["']([^"']+)["']\s*\)/);
  if (!mapMatch) {
    errors.push(`Model ${name} 缺少 @@map("snake_case")`);
  } else if (!/^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/.test(mapMatch[1])) {
    errors.push(`Model ${name} 的 @@map 必须为 snake_case: ${mapMatch[1]}`);
  }
}

if (/\b(public|private)\b/.test(stripped)) {
  errors.push(
    'schema.prisma 不得出现 public / private schema 引用（TeslaMate 表一律经 infra/teslamate 只读访问）',
  );
}

if (errors.length > 0) {
  console.error('[check-schema] 失败：');
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(`[check-schema] 通过（model 数：${modelCount}，仅 app schema）`);
