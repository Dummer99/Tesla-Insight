/**
 * 项目自定义 ESLint 规则，覆盖 G13（时区 / 单位 / 坐标边界）。
 *
 * - no-timezone-less-date            禁止无时区的日期字符串解析（G13）
 * - no-unit-conversion-in-business   业务代码内禁止展示单位换算（G13）
 * - no-gcj02-persist                 禁止在非渲染层使用 GCJ-02（G13）
 * - no-process-env-outside-config    禁止在 config 目录之外读取 process.env
 */

const DISPLAY_UNIT_CONVERSION_FNS =
  /^(?:kmTo(?:Mi|Miles)|(?:Mi|Miles)ToKm|celsiusToFahrenheit|fahrenheitToCelsius|cToF|fToC|barToPsi|psiToBar)$/i;

const GCJ02_PATTERN = /gcj[_-]?02|wgs84_to_gcj02|lat_for_map|lng_for_map/i;

/** 仅接受：纯日期（UTC）、带 Z 的 ISO 时间、或带 ±hh:mm / ±hhmm 偏移的时间 */
const HAS_TIMEZONE = /(?:Z|[+-]\d{2}:?\d{2})$/i;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function isTimezoneSafeDateString(value) {
  const trimmed = value.trim();
  if (DATE_ONLY.test(trimmed)) return true;
  return HAS_TIMEZONE.test(trimmed);
}

function normalizePath(filename) {
  return filename.replace(/\\/g, '/');
}

function isAllowedFile(context, allowedFiles) {
  if (!allowedFiles || allowedFiles.length === 0) return false;
  const filename = normalizePath(context.filename ?? context.getFilename());
  return allowedFiles.some((pattern) => {
    const escaped = pattern.replace(/[.+^${}()|[\]\\?]/g, '\\$&');
    const regexSource = escaped.replace(/\*\*|\*/g, (match) => (match === '**' ? '.*' : '[^/]*'));
    return new RegExp(`^${regexSource}$`).test(filename);
  });
}

const noTimezoneLessDate = {
  meta: {
    type: 'problem',
    docs: { description: '禁止无时区的日期字符串解析（G13）' },
    schema: [],
    messages: {
      missingTimezone:
        "无时区的日期字符串 '{{value}}' 解析结果依赖运行环境时区；请使用 ISO 8601 带时区格式（Z 或 ±hh:mm）。",
    },
  },
  create(context) {
    function checkLiteral(node) {
      if (node.type === 'Literal' && typeof node.value === 'string') {
        if (!isTimezoneSafeDateString(node.value)) {
          context.report({ node, messageId: 'missingTimezone', data: { value: node.value } });
        }
      }
    }
    return {
      NewExpression(node) {
        if (
          node.callee.type === 'Identifier' &&
          node.callee.name === 'Date' &&
          node.arguments.length === 1
        ) {
          checkLiteral(node.arguments[0]);
        }
      },
      CallExpression(node) {
        if (
          node.callee.type === 'MemberExpression' &&
          node.callee.object.type === 'Identifier' &&
          node.callee.object.name === 'Date' &&
          node.callee.property.type === 'Identifier' &&
          node.callee.property.name === 'parse' &&
          node.arguments.length === 1
        ) {
          checkLiteral(node.arguments[0]);
        }
      },
    };
  },
};

const noUnitConversionInBusiness = {
  meta: {
    type: 'problem',
    docs: { description: '业务代码内禁止展示单位换算（G13），换算仅限前端 utils/units.ts' },
    schema: [
      {
        type: 'object',
        properties: { allowedFiles: { type: 'array', items: { type: 'string' } } },
        additionalProperties: false,
      },
    ],
    messages: {
      forbidden:
        "业务代码禁止调用单位换算函数 '{{name}}'；API 只输出基础单位，展示换算仅允许在前端 utils/units.ts。",
    },
  },
  create(context) {
    const { allowedFiles = [] } = context.options[0] ?? {};
    if (isAllowedFile(context, allowedFiles)) return {};
    return {
      CallExpression(node) {
        let name = null;
        if (node.callee.type === 'Identifier') name = node.callee.name;
        else if (
          node.callee.type === 'MemberExpression' &&
          node.callee.property.type === 'Identifier'
        ) {
          name = node.callee.property.name;
        }
        if (name && DISPLAY_UNIT_CONVERSION_FNS.test(name)) {
          context.report({ node, messageId: 'forbidden', data: { name } });
        }
      },
    };
  },
};

const noGcj02Persist = {
  meta: {
    type: 'problem',
    docs: { description: '禁止在非渲染层使用 GCJ-02 坐标（G13），落库与 API 仅允许 WGS84' },
    schema: [
      {
        type: 'object',
        properties: { allowedFiles: { type: 'array', items: { type: 'string' } } },
        additionalProperties: false,
      },
    ],
    messages: {
      forbidden:
        '禁止在渲染/导航层之外使用 GCJ-02（{{name}}）；数据库与 API 只允许 WGS84，GCJ-02 仅限前端 utils/geo.ts。',
    },
  },
  create(context) {
    const { allowedFiles = [] } = context.options[0] ?? {};
    if (isAllowedFile(context, allowedFiles)) return {};
    function check(node, name) {
      if (typeof name === 'string' && GCJ02_PATTERN.test(name)) {
        context.report({ node, messageId: 'forbidden', data: { name } });
      }
    }
    return {
      Identifier(node) {
        check(node, node.name);
      },
      Literal(node) {
        if (typeof node.value === 'string') check(node, node.value);
      },
    };
  },
};

const noProcessEnvOutsideConfig = {
  meta: {
    type: 'problem',
    docs: { description: '禁止在 config 目录之外读取 process.env（配置集中原则）' },
    schema: [],
    messages: {
      forbidden:
        '禁止在 config 目录之外读取 process.env；请通过 config 模块统一导出（架构原则 7）。',
    },
  },
  create(context) {
    return {
      MemberExpression(node) {
        if (
          node.object.type === 'Identifier' &&
          node.object.name === 'process' &&
          node.property.type === 'Identifier' &&
          node.property.name === 'env'
        ) {
          context.report({ node, messageId: 'forbidden' });
        }
      },
    };
  },
};

export default {
  rules: {
    'no-timezone-less-date': noTimezoneLessDate,
    'no-unit-conversion-in-business': noUnitConversionInBusiness,
    'no-gcj02-persist': noGcj02Persist,
    'no-process-env-outside-config': noProcessEnvOutsideConfig,
  },
};
