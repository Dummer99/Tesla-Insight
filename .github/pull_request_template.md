## 变更说明

<!-- 变更属于哪个模块？解决了什么问题？ -->

- 模块：
- 关联 issue / ADR：

## PR 检查清单（ARCHITECTURE_GOVERNANCE §11）

- [ ] 变更属于明确模块，未跨层调用
- [ ] 新接口有 Zod schema、错误码、权限码、分页与时间范围校验
- [ ] Controller 无 Prisma/pg，Service 无 `req/res`
- [ ] 跨模块仅引用 `index.ts`
- [ ] 数据访问只在 `infra/teslamate`（只读）或 `infra/prisma`（app schema）
- [ ] 大表查询带 `carId` + 时间窗，附 `EXPLAIN`，无 Seq Scan
- [ ] 前端请求走 `api` 层，组件无直接 Axios，图表/地图走封装组件
- [ ] 指标使用 `metricId` 并已登记附录 A，未在前端重算
- [ ] 时间按 UTC 输出、`Asia/Shanghai` 展示；金额与单位按基础单位输出
- [ ] 坐标仅 WGS84 落库，GCJ-02 只在渲染层
- [ ] 数据库变更含 migration，未手改历史迁移，未触碰 `public`/`private`
- [ ] 命名符合规范，无中文/空格/临时文件
- [ ] 无裸 `any`、无密钥、无生产 `console.log`
- [ ] 新增功能附空态与降级说明（数据不足/未配置/能力关闭/上游失败）
- [ ] 关键逻辑有测试或说明
- [ ] 新增依赖已说明用途、License、体积与安全影响

## ARCHITECTURE_EXCEPTION（仅确需突破门禁时填写）

- 违反规则：
- 原因：
- 影响范围：
- 替代方案：
- 清理期限：
- 负责人：
