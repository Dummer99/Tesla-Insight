# ADR-0002 手工充电费用覆盖存储于 app.charge_cost_overrides

- 状态：已接受
- 日期：2026-12-30
- 决策者：架构负责人（本项目单人维护）

## 背景

M4「手工填费用」需要持久化用户录入的充电费用。TeslaMate 中文版扩展在 `public.charging_process_cost_overrides` 提供了同类表，但架构红线（治理文档 §5.4.1 / §9 第 9 条）规定 `public` schema 一律只读，本项目不得对 TeslaMate 表执行任何 DML。

## 决策

- 在自建 `app` schema 新建 `app.charge_cost_overrides`（Prisma 模型 `ChargeCostOverride`，迁移 `20261230010000_charge_cost_overrides`）：
  - `charging_process_id` 主键，与 `public.charging_processes.id` 为**逻辑关联，不加外键**（附录 B 约束 2）；
  - `total_cost numeric(10,4)`、`unit_price numeric(10,4)` 可空、`note varchar(255)`、`source`、`created_at/updated_at timestamptz`。
- 费用来源优先级（`charging-cost` 模块统一解析，红线 15）：
  1. `app.charge_cost_overrides`（本项目手工覆盖，可增删改）
  2. `public.charging_process_cost_overrides`（TeslaMate 中文版覆盖，只读）
  3. `public.charging_processes_tou_cost.cost_tou`（分时电价结果）
  4. `public.charging_processes.cost`（TeslaMate 原生费用）
  5. 以上皆无 → `amountYuan = null` 且 `reason = RATE_NOT_CONFIGURED`，前端禁止显示 0 元。
- API：`PUT /api/v1/charges/:id/cost`、`DELETE /api/v1/charges/:id/cost`（挂载于 `charging-cost` 模块，校验充电过程归属 `carId`）。

## 备选方案与放弃原因

- 写 `public.charging_process_cost_overrides`：违反数据底座只读红线，放弃。
- 仅保存在浏览器 localStorage：无法跨设备共享、无法参与统计指标，放弃。

## 影响（架构 / 数据 / 性能 / 运维 / 安全）

- 架构：Prisma schema 仅新增 `app` 模型，`check-schema` 门禁通过；`charge` 与 `charging-cost` 模块通过 `index.ts` 协作。
- 数据：仅写 `app` schema；迁移不含外键，不影响 TeslaMate 升级/回填。
- 性能：按主键读写，无额外索引需求。
- 运维：`pnpm prisma:migrate` 在部署时应用 `app` schema 迁移。
- 安全：输入经 Zod 校验（金额 0..1,000,000）；无敏感信息。

## 落地与回滚

已随阶段一落地。回滚：删除对应路由与 Prisma 模型并新增反向迁移（`DROP TABLE app.charge_cost_overrides`），不影响 TeslaMate 数据。
