/** API 路由前缀（规范 §3.1 / 路由命名） */
export const API_PREFIX = '/api/v1';

/** 分页（规范 §5.3） */
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/** 返回行数与降采样上限（规范 §5.4.2 / §5.7） */
export const MAX_RAW_ROWS = 5000;
export const MAX_TRACK_POINTS = 800;
export const MAX_SERIES_POINTS = 1200;
export const MAX_HEATMAP_CELLS = 2000;

/** 降采样阈值（规范 §5.7） */
export const TRACK_MIN_DISTANCE_M = 50;
export const TRACK_MIN_INTERVAL_S = 10;

/** 展示时区（规范 §5.5） */
export const DISPLAY_TIMEZONE = 'Asia/Shanghai';

/** 查询超时（毫秒，规范 §5.4.2） */
export const QUERY_TIMEOUT_MS = {
  interactive: 3000,
  report: 10000,
} as const;
