# ADR-0004 远程 TeslaMate 链路下的查询超时与传输策略

- 状态：已接受
- 日期：2026-12-30
- 决策者：架构负责人（本项目单人维护）

## 背景

真实环境联调（TeslaMate PostgreSQL @ db.example.com:5432，跨公网）实测：

- 单次 RTT 约 200 ms（稳定），大 payload 吞吐约 70–110 KB/s；小行多结果集按行发送时更慢（1,854 行约 3.6–5.2 s）。
- 数据库端计算很快：`EXPLAIN ANALYZE` 显示行程采样查询 `Execution Time 4.5 ms`，但服务端 `statement_timeout=3s` 会在**向慢客户端发送结果期间**触发（57014），把健康的交互查询杀掉。
- 概览页一次 fan-out 约 17 条并发查询；连接池 `max=5` 时排队等待超过 `connectionTimeoutMillis=5s`，报 “Connection terminated due to connection timeout”。

治理文档 §5.4.2 要求 statement_timeout 交互 3s / 报表 10s、单次返回 ≤ 5000 行原始采样，该约束不变。

## 决策

1. **服务端超时保持规范值**：连接级 `statement_timeout` 仍为交互 3s / 报表 10s（`QUERY_TIMEOUT_MS`）。
2. **客户端 `query_timeout` 放宽**：`statement_timeout + 15s` 宽限，仅用于兜底“连接挂死”，不再承担业务超时职责（`pool.ts`）。
3. **连接池调优**：交互池 `max=12`、报表池 `max=4`，`connectionTimeoutMillis=20_000`，`keepAlive=true`，以容纳概览页 fan-out 与远程 RTT。
4. **行程位置采样改为列式聚合**：`drive/drive-positions.sql` 用 `array_agg(... ORDER BY rn)` 以单行数组返回各列，避免 1,800+ 小数据行逐行传输；单次取回上限 `DRIVE_POSITION_FETCH_LIMIT = 1400`（超出按等步长抽稀并保留首尾，≤ 5000 行治理上限），抽稀时指标标记 `estimated=true`；曲线 LTTB ≤ 400 点、轨迹降采样 ≤ 800 点不变。
5. 行程/充电列表、详情等其余接口保持逐行返回（行数小、payload 小）。

## 备选方案与放弃原因

- 整体放宽 `statement_timeout` 到 15–30s：违反治理规范的超时口径，保护性变弱；放弃。
- 服务端分页游标（DECLARE/FETCH）分批拉取：可解决超时但实现与守卫复杂度高、总延迟拼装更慢；当前数据量下收益不足，放弃。
- 在 SQL 中直接完成功率积分只回传聚合值：减少传输，但会把指标公式复制到 SQL（指标单一实现原则）；放弃。

## 影响（架构 / 数据 / 性能 / 运维 / 安全）

- 架构：`infra/teslamate` 连接池参数与一条查询形态调整，不改变分层与守卫；`readOnlyQuery` 守卫、参数化、scope 校验不变。
- 性能：远程环境下行程详情端到端 2.6–5.8 s（受链路延迟支配）；本地/同机房部署为毫秒级。数据库端计算仍为毫秒级。
- 数据 / 安全：无写入；只读会话与 `statement_timeout` 仍在数据库侧强制执行。

## 落地与回滚

已随真实环境联调落地（`pool.ts`、`drive/drive-positions.sql`、`drive.service.ts`、`drive.types.ts`）。回滚时恢复逐行查询与 `max=5 / query_timeout+500ms`，并同步恢复 `DrivePositionRow`。
