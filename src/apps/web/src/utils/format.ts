/** 数字格式化（仅展示层；业务指标不在前端重算） */

export function formatNumber(value: number, digits = 0): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** 空值占位符，避免把缺失数据显示成 0 */
export const DASH = '—';

export function formatOrDash(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return DASH;
  return formatNumber(value, digits);
}

export function formatSignedPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined) return DASH;
  return `${formatNumber(value, digits)}%`;
}
