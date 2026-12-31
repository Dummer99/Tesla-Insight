# ADR-0001 功率符号约定与能量类指标口径澄清

- 状态：已接受（2026-12-30 第二版：按真实库实测数据修正符号方向）
- 日期：2026-12-30
- 决策者：架构负责人（本项目单人维护）

## 背景

`positions.power`（kW）的符号约定在文档间存在冲突：

- `docs/spec/teslamate-database-schema.md` 的字段说明写“放电为负、充电为正”；
- `docs/spec/product-feature-plan.md` §5 备注写“power 为负时是回收”；
- 附录 A 的公式 `energy.display = Σ(power×Δt)/distance`、`energy.regen_ratio = Σ|power<0 积分|/Σ|总耗电|` 未声明方向。

阶段一初版按 schema 文档实现后，**在真实库联调发现结果为负**：实测 drive 67（2026-12-30，1,854 条采样）：

| 指标 | 实测值 |
| --- | --- |
| `MIN(power)` / `MAX(power)` | −37 kW / +87 kW |
| `AVG(power)` | **+3.52 kW**（行驶中） |
| `power > 0` 点数 / `power < 0` 点数 | 1,227 / 537 |

行驶中均值为正 → 真实数据为 **放电（耗电）为正、能量回收为负**，与 schema 文档字段说明相反，与附录 A 公式字面方向一致。

## 决策

以真实库实测语义为准：

- `power > 0` = 电池放电（牵引/空调等耗电）；`power < 0` = 能量回收/回充；
- `energy.display`（表显能耗，Wh/km）= `Σ(power×Δt) / distance × 1000`（净耗电，回收已抵扣）；
- `energy.regen_ratio`（%）= `Σ_{power<0} |power|×Δt ÷ Σ_{power>0} power×Δt × 100`；
- `energy.climate_share`（%）= 空调开启区间放电电量 ÷ 总放电电量 × 100（区间任一端 `is_climate_on=true` 即计入）；
- 梯形积分；相邻采样间隔 > `MAX_SAMPLE_GAP_S`（60 s）的区间剔除；单侧功率为空用另一侧替代，不补零；
- 聚合能耗 `energy.consumption`（Wh/km）= Σ净耗电 kWh × 1000 ÷ Σ里程 km，距离 < 0.1 km 不计入。

实现位于 `apps/api/src/modules/metric/metric.energy.ts`，SQL 聚合（`drive-energy.sql`、`stats/energy-summary.sql`）与单测保持同一符号约定。

## 备选方案与放弃原因

- 沿用 schema 文档字段说明（放电为负）：与真实数据相反，能耗为负、回收占比恒为 0，已在联调中证伪，放弃。
- 对 power 取绝对值积分：丢失回收与放电区分，无法计算回收占比，放弃。

## 影响（架构 / 数据 / 性能 / 运维 / 安全）

- 架构：无分层变化；指标口径唯一实现仍在 `modules/metric`。
- 数据：无写入；所有查询仍为只读 SELECT。
- 性能：功率积分在服务端对单行程采样（≤ 5000 行）与 14 日聚合（report 超时 10 s）执行。
- 运维 / 安全：无影响。

## 落地与回滚

已随阶段一落地并按真实数据联调修正（67 个 API 单测覆盖符号方向）。若未来 TeslaMate 调整 power 符号，只需翻转 `integratePower` 与两处 SQL 的符号分支并升级 ADR。
