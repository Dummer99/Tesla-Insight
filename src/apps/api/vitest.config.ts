import { defineConfig } from 'vitest/config';

/**
 * 覆盖率统计范围（ADR-0015）：核心业务规则与基础设施层（纯函数 / 服务 / 缓存 / 鉴权 / 通知 / 中间件）。
 * 不含 HTTP 路由装配（routes/controller）、数据库仓储与外部 IO 适配（由真实数据与 E2E 验证覆盖）。
 */
export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'coverage',
      include: [
        'src/modules/metric/**/*.ts',
        'src/modules/auth/auth.service.ts',
        'src/modules/channel/channel.service.ts',
        'src/modules/charging-cost/charging-cost.tou.ts',
        'src/modules/location/location.stay.ts',
        'src/modules/alert/alert.rules.ts',
        'src/modules/drive/drive.downsample.ts',
        'src/modules/stats/stats.trend.ts',
        'src/modules/stats/stats.report.ts',
        'src/modules/stats/stats.timeline.ts',
        'src/modules/stats/stats.export.ts',
        'src/common/utils/{geo,time,numeric,address,lttb}.ts',
        'src/infra/auth/session.ts',
        'src/infra/notifier/webhook.ts',
        'src/infra/cache/{index,lru-cache}.ts',
        'src/middlewares/permission.ts',
        'src/middlewares/error-handler.ts',
      ],
      exclude: ['**/*.spec.ts', '**/*.test.ts', 'src/generated/**'],
    },
  },
});
