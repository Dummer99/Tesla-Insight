/**
 * 分层依赖门禁（规范 §10，G04）。
 * 命令：depcruise apps packages --config .dependency-cruiser.cjs（工作目录 src/）
 * @type {import('dependency-cruiser').IConfiguration}
 */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: '禁止循环依赖（红线 11）',
      from: {},
      to: { circular: true },
    },
    {
      name: 'api-controller-no-data-access',
      severity: 'error',
      comment: 'Controller 不得依赖 infra/* 或 *.repository.ts（红线 1）',
      from: { path: '^apps/api/src/modules/.+\\.controller\\.ts$' },
      to: { path: '^(apps/api/src/infra/|apps/api/src/modules/.+\\.repository\\.ts$)' },
    },
    {
      name: 'api-controller-no-pg-prisma',
      severity: 'error',
      comment: 'Controller 不得直接依赖 pg / prisma（红线 1）',
      from: { path: '^apps/api/src/modules/.+\\.controller\\.ts$' },
      to: { path: 'node_modules/(pg|@prisma/client|@prisma/adapter-pg)/' },
    },
    {
      name: 'api-service-no-express',
      severity: 'error',
      comment: 'Service 不得依赖 express / req / res（红线 2）',
      from: { path: '^apps/api/src/modules/.+\\.service\\.ts$' },
      to: { path: 'node_modules/express/' },
    },
    {
      name: 'api-repository-no-business',
      severity: 'error',
      comment: 'Repository 不得依赖 service / controller（红线 3）',
      from: { path: '^apps/api/src/modules/.+\\.repository\\.ts$' },
      to: { path: '^apps/api/src/modules/.+\\.(service|controller)\\.ts$' },
    },
    {
      name: 'api-only-infra-teslamate',
      severity: 'error',
      comment: 'modules 不得直接依赖 pg，只能经 infra/teslamate',
      from: { path: '^apps/api/src/modules/' },
      to: { path: 'node_modules/pg/' },
    },
    {
      name: 'api-only-infra-prisma',
      severity: 'error',
      comment: 'modules 不得直接依赖 prisma client，只能经 infra/prisma',
      from: { path: '^apps/api/src/modules/' },
      to: { path: 'node_modules/(@prisma/client|@prisma/adapter-pg)/' },
    },
    {
      name: 'common-no-modules',
      severity: 'error',
      comment: 'common 不得依赖 modules',
      from: { path: '^apps/api/src/common/' },
      to: { path: '^apps/api/src/modules/' },
    },
    {
      name: 'infra-no-modules',
      severity: 'error',
      comment: 'infra 不得依赖 modules',
      from: { path: '^apps/api/src/infra/' },
      to: { path: '^apps/api/src/modules/' },
    },
    {
      name: 'cross-module-only-index',
      severity: 'error',
      comment: '后端跨模块只能引用 modules/<x>/index.ts（红线 4）',
      from: { path: '^apps/api/src/modules/([^/]+)/' },
      to: {
        path: '^apps/api/src/modules/(?!$1/)',
        pathNot: '^apps/api/src/modules/[^/]+/index\\.ts$',
      },
    },
    {
      name: 'web-components-no-axios',
      severity: 'error',
      comment: '前端组件不得直接依赖 axios（红线 5）',
      from: { path: '^apps/web/src/(components|modules/[^/]+/components)/' },
      to: { path: 'node_modules/axios/' },
    },
    {
      name: 'web-no-cross-module-internal',
      severity: 'error',
      comment: '前端跨模块只能引用 modules/<x>/index.ts',
      from: { path: '^apps/web/src/modules/([^/]+)/' },
      to: {
        path: '^apps/web/src/modules/(?!$1/)',
        pathNot: '^apps/web/src/modules/[^/]+/index\\.ts$',
      },
    },
    {
      name: 'shared-pure',
      severity: 'error',
      comment: 'packages/shared 必须保持纯声明，不依赖框架与数据库',
      from: { path: '^packages/shared/' },
      to: { path: 'node_modules/(express|vue|@prisma/client|@prisma/adapter-pg|prisma|pg)/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(node_modules|dist|generated|coverage)' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      extensions: ['.ts', '.tsx', '.mjs', '.js', '.json', '.vue'],
    },
  },
};
