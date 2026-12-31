# ADR-0006 大表指标：SQL 聚合与 TS 指标纯函数双实现约定

- 状态：已接受
- 日期：2026-12-30
- 决策者：架构负责人（本项目单人维护）

## 背景

治理文档要求指标公式只在 `modules/metric` 实现（纯函数、可单测）。但实测数据规模与远程链路限制：

- 行程原始采样 1,854–8,450 点/段，全量拉回 TS 积分在 3 s `statement_timeout` 内容易超时（ADR-0004）；
- 驾驶行为（急加速/急刹事件、超速/怠速时长）需要基于相邻采样 `dv/dt` 统计，若在抽稀后的采样上计算会漏检（超速/急加速片段被抽稀掉）。

## 决策

1. **TS 纯函数是口径的定义与参考实现**：`metric.energy.ts`（`integratePower` 等）、`metric.driving.ts`（`detectDrivingEvents`、`computeDrivingScore` 等）、`metric.battery.ts` 保持完整实现与单测。
2. **允许在 `infra/teslamate/queries/**` 中以只读 SQL 做等价聚合**，但必须满足：
   - 阈值不硬化在 SQL：由 `packages/shared/src/metrics/thresholds.ts` 常量作为参数传入（如 `HARD_ACCEL_G × GRAVITY_MPS2`、`OVERSPEED_KMH`、`MAX_ACCEL_SAMPLE_GAP_S`）；
   - SQL 只产出“中间量”（秒数、计数、净能量），评分/占比等公式运算仍在 TS（`computeDrivingScore`、`computeOverspeedRatio`、`computeIdleRatio`）；
   - 新增/修改口径时必须同步 TS 参考实现、SQL 与两边的测试，并在 PR 中说明一致性验证（当前已用真实库 drive 13/67/1 交叉核对）。
3. 目前采用该模式的 SQL：`drive/drive-energy.sql`（列表能耗）、`stats/energy-summary.sql`（14 日净耗电）、`drive/drive-driving-summary.sql`、`drive/drive-driving-events.sql`（驾驶行为，原始采样 SQL 聚合）；其余指标（SOH、容量、达成率、充电指标等）均在 TS 中直接计算。
4. 驾驶事件判定基于原始采样的相邻点速度差；城市走走停停路况下事件数可能偏多（速度量化噪声），界面展示“基于原始采样”的口径说明，不额外做平滑（保持与公式一致）。

## 备选方案与放弃原因

- 全部在 SQL 实现公式（包括评分）：公式散落多处、难以单测，放弃。
- 全部在 TS 实现（拉全量原始采样）：远程链路超时且大行程采样被抽稀导致漏检，放弃。

## 影响（架构 / 数据 / 性能 / 运维 / 安全）

- 架构：`modules/metric` 仍是口径唯一登记与文档化位置；Redis/缓存不涉及。
- 性能：SQL 聚合在数据库端完成，单行/少量行返回；行程详情额外 2 条查询（概览缓存 30 min）。
- 安全：全部为只读 SELECT，走 `readOnlyQuery` 守卫与参数化。

## 落地与回滚

已随 M5/M6 落地；若未来数据量/部署链路允许，可将 SQL 中间量回收到 TS 实现，对外接口不变。
