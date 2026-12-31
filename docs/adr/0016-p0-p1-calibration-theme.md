# ADR-0016 P0 质量修复、能量流拆解与高级白主题

- 状态：已接受
- 日期：2026-12-31
- 决策者：架构负责人（本项目单人维护）

## 背景

移动端导航与部署加固完成后，对全系统做了一轮功能/UI 审计，发现以下影响可信度与日常使用的问题需要处理：

1. **驾驶评分失真**：真实库 positions 速度采样存在 GPS 跳变（如 31→64→55→34→18→45 km/h），直接对相邻 1.6s 采样做差分导致 8 km 通勤记录到 31–44 次「急加速」，多段正常行程评分恒为 0。
2. **行程/充电列表固定近 14 天**：数据超过 14 天后，历史记录在列表中不可见，且不能按地址搜索。
3. **报表环比口径失真**：当期未结束时与完整上期对比，页面却写「同长度周期对比」；趋势图还会画出未来日期的空柱。
4. **未闭环充电误报实时**：TeslaMate 残留的 `end_date IS NULL` 充电记录数天不结束，页面持续显示绿色「实时」。
5. **能量流拆解缺失**：M3 需求中的行驶/空调/电池加热/回收拆解未实现。
6. **主题**：浅色主题偏灰白、缺少质感，且无「跟随系统」与快捷切换入口。

## 决策

### 1. 驾驶事件抗噪（`driving.*` 口径校准，不改变评分公式权重）

- 速度先做 **3 点中值平滑**：仅纳入与当前采样时间差 ≤ `MAX_ACCEL_SAMPLE_GAP_S`(10s) 的相邻速度；相邻点间隔 >10s 的区间仍剔除并打断事件。
- 平滑后加速度需 **连续 `DRIVING_EVENT_CONFIRM_SAMPLES`(2) 个采样同向超阈值**才确认为一次急加速/急刹事件；事件记录在确认点（同向段第 2 个采样），同段不重复计数。
- 阈值常量：`DRIVING_SPEED_SMOOTH_WINDOW=3`、`DRIVING_EVENT_CONFIRM_SAMPLES=2`（`packages/shared/src/metrics/thresholds.ts`）。
- 纯函数 `detectDrivingEvents`（`modules/metric/metric.driving.ts`）与 SQL `drive-driving-summary.sql` / `drive-driving-events.sql` 保持同一算法；`drive.repository.ts` 透传确认采样数。
- 真实库复测（2026-12-31）：drive 74/73/68/66/72/70 评分由 6/0/0/0/89/86 调整为 95/78/84/83/92/97，事件数 0–8 次，符合城市通勤特征。
- 评分权重公式不变（`DRIVING_SCORE_WEIGHTS`），无需修改附录 A 指标公式；registry 与单测同步补充。

### 2. 列表时间范围与服务端搜索

- `GET /drives`、`GET /charges` 新增可选 `q`（≤40 字符，服务端转义 `% _ \` 后做 `ILIKE ... ESCAPE '\'`），匹配起终点/充电地点地址名称、道路、城市、区县、display_name 与记录 ID；`drive-count` / `charge-summary` 使用相同条件保证总数一致；列表缓存键包含 `q`。
- 前端行程/充电页新增范围胶囊（近 14/30/90 天、历史全部）与搜索框（320ms 防抖）；「历史全部」以车辆数据起点至当前时间为窗口。

### 3. 报表同长度对比与趋势截止到当前

- `getPreviousPeriodRange(range, now)`：当 `now ∈ [range.start, range.end)`（当前周期进行中）时，上一周期截断为与本期已过去时长等长（`label` 显示实际截断日期）；历史周期仍对比完整上一自然周期。
- `getTrend` 将查询 `to` 截断到当前时刻，避免未来日期空柱。
- 页面文案「本期与上期同长度周期对比」与实现一致。

### 4. 进行中充电记录 stale 识别

- 共享常量 `ONGOING_CHARGE_STALE_HOURS = 12`：`end_date IS NULL` 且 `startDate` 超过 12 小时的充电记录不再显示绿色「实时」，改为「数据异常 / 记录未闭环」并停止 60s 轮询，提示在 TeslaMate 中重算。

### 5. 能量流拆解

- `integratePower` 扩展：按放电区间（功率为正）按优先级拆分为 电池加热（任一端 `batteryHeaterOn`）→ 驻车空调（未移动且 `isClimateOn`）→ 行驶（任一端速度 >0）→ 其他驻车；回收电量沿用负功率积分；`energy.climate_share` 口径保持不变。
- `drive-positions.sql` 增加 `battery_heater_on` 列式聚合；`DriveDetail` 新增 `energyBreakdown`（放电合计 / 行驶 / 驻车空调 / 电池加热 / 其他驻车 / 回收）；轨迹预计算缓存旧载荷无该字段时自动回退重算。
- 行程详情新增「能量流拆解」条形与分项（基于功率积分，采样抽稀时标注「估算」）。

### 6. 高级白主题（Porcelain White）与主题系统

- `tokens.css` 重做 `:root[data-theme='light']`：暖瓷白底 `#f3f1ed` + 纯白卡片 + 墨色文字 `#17161b` + 保时捷红 `#cf1b22`，分层阴影与暖灰表面；`base.css` 为浅色主题增加柔和光感背景、卡片边线与顶栏/底栏半透明。
- `ThemeMode` 扩展为 `dark | light | system`：`system` 跟随 `prefers-color-scheme` 实时切换；首屏同步 `meta[name=theme-color]`。
- 顶栏新增一键切换按钮（深色 ↔ 高级白），设置页保留 深色 / 浅色 / 跟随系统 三档。

### 7. 其他

- 统计页新增「打印 / 存为 PDF」（浏览器打印对话框另存 PDF，`@media print` 隐藏导航与交互控件、按卡片分页）。
- 可访问性基础：全局 `:focus-visible` 焦点环、跳过导航直达主内容链接。
- 版本显示 `0.2.0`；统计报告充电单位换行/间距修正；`pnpm backup:app` 备份 app schema 脚本。

## 影响与回滚

- 无数据库结构变更（无新迁移）。
- 回滚：恢复 ADR-0016 之前的 `metric.driving.ts` / SQL / 前端文件即可；`energyBreakdown` 为新增可选字段，旧客户端忽略不影响。
- 测试：新增/更新驾驶事件、能量拆解、周期截断、滑动页签等单测；门禁 `pnpm gate` 全通过。
