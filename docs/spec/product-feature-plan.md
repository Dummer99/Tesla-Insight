# Tesla 个人数据分析 App —— 功能方案

> 定位：个人自用的 Tesla 车辆数据分析产品（PC 端 Web + 手机 App / PWA），功能对标 Mytess 这类"车主数据助手"。
> 数据底座：自建 TeslaMate（PostgreSQL `teslamate`）+ TeslaMate 对外 API。
> 编制日期：2026-12-30　|　数据采样区间：2026-12-17 ~ 2026-12-30（13 天，持续增长中）

---

## 一、结论先行

基于现有库中的 22 张表，**除"胎压监测""哨兵/安防事件""保养工单"外，主流车主数据分析 App 的能力基本都能落地**。核心原因是 `positions`（24 万条 / 中位采样间隔 1.6 秒）+ `drives` + `charging_processes` + `charges` + `states` 这五张表已经覆盖了「位置、速度、功率、电量、温度、海拔、充电曲线、车辆状态」全部原始维度。

需要额外补齐的只有三类：

| 缺口 | 影响功能 | 补齐方式 |
| --- | --- | --- |
| `geofences` 为空、`tou_rates` 为空 | 家/公司识别、分时电价费用 | 在 App 里做围栏与电价配置，写入现有扩展表 |
| 无"电池健康/衰减"独立表 | SOH 趋势曲线 | 用 `positions` 续航/电量采样 + 充电满充点自算，另建衍生表 |
| 无告警、保养、标签类表 | 提醒中心、行程标签、保养记录 | 在 `app` 独立 schema 中自建，不碰 TeslaMate 原表 |

---

## 二、数据资产盘点

### 2.1 数据表 → 可用能力映射

| 表 | 行数 | 关键字段 | 可支撑的功能 |
| --- | --- | --- | --- |
| `positions` | 240,518 | `date`、经纬度、`speed`、`power`、`battery_level`/`usable_battery_level`、`odometer`、三种续航、`outside_temp`/`inside_temp`、`elevation`、`is_climate_on`、`battery_heater*`、胎压 4 项 | 轨迹回放、能耗曲线、驾驶行为、电池健康、温控分析、海拔/能量流 |
| `drives` | 65 | 起止时间、`distance`、`duration_min`、`speed_max`、`power_max/min`、起止电量与续航、`ascent`/`descent`、起终点地址/位置/围栏 | 行程列表与详情、里程统计、能耗对比、路线分析 |
| `charging_processes` | 5 | 起止时间、`charge_energy_added`/`used`、起止电量、`duration_min`、`cost`、`address_id`/`geofence_id` | 充电记录、充电报告、费用核算、充电地点 |
| `charges` | 2,599 | `date`、`charger_power`/`voltage`/`actual_current`/`phases`、`fast_charger_*`、`charge_energy_added`、`battery_level`、`outside_temp` | 充电曲线（功率-电量-SOC）、快充/慢充识别、充电温度影响 |
| `states` | 95 | `state`(online/offline/asleep)、起止时间 | 在线率、唤醒统计、待机耗电、哨兵式"停放监控"替代 |
| `updates` | 2 | `version`、起止时间 | 版本升级时间轴、升级前后能耗变化对比 |
| `addresses` | 32 | OSM 解析出的省市区/道路/POI、`osm_id` | 地点收藏、常去地点、按城市统计 |
| `geofences` | 0 | 名称、圆心、半径、`cost_per_unit`、`session_fee`、`billing_type` | 家/公司/充电站识别、地点级电价 |
| `tou_rates` / `tou_settings` | 0 / 1 | 时段、电价、星期掩码、季节有效期、默认电价 | 分时电价充电成本、峰谷占比 |
| `charging_processes_tou_cost` | 0 | `cost_tou`、`energy_by_period` | 单次充电的峰/平/谷电量拆解 |
| `charging_process_cost_overrides` | 0 | 覆盖费用、来源、单价 | 手工修正费用、历史金额迁移 |
| `terrain_elevation_queue` | 0 | `drive_id`、`attempted_at` | 高程补全任务（保障爬升/下降准确） |
| `cars` / `car_settings` | 1 / 1 | VIN、车型、`marketing_name`、电池容量、休眠策略 | 多车支持、能耗基线、采集策略展示 |
| `settings` | 1 | 单位、语言、主题 | 展示偏好（只读同步） |
| `private.tokens` | 1 | 加密令牌 | **不读取**，仅 TeslaMate 内部使用 |

### 2.2 数据质量实测（决定功能能否直接上线）

| 指标 | 实测结果 | 对功能的影响 |
| --- | --- | --- |
| 采样密度 | 中位间隔 **1.6 秒**，日均 1 万 ~ 3.8 万条 | 轨迹极精细，但前端必须做降采样（详见 §6.3） |
| 行程轨迹覆盖 | 65/65 段行程均有 `positions`，平均 3,694 条/段 | 轨迹回放 100% 可用 |
| 核心字段完整度 | `speed`/`power`/`battery_level` 100% 非空 | 能耗、驾驶行为分析可直接做 |
| 海拔 | 97% 有值（233,532 条） | 爬升/下降、能量流分析可用 |
| 续航字段 | 仅 2.9% 有值（6,986 条） | 电池健康需用"事件触发点"采样，不能逐点算 |
| 胎压 | 仅 2.9% 有值 | **胎压监控不可做**（车辆未上报），仅作可选占位 |
| 充电类型分布 | 1 次直流（峰值 177 kW）+ 4 次交流（7 kW / 220-232 V / 单相） | 快充曲线、家充成本两类分析都有样本 |
| 进行中记录 | `charging_processes.id=4` 无 `end_date` | 需处理"充电进行中"实时态 |
| 车辆状态 | `online` 平均 75 分钟、`offline` 平均 312 分钟、**无 `asleep`** | 因 Streaming API 常连，休眠统计意义有限，用 offline 近似"停放" |
| 历史长度 | 仅 13 天 | 月度/年度报表、电池衰减趋势需数据积累，属"越用越值钱"的功能 |

### 2.3 能力边界（明确做不到的）

1. **胎压监测**：采样中 97% 为空（车辆未上报），只能等车辆偶发上报或接入第三方胎压设备，无法做实时胎压与漏气告警。
2. **哨兵模式/安防事件**：TeslaMate 不采集哨兵事件，`states` 只能做"离线/在线"区间，无法替代哨兵录像与告警。
3. **保养工单、保险、年检**：库中无对应表，需自建（手工录入）。
4. **精确电池 SOH**：Tesla 不开放 BMS 原始数据，只能通过"满充续航 × 电量差"反推，精度约 ±2%，且需要多次满充样本。
5. **历史断档**：`positions` 起点是 2026-12-17，此前数据要么补导 Tesla 官方 CSV（`import_runs` 体系），要么为空。

---

## 三、功能对标（Mytess 类产品）

Mytess 这类个人车主 App 的共性能力可以归为 6 组，本方案的覆盖情况：

| 能力组 | 典型功能 | 本方案落地 | 依赖 |
| --- | --- | --- | --- |
| 车况总览 | 电量/续航/锁车/车窗/空调/位置、一键唤醒 | ✅ 实时（TeslaMate API） | TeslaMate API + 命令权限 |
| 行程记录 | 行程列表、轨迹地图、里程/时长/能耗 | ✅ 完整 | `drives` + `positions` |
| 充电管理 | 充电记录、充电曲线、费用、充电站 | ✅ 完整（费用需配电价） | `charging_processes` + `charges` + `tou_rates` |
| 能耗分析 | Wh/km、能耗排名、温度/速度影响、能量回收 | ✅ 完整 | `positions` + `drives` |
| 电池健康 | SOH 趋势、续航衰减、充电习惯评分 | ⚠️ 可做，需积累满充样本 | `positions`（续航/电量点） |
| 提醒与报告 | 低电/忘充电/忘锁车提醒、周报月报 | ✅ 可做（提醒需自建规则表） | `app` schema + 推送通道 |
| 远程控制 | 锁车/开空调/鸣笛/闪灯/充电控制 | ✅ 可做（危险操作需二次确认） | TeslaMate 命令 API |

---

## 四、功能模块方案

信息架构（手机端底部 5 Tab + PC 端左侧导航）：

```
总览 Dashboard │ 行程 Drives │ 充电 Charging │ 车辆 Car │ 统计 Stats
```

### M1 总览 Dashboard（P0）

**目标**：打开 3 秒内看到"车现在怎么样 + 今天花了多少"。

| 功能点 | 内容 | 数据来源 |
| --- | --- | --- |
| 车辆状态卡 | 电量环、可用/额定续航、是否充电中（含功率与预计充满时间）、锁车/空调/温度 | API `/cars/:id/status` + `positions` 最新一条 |
| 今日/本周概览 | 今日里程、行程数、充电量、充电费用、平均能耗 | `drives`、`charging_processes` 聚合 |
| 最近位置 | 地图缩略图 + 地址文字（"杭州市西湖区xx路"） | `positions` 最新 + `addresses` |
| 状态时间轴 | 在线/离线/充电/行驶四色时间条（24h） | `states` + `drives` + `charging_processes` |
| 快捷入口 | 一键开空调、闪灯找车、开始充电 | 命令 API |

**PC 版差异**：卡片横向铺开，右侧常驻地图；**App 版**：单列卡片 + 大号电量环。

### M2 实时车况与远程控制（P0）

| 功能点 | 说明 | 依赖 |
| --- | --- | --- |
| 实时刷新 | 页面前台时 30 秒轮询 `/status`；后台时关闭 | API |
| 定位与找车 | 地图定位当前车辆、与我的距离、导航跳转（高德/Apple Maps） | `positions` + API |
| 远程命令 | 解锁/上锁、空调开关与温度、座椅加热、鸣笛、闪灯、开启充电、设置充电上限 | TeslaMate 命令 API（需开启授权） |
| 车辆健康摘要 | 车机版本、上次唤醒时间、车门/车窗状态 | API + `updates` |
| 安全约束 | 所有写操作二次确认 + 操作日志留痕 | 自建 `app.command_logs` |

> 备注：命令 API 是唯一"写"侧能力。若 TeslaMate 未开启命令权限，则 M2 降级为纯展示，不影响其他模块。

### M3 行程（P0，产品核心）

| 功能点 | 说明 | 数据来源 |
| --- | --- | --- |
| 行程列表 | 时间、起终点、距离、时长、能耗、平均/最高速度，支持按日期/距离/能耗排序与筛选 | `drives` |
| 行程详情 | 顶部 4 个指标（距离/时长/耗电/能耗）、海拔剖面、速度-功率双轴曲线、电量曲线 | `positions`（按 `drive_id` 取） |
| 轨迹回放 | 地图上按时间播放轨迹，可拖动进度条、查看着色（按速度/功率/海拔渐变色） | `positions` |
| 行程对比 | 选 2~N 段行程叠加对比能耗曲线；与"同路线历史"自动匹配（起终点地址相近） | `drives` + `addresses` |
| 能量流拆解 | 行驶耗电 / 空调耗电 / 电池加热耗电 / 回收电量 占比 | `positions`（`is_climate_on`、`battery_heater_on`、`power` 积分） |
| 行程标签 | 通勤/商务/自驾游/接送，手工打标，可批量 | 自建 `app.drive_tags` |
| 备注与照片 | 行程备注、票据照片（自驾游记账） | 自建 + 对象存储 |

**关键指标**：本库 65 段行程距离 0.07 ~ 40.69 km（均值 9.04 km），符合市内通勤特征，列表需默认按"日"分组。

### M4 充电与费用（P0）

| 功能点 | 说明 | 数据来源 |
| --- | --- | --- |
| 充电列表 | 时间、地点、类型（直流/交流）、充入电量、时长、平均/峰值功率、费用 | `charging_processes` + `charges` 判定类型 |
| 充电详情曲线 | 功率-SOC 曲线（快充特征曲线）、电压/电流、温度、`battery_heater_on` 标记 | `charges` |
| 充电分析 | 快充 vs 慢充占比、各充电站次数与花费、充电时段分布 | 聚合 |
| 分时电价成本 | 按 `tou_rates` 计算峰/平/谷电量与费用（写入 `charging_processes_tou_cost`） | TOU 扩展表 + 函数 `compute_tou_cost()` |
| 家充成本 | 按 `geofences.cost_per_unit` / `session_fee` / `billing_type` 计算 | `geofences` |
| 费用修正 | 手工覆盖单价或总价（`charging_process_cost_overrides`） | 扩展表 |
| 充电效率 | `charge_energy_added` vs `charge_energy_used` 差值 = 充电损耗率（本库实测 3.4% ~ 5.9%） | 两字段比 |
| 进行中充电 | 实时功率、已充 kWh、预计充满时间、SOC 变化 | API + `charges` |

**落地前提**：需先配 `geofences` 与 `tou_rates`（当前均为空），否则只能展示"无费用"。

### M5 电池健康（P1，需数据积累）

| 功能点 | 说明 | 算法要点 |
| --- | --- | --- |
| SOH 趋势 | 满充续航 / 新车标称续航 → 健康度百分比曲线 | 取"充电结束且 SOC≥95%"时的 `rated_battery_range_km`，除以标称值（`car_settings.usable_kwh_new` 反推） |
| 续航达成率 | 实际行驶距离 / 表显续航下降 | `Σ drives.distance` ÷ `Σ(起续航-终续航)` |
| 可用容量估算 | 单次充电：ΔkWh ÷ ΔSOC% × 100 | 用 `charge_energy_added` / (end-start) |
| 充电习惯评分 | 快充占比、80% 以上停留时长、深度放电次数 | `charging_processes` 统计 |
| 温度影响 | 同 SOC、不同温度下的续航差异散点 | `positions` 续航 × `outside_temp` |
| 衰减告警 | SOH 环比下降超过阈值（如 1%）时提醒 | 自建告警规则 |

**数据现状**：续航字段仅 2.9% 有值且只有 13 天历史，**当前只能出"1 个点"，趋势图需 1~3 个月数据**。建议该模块先做好数据采集（每次充电结束落一条快照到 `app.battery_snapshots`），后续自动出图。

### M6 驾驶行为与安全（P1）

| 功能点 | 说明 | 计算依据 |
| --- | --- | --- |
| 驾驶评分 | 0~100 分，由急加速、急减速、超速、怠速占比加权 | `positions` 相邻点 dv/dt |
| 急加速/急刹事件 | 识别加速度 > 0.3g / < -0.35g 的片段，地图打点 | `positions` |
| 超速统计 | 超过限速或固定阈值（如 120 km/h）的时长占比 | `positions` |
| 能量回收 | 回收电量（`power`<0 积分）与占总耗电比 | `positions` |
| 空调使用 | 空调开启时长占比、设定温度分布、空调对能耗贡献 | `positions`（`is_climate_on`、`driver_temp_setting`） |
| 单踏板驾驶度 | 减速中回收占比（几乎不用机械刹车 = 高回收率） | `power` < 0 片段 |
| 驾驶时段画像 | 早晚高峰/夜间行驶占比、连续驾驶时长（疲劳提醒） | `drives` |

### M7 地图与地理（P1）

| 功能点 | 说明 | 数据来源 |
| --- | --- | --- |
| 全量轨迹热力图 | 所有行程轨迹叠加，按频次着色，看"我常去哪" | `positions`（需降采样） |
| 常去地点识别 | 聚类停留点，自动命名（家/公司/常去商场），支持设为围栏 | `positions` + `geofences` |
| 行政区足迹 | 按市/省统计到访次数与里程（旅行地图） | `addresses` 的 `city`/`state`/`country` |
| 充电地图 | 充电地点分布、各站次数/花费 | `charging_processes` + `addresses` |
| 位置轨迹纠偏 | 中国区 GCJ-02 偏移修正（库内已有 `wgs84_to_gcj02_lat/lng` 函数） | 扩展函数 |
| 地址管理 | 地址缓存浏览、POI 重命名、合并 | `addresses` |

> 说明：`positions` 存的是 WGS84，国内地图（高德/腾讯）需 GCJ-02，直接调库中现成函数即可，避免"轨迹漂移"。

### M8 统计报表（P1）

| 报表 | 内容 | 粒度 |
| --- | --- | --- |
| 周报 / 月报 | 里程、行程数、充电次数与费用、平均能耗、最佳/最差能耗行程、对比上期 | 自动生成 + 可分享长图 |
| 年度总结 | 总里程、总充电量、总花费、碳减排、常去城市、驾驶评分变化 | 年度 |
| 能耗趋势 | Wh/km 按日/周/月趋势，叠加温度曲线看相关性 | 时间序列 |
| 成本分析 | 每公里成本、充电 vs 家充成本、月度电费 | 聚合 |
| 里程对比 | 与燃油车等效油费对比（可配置油价） | 自定义基线 |
| 数据看板 | PC 端自定义图表仪表盘（拖拽组件） | 自定义 |

### M9 提醒与通知（P2）

| 规则 | 触发条件 | 通道 |
| --- | --- | --- |
| 低电量 | SOC < 20% 且未充电 | App 推送 / 企业微信 / 飞书 |
| 忘充电 | 22:00 后到家围栏内且 SOC < 50% | 推送 |
| 忘锁车 | 离车 10 分钟且未落锁 | 推送 |
| 充电异常 | 充电中功率突降为 0 且未拔枪 | 推送 |
| 长时间停放 | 停放 > 7 天 | 推送 |
| 电池健康 | SOH 环比下降 > 1% | 推送 |
| 保养提醒 | 里程达阈值 / 距上次保养超 N 月 | 自建保养表 |
| 保险/年检 | 到期前 30/7 天 | 自建 |

> 推送通道建议：App 内推送（Web Push / APNs）+ 一个 IM 机器人（飞书/企业微信），无需自建短信。

### M10 数据管理与设置（P0）

| 功能点 | 说明 |
| --- | --- |
| 单位切换 | km/mi、℃/℉、bar/psi（读 `settings`，前端自行换算） |
| 主题 | 浅色/深色/跟随系统（呼应 `settings.theme_mode`） |
| 多车切换 | `cars` 支持多行，按 `display_priority` 排序 |
| 数据导入 | 上传 Tesla 官方 CSV 导出包，走 `import_runs` 体系并展示进度/拒绝行 |
| 数据质量页 | 各表行数、缺失率（如胎压 97% 缺失）、断档日期，一键触发高程补全 |
| 导出 | 行程/充电记录导出 CSV、PDF 年报 |
| 数据源配置 | TeslaMate API 地址与 token、数据库连接（只读） |
| 只读保护 | 除 `app` 自建 schema 外，对 TeslaMate 表一律只读，防止升级迁移冲突 |

---

## 五、关键指标定义与公式

| 指标 | 公式 | 说明 |
| --- | --- | --- |
| 百公里能耗 | `Σ电量变化(kWh) / Σ距离(km) × 100` | 优先用 `usable_battery_level` 差值 × 可用容量 |
| 行程能耗 | `(start_usable% - end_usable%) × 可用容量 / distance` | 与 TeslaMate 口径保持一致 |
| 表显能耗 | `Σ(power × Δt) / distance` | `power` 为负时是回收，需区分符号 |
| 充电损耗率 | `(charge_energy_used - charge_energy_added) / charge_energy_used` | 本库 4 次完整充电实测 3.4% ~ 5.9% |
| SOH | `当前满充额定续航 / 新车标称续航 × 100%` | 需 SOC≥95% 样本 |
| 续航达成率 | `实际里程 / (start_rated_range - end_rated_range)` | > 1 表示表显保守 |
| 驾驶评分 | `100 - (急加速×2 + 急刹×3 + 超速时长占比×50 + 怠速占比×20)`，下限 0 | 权重可配置 |
| 每公里成本 | `Σ充电费用 / Σ里程` | 分家充/公充 |
| 碳减排 | `里程 × 0.192 kg CO₂/km`（燃油车均值 − 电网因子） | 参数可配 |

---

## 六、技术方案建议

### 6.1 架构

```mermaid
flowchart LR
    subgraph 数据源
        TM[(TeslaMate PostgreSQL)]
        API[TeslaMate HTTP API<br/>/api/v1/cars/...]
    end

    subgraph 后端
        SVC[API 服务<br/>FastAPI / NestJS]
        AGG[聚合与缓存层<br/>物化视图 + Redis]
        JOB[定时任务<br/>SOH 快照/报表/提醒]
    end

    subgraph 前端
        WEB[PC Web<br/>React + ECharts]
        APP[手机 App / PWA<br/>React Native / Flutter]
    end

    TM -- 只读 SQL --> SVC
    API -- REST 轮询 --> SVC
    SVC --> AGG
    JOB --> TM
    SVC -- JSON --> WEB
    SVC -- JSON --> APP
    JOB -- 推送 --> APP
```

### 6.2 数据访问策略（重要）

1. **只读 + 旁路**：TeslaMate 表只读；所有新增（标签、告警、保养、快照、命令日志）放独立 `app` schema，避免 TeslaMate 升级时的迁移冲突。
2. **预聚合**：`positions` 已 24 万行且持续增长（日均 1.8 万），列表页/趋势图不要实时扫全表。建议：
   - 日聚合物化视图 `app.mv_daily_stats`
   - 小时聚合 `app.mv_hourly_stats`
   - 每次行程做一次轨迹降采样存 `app.drive_tracks`（保留 ≤ 800 点/行程）
3. **查询超时保护**：对 `positions` 的任意查询强制带 `car_id` + 时间范围，缺一不执行。
4. **实时层分离**：实时状态只走 TeslaMate API（不查库），历史统计只查库。

### 6.3 轨迹降采样（性能关键）

中位采样间隔 1.6 秒 → 一段 40 km 行程约 3,700 点，全量渲染会卡。方案：

- 后端按「距离阈值 + 时间阈值」抽稀（如每 50 m 或每 10 s 保留一点），目标 ≤ 800 点；
- 前端地图按缩放级别再抽稀（Douglas-Peucker）；
- 曲线图用「LTTB」降采样到像素宽度级别。

### 6.4 实时性

| 场景 | 策略 |
| --- | --- |
| 前台车况卡片 | 30 s 轮询 `/status` |
| 充电进行中 | 60 s 轮询（充电 1~5 分钟才变化） |
| 后台/息屏 | 停止轮询，靠推送唤醒 |
| 数据推送 | 不建议接 TeslaMate 的 Streaming（1.6 s 粒度、耗电且 API 限流），用轮询足够 |

### 6.5 技术选型建议

| 层 | 推荐 | 备选 | 理由 |
| --- | --- | --- | --- |
| 后端 | Python FastAPI + SQLAlchemy | NestJS、Go | 数据分析/聚合脚本复用方便，SQL 直写 |
| 数据库 | 直接读 TeslaMate PG + `app` schema | 另起 PG 做数仓 | 数据量小（41 MB），无需数仓 |
| 缓存 | Redis（车况 30 s、聚合 5 min） | 内存缓存 | 减少 API 与 DB 压力 |
| PC 前端 | React + Tailwind + ECharts + MapLibre/高德 JS | Vue3 + ECharts | 图表能力强，地图国内适配好 |
| 移动端 | Flutter（一套代码 iOS/Android） | React Native / PWA | 图表与地图生态成熟，可打包上架 |
| 部署 | Docker Compose（4 个容器：web/api/redis/nginx） | 单机 PM2 | 与现有 TeslaMate 部署共存 |

---

## 七、数据补齐计划

| 优先级 | 任务 | 产出 | 说明 |
| --- | --- | --- | --- |
| P0 | 配置 `geofences`（家/公司/常充点） | 地点维度统计、充电站成本 | 当前 0 条，直接影响充电费用与地点功能 |
| P0 | 配置 `tou_rates` + `tou_settings.default_rate` | 分时电价成本 | 当前 0 条规则 |
| P0 | 修复 `charges` 与 `charging_processes` 数量不一致（2,599 vs 5） | 充电模块数据自洽 | 需排查采集/回填逻辑 |
| P1 | 新建 `app.battery_snapshots`（每次充电结束落快照） | SOH 趋势 | 越早开始越好 |
| P1 | 新建 `app.drive_tags`、`app.alerts`、`app.maintenance` | 标签、提醒、保养 | 自建 schema |
| P2 | 导入 Tesla 官方 CSV 补 2026-12-17 之前历史 | 月度/年度报表 | 走 `import_runs` |
| P2 | 高程补全任务跑通（`terrain_elevation_queue`） | 爬升/下降完整 | 当前 97% 已有海拔，缺口小 |

---

## 八、分期路线图

### 阶段一：MVP（先把"看得见"做出来）

| 交付 | 内容 |
| --- | --- |
| M1 总览 | 车况卡 + 今日概览 + 最近位置 |
| M3 行程 | 列表 + 详情（指标/海拔/曲线）+ 地图轨迹（静态） |
| M4 充电 | 列表 + 详情曲线 + 手工填费用 |
| M10 设置 | 单位/主题/多车/数据质量页 |
| 形态 | 响应式 Web（PC + 手机浏览器自适应），可先装成 PWA |

**验收**：手机上 5 个页面可用，行程详情加载 < 1.5 s，充电曲线正确渲染。

### 阶段二：分析深化（把"算得准"做出来）

| 交付 | 内容 |
| --- | --- |
| M6 驾驶行为 | 评分、急加速/急刹、回收率、空调占比 |
| M5 电池健康 | 快照采集 + 首版 SOH 与续航达成率 |
| M8 报表 | 周报/月报 + 分享长图 |
| M7 地图 | 热力图、常去地点聚类、行政区足迹 |
| M4 增强 | TOU 电价配置、家充成本、损耗分析 |

**验收**：能耗口径与 TeslaMate 原生 Grafana 面板误差 < 3%；月报可一键生成分享图。

### 阶段三：实时与移动端

| 交付 | 内容 |
| --- | --- |
| M2 实时 | 车况实时刷新 + 远程命令（二次确认 + 日志） |
| M9 提醒 | 低电/忘充电/忘锁车/充电异常推送 |
| App | Flutter 打包 iOS/Android，复用同一套 API |
| 桌面化 | PC 端可自定义仪表盘 |

**验收**：命令执行成功率 > 95%，提醒延迟 < 2 分钟，App 冷启动 < 2 s。

---

## 九、风险与待确认

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| TeslaMate 命令 API 未开启或有版本差异 | M2 远程控制不可用 | 先做只读，命令能力做开关；实施前联调确认版本接口 |
| 采样过密（1.6 s）导致图表卡顿 | 体验差 | §6.3 降采样 + 后端预聚合 |
| 续航字段稀疏、历史仅 13 天 | SOH/趋势类功能暂时空图 | 前端空态引导 + 后台持续采集快照 |
| 胎压 97% 缺失 | 胎压卡片无法做 | 隐藏该模块，避免误导 |
| 直接写 TeslaMate 原表 | 升级迁移失败/数据被覆盖 | 强制只读 + 独立 `app` schema |
| 单用户场景的安全 | 命令接口暴露风险 | 单账号登录 + HTTPS + 命令二次确认 + 操作日志 |

**需要你确认的 5 个问题**：

1. 是否要**远程控制**（开空调/解锁/鸣笛）？这决定是否需要申请 TeslaMate 命令权限与额外的安全设计。
2. 主力形态是 **PWA（一套代码）** 还是 **原生 App（Flutter）**？前者最快，后者体验最好且可上架。
3. 是否接受**新增独立 `app` schema** 存放衍生数据（推荐）？还是希望全部数据都只读、不留任何自建表？
4. 费用口径：只算**电费**，还是要把保险/保养/折旧算进 TCO？
5. 是否有 **2026-12-17 之前的历史数据**（Tesla 官方 CSV）需要一并导入？

---

## 十、附：可直接复用的查询基线

```sql
-- 日聚合（供总览/报表复用，建议做成物化视图）
CREATE MATERIALIZED VIEW app.mv_daily_stats AS
SELECT d.car_id,
       date_trunc('day', d.start_date)::date AS day,
       count(*)                    AS trips,
       round(sum(d.distance)::numeric, 1)  AS km,
       sum(d.duration_min)         AS minutes,
       round(avg(d.distance / nullif(d.duration_min, 0) * 60)::numeric, 1) AS avg_speed
FROM drives d GROUP BY 1, 2;

-- 单段行程的能耗与回收（含空调/加热拆分）
SELECT round(sum(power * extract(epoch FROM (date - lag_date)) / 3600)::numeric, 3) AS kwh_net,
       round(sum(CASE WHEN power < 0 THEN -power * extract(epoch FROM (date - lag_date)) / 3600 ELSE 0 END)::numeric, 3) AS kwh_regen,
       sum(CASE WHEN is_climate_on THEN extract(epoch FROM (date - lag_date)) ELSE 0 END) / 60 AS climate_min
FROM (SELECT date, power, is_climate_on, lag(date) OVER (ORDER BY date) AS lag_date
      FROM positions WHERE drive_id = $1) t;

-- 充电损耗率
SELECT id, round(((charge_energy_used - charge_energy_added) / nullif(charge_energy_used, 0) * 100)::numeric, 2) AS loss_pct
FROM charging_processes WHERE end_date IS NOT NULL ORDER BY start_date DESC;

-- 在线率（用 states 区间，未结束的按当前时间算）
SELECT state,
       count(*) AS segments,
       round((sum(extract(epoch FROM (coalesce(end_date, now()) - start_date))) / 60)::numeric, 1) AS minutes
FROM states GROUP BY state;
```

---

_本方案基于 2026-12-30 实测库结构（22 张表 / 24 万条位置采样 / 13 天历史）编制；表中所有"实测"数据均来自该库真实查询。_
