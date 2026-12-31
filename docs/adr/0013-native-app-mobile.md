# ADR-0013 原生 App 打包与移动端接入方案

- 状态：已接受（方案确定，打包与上架为后续实施项）
- 日期：2026-12-31
- 决策者：架构负责人（本项目单人维护）

## 背景

应用已具备响应式移动端布局、PWA（manifest + Service Worker + 图标）与单账号登录（ADR-0012，登录响应返回 Bearer token）。需求：明确原生 App 路线并保持与 Web 同一套代码与接口。

## 决策

1. **近端以 PWA 为移动端交付形态**：现有 `manifest.webmanifest` + `sw.js`（仅缓存应用壳与静态资源，`/api` 始终直连）已可添加到主屏幕；不额外维护原生代码。
2. **原生壳采用 Capacitor（后续阶段实施，不在本阶段引入依赖）**：
   - 复用 `apps/web` 构建产物（`webDir: apps/web/dist`），Android/iOS 原生工程仅作为薄壳；
   - **认证**：原生 WebView 不依赖 Cookie，登录后把响应中的 `token` 存入安全存储（iOS Keychain / Android Keystore，经 `@capacitor/preferences` 或安全存储插件）；`http.ts` 统一附带 `Authorization: Bearer <token>`；401 时清除令牌并回登录页；
   - **API 地址**：原生包内不再使用相对路径 `/api/v1`；增加运行时配置（构建期 `VITE_API_BASE_URL` 指向部署的 HTTPS 域名），生产必须 HTTPS（ATS / cleartext 默认禁止）；
   - **推送**：原生推送（APNs/FCM）需要新增服务端推送通道与设备令牌表（`app.push_devices`，新增迁移与 ADR），当前阶段沿用应用内告警 + 飞书/企业微信 Webhook（ADR-0014）；不做“把 Webhook 直接推给原生壳”的伪推送；
   - **地图**：高德 JS API 2.0 在 WebView 中按现有方式加载，需在高德控制台为原生 WebView 来源配置域名白名单；离线示意底图与 WGS84→GCJ-02 仅渲染层规则不变（ADR-0011）；
   - **离线**：复用 Service Worker 应用壳缓存；业务数据离线缓存不在第一阶段范围（远程库只读，前端不做写队列）；
   - **权限与隐私**：不申请定位/通讯录/相册等无关权限；不内置数据库凭据或任何密钥（登录凭据只存在服务端环境变量，见 ADR-0012）。
3. **发布边界**：应用商店上架（签名、隐私清单、审核材料）与 iOS 开发者账号属于部署运维事项，本阶段仅确定方案与约束，不生成原生工程。
4. **接口兼容约束**：后续新增接口继续保持 JSON 包络与 Bearer 可用；CORS 不开放通配 credentials；`/auth/logout` 吊销逻辑对 Web 与原生一致。

## 备选方案与放弃原因

- React Native / Flutter 重写：与现有 Vue 组件、设计系统（Obsidian Minimal）重复建设、成本高，放弃。
- 纯 WebView 手写外壳（无 Capacitor）：需自行维护 JS Bridge、权限与生命周期，Capacitor 生态成熟，放弃。
- 仅 PWA 不做原生：iOS 推送/后台能力受限，作为近期方案可接受，但保留 Capacitor 路线，故不作为唯一终局方案。
- 在客户端内置高德/数据库密钥：违反最小权限与凭据管理红线，放弃。

## 影响（架构 / 数据 / 性能 / 运维 / 安全）

- 数据：本阶段无新增表/迁移；后续推送需 `app.push_devices` 并单独 ADR。
- 安全：Bearer 令牌应存安全存储、HTTPS 必须、令牌过期与登出吊销与 Web 共用；客户端零密钥。
- 兼容性：现有 Web/PWA 行为不变；登录接口已返回 `token` 字段即在为原生做准备（ADR-0012）。
- 后续实施清单：接入 Capacitor 配置与原生工程、运行时 API 基址、Bearer 注入与安全存储、原生推送服务端通道、商店发布流程。
