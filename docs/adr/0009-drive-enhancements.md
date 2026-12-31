# ADR-0009 行程增强（标注、标签筛选、同路线历史、多行程对比、轨迹回放）

- 状态：已接受
- 日期：2026-12-31
- 决策者：架构负责人（本项目单人维护）

## 背景

行程模块仅有列表/详情基础能力。需求：行程标签/备注、标签筛选与排序/加载更多、同路线历史、多行程对比、轨迹回放。`public` schema 只读（红线 9），标注只能进 `app` schema。

## 决策

1. **`app.drive_annotations`**（迁移 `20261230060000_drive_annotations`）：`drive_id` 主键（逻辑关联 `public.drives`，**不加外键**）、`tags TEXT[] NOT NULL DEFAULT '{}'`、`note VARCHAR(255)`、时间戳。每段行程最多 8 个标签，每个 1–16 字符（服务端 trim/去重/截断），备注 ≤ 255 字符；清空 tags 且 note 为空即等价清除。写入后失效 `insight:drive:` 与 `insight:overview:` 缓存前缀。
2. **标注 API**（`/api/v1/drives`）：`PUT /:id/annotation`（upsert）、`DELETE /:id/annotation`（幂等，返回 removed）、`GET /tags`（标签计数，按次数降序）。行程列表/详情 DTO 直接携带 `tags` / `note`（列表批量读取 `app.drive_annotations` 合并，不产生 N+1）。`/tags`、`/compare` 固定路径先于 `/:id` 注册。
3. **标签筛选 + 排序 + 分页**：标签筛选先在 `app` schema 解析命中的 `drive_id` 数组，再作为参数下推到只读 SQL（`drive-list.sql` `$9`、`drive-count.sql` `$5`：`$n::int[] IS NULL OR d.id = ANY($n::int[])`；无匹配时传空数组，不出现全量回退）；总数与汇总与筛选条件一致。排序沿用白名单 `startDate|distance|durationMin|speedMax`；前端分页加载（每页 50，追加去重）。
4. **同路线历史 `GET /drives/:id/similar`**（`drive-similar.sql`）：以起终点地址 ID 匹配（共享起点或终点；起终点完全一致 `same_route=true` 优先），排除自身、按时间倒序、limit ≤ 20。不引入坐标聚类，保持与现有地址字典一致；能量复用 `drive-energy.sql`（按结果集合时间窗一次批量积分）。
5. **多行程对比 `GET /drives/compare?ids=a,b`**（`drive-compare.sql`）：2–5 个不重复 ID，顺序按请求顺序；复用行程汇总列与 `drive-energy.sql` 批量能耗，派生平均速度；不新增 metric。
6. **轨迹回放（纯前端）**：`DriveTrackPoint` 增加相对行程起点秒数 `tSec`（服务端降采样后保留）；`TrackMap` 内置播放/暂停/进度拖动/当前点标记，已行驶路段按速度或功率着色（阈值仅用于视觉分级，不构成指标口径）。不新增接口。
7. **轨迹坐标仍在渲染层转换**（高德 GCJ-02 仅渲染），不回写数据库。

## 备选方案与放弃原因

- 直接写 `public.drives` 扩展列或写 TeslaMate 公开表：违反只读红线，放弃。
- 标签筛选在应用层对单页结果过滤：会导致分页总数与汇总错误，放弃；改为 ID 下推 SQL。
- 同路线使用轨迹相似度（DTW/几何距离）：计算成本高、需拉取多段轨迹，个人数据量下地址 ID 匹配已足够，放弃。
- 回放使用第三方地图/动画库：引入体积与在线依赖，现有 SVG 轨迹组件扩展最一致，放弃。

## 影响（架构 / 数据 / 性能 / 运维 / 安全）

- 数据：新增一张 `app` schema 表，无公共表外键；删除行程标注只影响 app 数据。
- 性能：标注批量查询按 `drive_id IN (...)`；列表 SQL 仅多一个数组条件参数；同路线/对比一次批量能耗查询，结果缓存 30 分钟（行程详情 TTL），写标注主动失效。
- 安全：全部经既有路由与 Zod 校验，读写隔离不变（`tesla_app` 仅写 `app`，`teslamate_ro` 仅读 `public`）。

## 落地与回滚

迁移已应用；回滚删除路由与 `app.drive_annotations` 即可，TeslaMate 数据不受影响。既有列表/详情 DTO 新增字段为向后兼容增量。
