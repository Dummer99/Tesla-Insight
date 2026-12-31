# ADR-0005 电池健康快照（app.battery_snapshots）与车辆标称参数（app.car_profiles）

- 状态：已接受
- 日期：2026-12-30
- 决策者：架构负责人（本项目单人维护）

## 背景

- M5 电池健康需要 SOH 趋势：公式 `battery.soh = 满充额定续航 / 标称额定续航 × 100`（附录 A），需要长期积累 SOC ≥ 95% 的满充样本。
- 实测库中 `positions.rated_battery_range_km` 仅 2.9% 有值，只能在“充电结束点”取数；`charging_processes.end_rated_range_km` 在每次已闭环充电上都有值（实测 4 次已完成充电：3 次 SOC 100% / 458.65 km，1 次 SOC 94%）。
- 标称续航来源：`car_settings.usable_kwh_new` 实测为 NULL、`cars.efficiency` 为 NULL，附录 A 的“用 usable_kwh_new 反推”不可用；SOH 缺少分母。

## 决策

1. **新表 `app.battery_snapshots`**（附录 B 已列）：`car_id, captured_at, soc, rated_range_km, capacity_est, charging_process_id, source, created_at`，`(car_id, charging_process_id)` 唯一，逻辑关联不加外键。迁移 `20261230020000_battery_and_profile`。
   - 采集：`battery.service.captureSnapshots` 幂等回填/同步每个已闭环充电过程的快照；
   - 触发：进程内任务每 10 分钟扫描（`battery.job.ts`，启动即跑一次）+ `POST /battery/snapshots/capture` + `GET /battery/overview` 惰性同步；
   - 容量估算样本：仅取 ΔSOC ≥ 30%（`CAPACITY_MIN_SOC_DELTA`）的充电，`capacity_est = added_kwh / ΔSOC% × 100`。
2. **新表 `app.car_profiles`**（补充进附录 B）：`car_id` 主键、`nominal_rated_range_km`、`usable_kwh_new`、`note`、`created_at/updated_at`。用于保存 TeslaMate 只读表中缺失的车辆标称参数：
   - SOH 的标称续航优先取 `car_profiles.nominal_rated_range_km`；未配置时 `soh.value = null` 且 `reason = NOMINAL_RANGE_NOT_CONFIGURED`，绝不使用“历史最大值”等伪基准；
   - `usable_kwh_new` 配置后，`drive` 模块的 `energy.trip_kwh` 自动改为精确口径（更新后失效行程详情缓存）；
   - API：`PUT /battery/profile`（写入 app schema，可清空）。
3. 标称值仅作为**用户可编辑配置**：联调时为 Model 3 RWD 50kWh 配置 469 km（与设计基线一致），SOH = 458.65 / 469 = 97.8%（3 个样本 → `dataReady=false`，界面标注“置信度低”，≥ 5 个样本才建议参考趋势）。

## 备选方案与放弃原因

- 写 `public.car_settings.usable_kwh_new`：违反只读红线，放弃。
- 用已观测最大满充续航作标称：SOH 恒为 ~100%，无法反映衰减，放弃。
- 在内存中计算不落库：无法长期积累样本，放弃。

## 影响（架构 / 数据 / 性能 / 运维 / 安全）

- 数据：两张表均位于 `app` schema，由 `tesla_app` 角色持有；无外键，不影响 TeslaMate；`battery_snapshots` 每个充电过程至多 1 行，保留策略为长期保留（随充电次数线性增长，可忽略）。
- 安全：`teslamate_ro` 角色无 `app` 访问权限；`tesla_app` 无 `public` 任何权限（本次同步实施角色分离并已验证）。
- 性能：快照采集为小结果集查询 + 幂等 upsert；`/battery/overview` 实测 2.5–3.6 s（远程链路）/ 毫秒级（本地）。

## 落地与回滚

迁移已应用；回滚可 `DROP TABLE app.battery_snapshots, app.car_profiles` 并移除路由与任务，不影响 TeslaMate 数据。
