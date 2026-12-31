# TeslaMate 数据库结构说明

> 目标数据库：`teslamate` @ `db.example.com:5432`　|　导出时间：2026-12-30　|　来源：实时连接 PostgreSQL 实例自动采集

## 一、数据库概览

| 项目 | 值 |
| --- | --- |
| 数据库版本 | PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) |
| 数据库名称 | `teslamate` |
| 连接账号 | `teslamate` |
| 字符编码 / 排序规则 | UTF8 / en_US.utf8 |
| 数据库总大小 | 50 MB（其中表与索引约 41 MB） |
| Schema | `private`、`public` |
| 用户表数量 | 22 张（全部为普通表，无视图 / 物化视图） |
| 已启用扩展 | cube 1.5、earthdistance 1.2、plpgsql 1.0 |
| 迁移版本 | 最新迁移 `20261208120000`，共 109 条 |
| 应用版本 | TeslaMate v1.14.0（中文版扩展 SQL rev 14） |

**Schema 说明**

- `public`：TeslaMate 业务主数据与中文版扩展表，共 21 张表。
- `private`：仅 1 张表 `tokens`，存放 Tesla 账号的加密令牌。

## 二、数据快照

| 指标 | 值 |
| --- | --- |
| 车辆 | 1 台 —— Model 3 RWD（VIN 前缀 DEMO***，电池规格 50） |
| 位置采样 | 240,518 条，时间范围 2026-12-17 09:04:37 ~ 2026-12-30 02:52:13 |
| 行程 | 65 条，累计 587.6 km / 1700 分钟，累计爬升 3488 m |
| 充电过程 / 充电明细 | 5 / 2,599 条（明细时间范围 2026-12-20 10:41:49 ~ 2026-12-30 02:49:10） |
| 车辆状态区间 | 95 条（online 47 / offline 48，暂无 asleep） |
| 地址缓存 / 围栏 | 32 / 0 条 |
| 单位设置 | 长度 km、温度 C、胎压 bar、续航类型 rated、语言 zh |

## 三、表清单总览

| # | 表名 | 分类 | 行数 | 大小 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `car_settings` | 车辆 | 1 | 24 kB | 单车级别的采集/休眠行为配置，与 cars 一对一 |
| 2 | `cars` | 车辆 | 1 | 96 kB | 已绑定的车辆主数据；TeslaMate 每发现一辆车写入一行 |
| 3 | `settings` | 全局配置 | 1 | 32 kB | TeslaMate 全局设置（单行），记录单位、语言、主题、外部 URL 等 |
| 4 | `private.tokens` | 账号凭证 | 1 | 32 kB | Tesla 账号 OAuth token（加密后以 bytea 存储），供 TeslaMate 拉取车辆数据 |
| 5 | `drives` | 行驶数据 | 65 | 200 kB | 行程（Trip）汇总，由 positions 聚合而来，含起终点、里程、能耗与海拔变化 |
| 6 | `positions` | 行驶数据 | 240,518 | 39 MB | 核心遥测表：按时间采样的位置与车辆实时状态，数据量最大 |
| 7 | `charges` | 充电数据 | 2,599 | 992 kB | 充电过程中的逐条采样明细，由 positions 提取，记录功率、电压、电流、温度等 |
| 8 | `charging_processes` | 充电数据 | 5 | 72 kB | 充电过程汇总（一次插枪到拔枪），含起止电量、充电量、费用与位置 |
| 9 | `states` | 车辆状态 | 95 | 88 kB | 车辆状态区间（online / offline / asleep），用于计算在线率与耗电统计 |
| 10 | `updates` | 车辆状态 | 2 | 40 kB | 车机软件版本更新记录（含安装起止时间） |
| 11 | `addresses` | 地理信息 | 32 | 128 kB | 反向地理编码（OSM / Nominatim）缓存，避免重复请求地址服务 |
| 12 | `geofences` | 地理信息 | 0 | 8192 bytes | 用户自定义圆形地理围栏，可绑定电价与计费方式 |
| 13 | `import_file_checkpoints` | 数据导入 | 0 | 24 kB | 导入批次内的文件级断点，支持中断后续传 |
| 14 | `import_rejections` | 数据导入 | 0 | 24 kB | 导入过程中被拒绝的行及原因，便于排查脏数据 |
| 15 | `import_runs` | 数据导入 | 0 | 24 kB | Tesla 官方数据导出包（CSV）的导入批次记录 |
| 16 | `charging_process_cost_overrides` | 中文版扩展 | 0 | 16 kB | 充电费用覆盖表（手工单价 / 历史金额迁移），带来源标记 |
| 17 | `charging_processes_tou_cost` | 中文版扩展 | 0 | 16 kB | 旁路存储 TOU 计算得到的充电费用，不修改 TeslaMate 原表 |
| 18 | `terrain_elevation_queue` | 中文版扩展 | 0 | 8192 bytes | 地形高程补全任务队列（按行程），用于补齐 ascent / descent |
| 19 | `teslamate_cn_extension_meta` | 中文版扩展 | 1 | 32 kB | 中文版扩展的版本元信息（SQL 修订号 + 项目版本） |
| 20 | `tou_rates` | 中文版扩展 | 0 | 32 kB | 分时电价（TOU）规则表：按围栏 + 小时区间 + 星期 + 有效期定义电价 |
| 21 | `tou_settings` | 中文版扩展 | 1 | 32 kB | 分时电价系统全局设置（单行），含默认电价 |
| 22 | `schema_migrations` | 系统 | 109 | 24 kB | Ecto 迁移版本历史，记录已执行的数据库迁移 |

## 四、实体关系图

```mermaid
erDiagram
    car_settings ||--|| cars : "settings_id"
    cars ||--o{ positions : "car_id"
    cars ||--o{ drives : "car_id"
    cars ||--o{ charging_processes : "car_id"
    cars ||--o{ states : "car_id"
    cars ||--o{ updates : "car_id"
    cars ||--o{ import_runs : "car_id"
    drives ||--o{ positions : "drive_id"
    drives ||--o{ terrain_elevation_queue : "drive_id"
    drives }o--|| addresses : "start/end_address_id"
    drives }o--|| geofences : "start/end_geofence_id"
    drives }o--|| positions : "start/end_position_id"
    positions ||--o{ charging_processes : "position_id"
    drives ||--o{ charging_processes : "(按时间区间关联)"
    charging_processes ||--o{ charges : "charging_process_id"
    charging_processes ||--|| charging_processes_tou_cost : "charging_process_id"
    charging_processes ||--o| charging_process_cost_overrides : "charging_process_id"
    charging_processes }o--|| addresses : "address_id"
    charging_processes }o--|| geofences : "geofence_id"
    geofences ||--o{ tou_rates : "geofence_id"
    import_runs ||--o{ import_file_checkpoints : "run_id"
    import_runs ||--o{ import_rejections : "run_id"

    cars {
        smallint id PK
        text vin UK
        bigint eid UK
        bigint vid UK
        varchar model
        varchar marketing_name
        bigint settings_id FK
    }
    positions {
        int id PK
        timestamp date
        smallint car_id FK
        int drive_id FK
        numeric latitude
        numeric longitude
        smallint speed
        smallint power
        smallint battery_level
    }
    drives {
        int id PK
        smallint car_id FK
        timestamp start_date
        timestamp end_date
        float8 distance
        smallint duration_min
    }
    charging_processes {
        int id PK
        smallint car_id FK
        timestamp start_date
        timestamp end_date
        numeric charge_energy_added
        numeric cost
    }
    charges {
        int id PK
        int charging_process_id FK
        numeric charge_energy_added
        smallint charger_power
    }
    states {
        int id PK
        smallint car_id FK
        states_status state
    }
```

## 五、枚举类型（ENUM）

| 枚举类型 | 取值 | 使用位置 |
| --- | --- | --- |
| `billing_type` | `per_kwh` / `per_minute` | `geofences.billing_type` |
| `preferred_range` | `ideal` / `rated` | `settings.preferred_range` |
| `states_status` | `online` / `offline` / `asleep` | `states.state` |
| `unit_of_length` | `km` / `mi` | `settings.unit_of_length` |
| `unit_of_pressure` | `bar` / `psi` | `settings.unit_of_pressure` |
| `unit_of_temperature` | `C` / `F` | `settings.unit_of_temperature` |

## 六、表结构详解

### 6.1 车辆

#### `car_settings` —— 车辆级设置

- **用途**：单车级别的采集/休眠行为配置，与 cars 一对一。
- **行数 / 大小**：1 行 / 24 kB
- **主键**：`car_settings_pkey`（id）

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int8 | 否 | 自增 | 自增主键 |
| 2 | `suspend_min` | int4 | 否 | `21` | 车辆空闲多久后进入休眠（分钟） |
| 3 | `suspend_after_idle_min` | int4 | 否 | `15` | 在线但空闲多久后判定休眠（分钟） |
| 4 | `req_not_unlocked` | bool | 否 | `false` | 仅在车辆落锁后才允许休眠 |
| 5 | `free_supercharging` | bool | 否 | `false` | 是否享有免费超级充电 |
| 6 | `use_streaming_api` | bool | 否 | `true` | 是否使用 Streaming API |
| 7 | `enabled` | bool | 否 | `true` | 是否启用该车数据采集 |
| 8 | `lfp_battery` | bool | 否 | `false` | 是否为 LFP（磷酸铁锂）电池 |
| 9 | `usable_kwh_new` | numeric(5,2) | 是 |  | 新车可用电池容量（kWh） |

#### `cars` —— 车辆主表

- **用途**：已绑定的车辆主数据；TeslaMate 每发现一辆车写入一行。
- **行数 / 大小**：1 行 / 96 kB
- **主键**：`cars_pkey`（id）
- **外键**：
  - `cars_settings_id_fkey` → `public.car_settings`　car_settings(id) ON DELETE CASCADE
- **索引**：
  - `UNIQUE cars_eid_index ON cars USING btree (eid)`
  - `UNIQUE cars_settings_id_index ON cars USING btree (settings_id)`
  - `UNIQUE cars_vid_index ON cars USING btree (vid)`
  - `UNIQUE cars_vin_index ON cars USING btree (vin)`

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int2 | 否 | 自增 | 自增主键 |
| 2 | `eid` | int8 | 否 |  | Tesla 内部车辆能量 ID（energy id） |
| 3 | `vid` | int8 | 否 |  | Tesla 车辆 ID（vehicle id） |
| 4 | `model` | varchar(255) | 是 |  | 车型（如 3 / Y / S / X） |
| 5 | `efficiency` | float8 | 是 |  | 能耗系数（Wh/km 计算用） |
| 6 | `inserted_at` | timestamp | 否 |  | 记录创建时间 |
| 7 | `updated_at` | timestamp | 否 |  | 记录更新时间 |
| 8 | `vin` | text | 否 |  | 车辆识别码，唯一 |
| 9 | `name` | text | 是 |  | 车辆显示名称 |
| 10 | `trim_badging` | text | 是 |  | 配置标识（如 50、74 表示电池规格） |
| 11 | `settings_id` | int8 | 否 |  | 关联 car_settings.id（1:1） |
| 12 | `exterior_color` | text | 是 |  | 车漆颜色 |
| 13 | `spoiler_type` | text | 是 |  | 尾翼类型 |
| 14 | `wheel_type` | text | 是 |  | 轮毂类型 |
| 15 | `display_priority` | int2 | 否 | `1` | 多车场景下的展示排序 |
| 16 | `marketing_name` | varchar(255) | 是 |  | 市场名称（如 RWD / Long Range） |

### 6.2 全局配置

#### `settings` —— 全局设置

- **用途**：TeslaMate 全局设置（单行），记录单位、语言、主题、外部 URL 等。
- **行数 / 大小**：1 行 / 32 kB
- **主键**：`settings_pkey`（id）

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int8 | 否 | 自增 | 自增主键 |
| 2 | `inserted_at` | timestamp | 否 |  | 记录创建时间 |
| 3 | `updated_at` | timestamp | 否 |  | 记录更新时间 |
| 4 | `unit_of_length` | unit_of_length | 否 | `'km'::unit_of_length` | 长度单位枚举：km / mi |
| 5 | `unit_of_temperature` | unit_of_temperature | 否 | `'C'::unit_of_temperature` | 温度单位枚举：C / F |
| 6 | `preferred_range` | preferred_range | 否 | `'rated'::preferred_range` | 默认展示的续航类型枚举：ideal / rated |
| 7 | `base_url` | varchar(255) | 是 |  | 对外基础 URL |
| 8 | `grafana_url` | varchar(255) | 是 |  | Grafana 地址 |
| 9 | `language` | text | 否 | `'en'` | 界面语言 |
| 10 | `unit_of_pressure` | unit_of_pressure | 否 | `'bar'::unit_of_pressure` | 胎压单位枚举：bar / psi |
| 11 | `theme_mode` | text | 否 | `'system'` | 主题模式：system / light / dark |

### 6.3 账号凭证

#### `private.tokens` —— 账号令牌

- **用途**：Tesla 账号 OAuth token（加密后以 bytea 存储），供 TeslaMate 拉取车辆数据。
- **行数 / 大小**：1 行 / 32 kB
- **主键**：`tokens_pkey`（id）

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int4 | 否 | 自增 | 自增主键 |
| 2 | `inserted_at` | timestamp | 否 |  | 记录创建时间 |
| 3 | `updated_at` | timestamp | 否 |  | 记录更新时间 |
| 4 | `refresh` | bytea | 是 |  | 加密存储的 refresh token |
| 5 | `access` | bytea | 是 |  | 加密存储的 access token |

### 6.4 行驶数据

#### `drives` —— 行程汇总

- **用途**：行程（Trip）汇总，由 positions 聚合而来，含起终点、里程、能耗与海拔变化。
- **行数 / 大小**：65 行 / 200 kB
- **主键**：`trips_pkey`（id）
- **外键**：
  - `drives_car_id_fkey` → `public.cars`　cars(id) ON DELETE CASCADE
  - `drives_end_address_id_fkey` → `public.addresses`　addresses(id) ON DELETE SET NULL
  - `drives_end_geofence_id_fkey` → `public.geofences`　geofences(id) ON DELETE SET NULL
  - `drives_end_position_id_fkey` → `public.positions`　positions(id) ON DELETE SET NULL
  - `drives_start_address_id_fkey` → `public.addresses`　addresses(id) ON DELETE SET NULL
  - `drives_start_geofence_id_fkey` → `public.geofences`　geofences(id) ON DELETE SET NULL
  - `drives_start_position_id_fkey` → `public.positions`　positions(id) ON DELETE SET NULL
- **索引**：
  - `INDEX drives_end_geofence_id_index ON drives USING btree (end_geofence_id)`
  - `INDEX drives_end_position_id_index ON drives USING btree (end_position_id)`
  - `INDEX drives_start_geofence_id_index ON drives USING btree (start_geofence_id)`
  - `INDEX drives_start_position_id_index ON drives USING btree (start_position_id)`
  - `INDEX trips_car_id_index ON drives USING btree (car_id)`
  - `INDEX trips_end_address_id_index ON drives USING btree (end_address_id)`
  - `INDEX trips_start_address_id_index ON drives USING btree (start_address_id)`

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int4 | 否 | 自增 | 行程主键（序列名仍为 trips_id_seq） |
| 2 | `start_date` | timestamp | 否 |  | 开始时间 |
| 3 | `end_date` | timestamp | 是 |  | 结束时间（NULL 表示仍在进行中） |
| 4 | `outside_temp_avg` | numeric(4,1) | 是 |  | 行程/充电期间平均车外温度 |
| 5 | `speed_max` | int2 | 是 |  | 行程最高车速（km/h） |
| 6 | `power_max` | int2 | 是 |  | 行程最大功率（kW） |
| 7 | `power_min` | int2 | 是 |  | 行程最小功率（kW，能量回收时最小） |
| 8 | `start_ideal_range_km` | numeric(6,2) | 是 |  | 开始时的理想续航（km） |
| 9 | `end_ideal_range_km` | numeric(6,2) | 是 |  | 结束时的理想续航（km） |
| 10 | `start_km` | float8 | 是 |  | 行程开始里程表读数（km） |
| 11 | `end_km` | float8 | 是 |  | 行程结束里程表读数（km） |
| 12 | `distance` | float8 | 是 |  | 行驶距离（km） |
| 13 | `duration_min` | int2 | 是 |  | 持续时长（分钟） |
| 14 | `car_id` | int2 | 否 |  | 所属车辆，关联 cars.id |
| 15 | `inside_temp_avg` | numeric(4,1) | 是 |  | 行程期间平均车内温度 |
| 16 | `start_address_id` | int4 | 是 |  | 起点地址，关联 addresses.id |
| 17 | `end_address_id` | int4 | 是 |  | 终点地址，关联 addresses.id |
| 18 | `start_rated_range_km` | numeric(6,2) | 是 |  | 开始时的额定续航（km） |
| 19 | `end_rated_range_km` | numeric(6,2) | 是 |  | 结束时的额定续航（km） |
| 20 | `start_position_id` | int4 | 是 |  | 起点位置采样，关联 positions.id |
| 21 | `end_position_id` | int4 | 是 |  | 终点位置采样，关联 positions.id |
| 22 | `start_geofence_id` | int4 | 是 |  | 起点地理围栏，关联 geofences.id |
| 23 | `end_geofence_id` | int4 | 是 |  | 终点地理围栏，关联 geofences.id |
| 24 | `ascent` | int2 | 是 |  | 累计爬升（m） |
| 25 | `descent` | int2 | 是 |  | 累计下降（m） |

#### `positions` —— 位置采样（遥测）

- **用途**：核心遥测表：按时间采样的位置与车辆实时状态，数据量最大。
- **行数 / 大小**：240,518 行 / 39 MB
- **主键**：`positions_pkey`（id）
- **外键**：
  - `positions_car_id_fkey` → `public.cars`　cars(id) ON DELETE CASCADE
  - `positions_drive_id_fkey` → `public.drives`　drives(id) ON DELETE SET NULL
- **索引**：
  - `INDEX idx_positions_car_id_date_btree ON positions USING btree (car_id, date)`
  - `INDEX "positions_car_id_date__ideal_battery_range_km_IS_NOT_NULL_index" ON positions USING btree (car_id, date, ((ideal_battery_range_km IS NOT NULL))) WHERE (ideal_battery_range_km IS NOT NULL)`
  - `INDEX positions_car_id_index ON positions USING btree (car_id)`
  - `INDEX positions_date_timestamp_minmax_multi_ops_index ON positions USING brin (date timestamp_minmax_multi_ops) WITH (autosummarize='true', pages_per_range='64')`
  - `INDEX positions_drive_id_date_timestamp_minmax_multi_ops_index ON positions USING brin (drive_id, date timestamp_minmax_multi_ops) WITH (autosummarize='true', pages_per_range='64')`

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int4 | 否 | 自增 | 自增主键 |
| 2 | `date` | timestamp | 否 |  | 数据采样时间点 |
| 3 | `latitude` | numeric(8,6) | 否 |  | 纬度（WGS84） |
| 4 | `longitude` | numeric(9,6) | 否 |  | 经度（WGS84） |
| 5 | `speed` | int2 | 是 |  | 车速（km/h） |
| 6 | `power` | int2 | 是 |  | 电池功率（kW，放电为负、充电为正） |
| 7 | `odometer` | float8 | 是 |  | 里程表读数（km） |
| 8 | `ideal_battery_range_km` | numeric(6,2) | 是 |  | 理想续航里程（km） |
| 9 | `battery_level` | int2 | 是 |  | 电池剩余电量（%，含缓冲） |
| 10 | `outside_temp` | numeric(4,1) | 是 |  | 车外温度 |
| 11 | `elevation` | int2 | 是 |  | 海拔高度（m） |
| 12 | `fan_status` | int4 | 是 |  | 空调风扇档位 |
| 13 | `driver_temp_setting` | numeric(4,1) | 是 |  | 驾驶员设定温度 |
| 14 | `passenger_temp_setting` | numeric(4,1) | 是 |  | 副驾设定温度 |
| 15 | `is_climate_on` | bool | 是 |  | 空调（HVAC）是否开启 |
| 16 | `is_rear_defroster_on` | bool | 是 |  | 后窗除霜是否开启 |
| 17 | `is_front_defroster_on` | bool | 是 |  | 前窗除霜是否开启 |
| 18 | `car_id` | int2 | 否 |  | 所属车辆，关联 cars.id |
| 19 | `drive_id` | int4 | 是 |  | 所属行程，关联 drives.id |
| 20 | `inside_temp` | numeric(4,1) | 是 |  | 车内温度 |
| 21 | `battery_heater` | bool | 是 |  | 电池加热功能是否受支持 |
| 22 | `battery_heater_on` | bool | 是 |  | 电池加热是否正在运行 |
| 23 | `battery_heater_no_power` | bool | 是 |  | 电池加热是否因供电不足无法工作 |
| 24 | `est_battery_range_km` | numeric(6,2) | 是 |  | 估算剩余续航（km） |
| 25 | `rated_battery_range_km` | numeric(6,2) | 是 |  | 额定续航里程（km） |
| 26 | `usable_battery_level` | int2 | 是 |  | 可用电池电量（%） |
| 27 | `tpms_pressure_fl` | numeric(4,1) | 是 |  | 胎压：左前轮 |
| 28 | `tpms_pressure_fr` | numeric(4,1) | 是 |  | 胎压：右前轮 |
| 29 | `tpms_pressure_rl` | numeric(4,1) | 是 |  | 胎压：左后轮 |
| 30 | `tpms_pressure_rr` | numeric(4,1) | 是 |  | 胎压：右后轮 |

### 6.5 充电数据

#### `charges` —— 充电采样明细

- **用途**：充电过程中的逐条采样明细，由 positions 提取，记录功率、电压、电流、温度等。
- **行数 / 大小**：2,599 行 / 992 kB
- **主键**：`charges_pkey`（id）
- **外键**：
  - `charges_charging_process_id_fkey` → `public.charging_processes`　charging_processes(id) ON DELETE CASCADE
- **索引**：
  - `INDEX charges_charging_process_id_index ON charges USING btree (charging_process_id)`
  - `INDEX charges_date_index ON charges USING btree (date)`

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int4 | 否 | 自增 | 自增主键 |
| 2 | `date` | timestamp | 否 |  | 数据采样时间点 |
| 3 | `battery_heater_on` | bool | 是 |  | 电池加热是否正在运行 |
| 4 | `battery_level` | int2 | 是 |  | 电池剩余电量（%，含缓冲） |
| 5 | `charge_energy_added` | numeric(8,2) | 否 |  | 本次充电增加的电量（kWh） |
| 6 | `charger_actual_current` | int2 | 是 |  | 实际充电电流（A） |
| 7 | `charger_phases` | int2 | 是 |  | 充电相数 |
| 8 | `charger_pilot_current` | int2 | 是 |  | 充电桩允许的最大电流（A） |
| 9 | `charger_power` | int2 | 否 |  | 充电功率（kW） |
| 10 | `charger_voltage` | int2 | 是 |  | 充电电压（V） |
| 11 | `fast_charger_present` | bool | 是 |  | 是否连接直流快充桩 |
| 12 | `conn_charge_cable` | varchar(255) | 是 |  | 充电枪 / 线缆类型标识 |
| 13 | `fast_charger_brand` | varchar(255) | 是 |  | 快充桩品牌 |
| 14 | `fast_charger_type` | varchar(255) | 是 |  | 快充桩类型（如 Tesla Supercharger） |
| 15 | `ideal_battery_range_km` | numeric(6,2) | 否 |  | 理想续航里程（km） |
| 16 | `not_enough_power_to_heat` | bool | 是 |  | 是否因电量不足无法加热电池 |
| 17 | `outside_temp` | numeric(4,1) | 是 |  | 车外温度 |
| 18 | `charging_process_id` | int4 | 否 |  | 所属充电过程，关联 charging_processes.id |
| 19 | `battery_heater` | bool | 是 |  | 电池加热功能是否受支持 |
| 20 | `battery_heater_no_power` | bool | 是 |  | 电池加热是否因供电不足无法工作 |
| 21 | `rated_battery_range_km` | numeric(6,2) | 是 |  | 额定续航里程（km） |
| 22 | `usable_battery_level` | int2 | 是 |  | 可用电池电量（%） |

#### `charging_processes` —— 充电过程汇总

- **用途**：充电过程汇总（一次插枪到拔枪），含起止电量、充电量、费用与位置。
- **行数 / 大小**：5 行 / 72 kB
- **主键**：`charging_processes_pkey`（id）
- **外键**：
  - `charging_processes_address_id_fkey` → `public.addresses`　addresses(id) ON DELETE SET NULL
  - `charging_processes_car_id_fkey` → `public.cars`　cars(id) ON DELETE CASCADE
  - `charging_processes_geofence_id_fkey` → `public.geofences`　geofences(id) ON DELETE SET NULL
  - `charging_processes_position_id_fkey` → `public.positions`　positions(id)
- **索引**：
  - `INDEX charging_processes_address_id_index ON charging_processes USING btree (address_id)`
  - `INDEX charging_processes_car_id_index ON charging_processes USING btree (car_id)`
  - `INDEX charging_processes_position_id_index ON charging_processes USING btree (position_id)`

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int4 | 否 | 自增 | 自增主键 |
| 2 | `start_date` | timestamp | 否 |  | 开始时间 |
| 3 | `end_date` | timestamp | 是 |  | 结束时间（NULL 表示仍在进行中） |
| 4 | `charge_energy_added` | numeric(8,2) | 是 |  | 本次充电增加的电量（kWh） |
| 5 | `start_ideal_range_km` | numeric(6,2) | 是 |  | 开始时的理想续航（km） |
| 6 | `end_ideal_range_km` | numeric(6,2) | 是 |  | 结束时的理想续航（km） |
| 7 | `start_battery_level` | int2 | 是 |  | 开始时的电池电量（%） |
| 8 | `end_battery_level` | int2 | 是 |  | 结束时的电池电量（%） |
| 9 | `duration_min` | int2 | 是 |  | 持续时长（分钟） |
| 10 | `outside_temp_avg` | numeric(4,1) | 是 |  | 行程/充电期间平均车外温度 |
| 11 | `car_id` | int2 | 否 |  | 所属车辆，关联 cars.id |
| 12 | `position_id` | int4 | 否 |  | 充电起始位置采样，关联 positions.id |
| 13 | `address_id` | int4 | 是 |  | 地址，关联 addresses.id |
| 14 | `start_rated_range_km` | numeric(6,2) | 是 |  | 开始时的额定续航（km） |
| 15 | `end_rated_range_km` | numeric(6,2) | 是 |  | 结束时的额定续航（km） |
| 16 | `geofence_id` | int4 | 是 |  | 关联的地理围栏，NULL 表示未落入任何围栏（全局规则） |
| 17 | `charge_energy_used` | numeric(8,2) | 是 |  | 充电过程中消耗的电量（kWh） |
| 18 | `cost` | numeric(14,2) | 是 |  | 充电费用（TeslaMate 原表字段） |

### 6.6 车辆状态

#### `states` —— 车辆状态区间

- **用途**：车辆状态区间（online / offline / asleep），用于计算在线率与耗电统计。
- **行数 / 大小**：95 行 / 88 kB
- **主键**：`states_pkey`（id）
- **外键**：
  - `states_car_id_fkey` → `public.cars`　cars(id) ON DELETE CASCADE
- **索引**：
  - `UNIQUE "states_car_id__end_date_IS_NULL_index" ON states USING btree (car_id, ((end_date IS NULL))) WHERE (end_date IS NULL)`
  - `INDEX states_car_id_index ON states USING btree (car_id)`

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int4 | 否 | 自增 | 自增主键 |
| 2 | `state` | states_status | 否 |  | 车辆状态枚举 states_status |
| 3 | `start_date` | timestamp | 否 |  | 开始时间 |
| 4 | `end_date` | timestamp | 是 |  | 结束时间（NULL 表示仍在进行中） |
| 5 | `car_id` | int2 | 否 |  | 所属车辆，关联 cars.id |

#### `updates` —— 车机版本更新

- **用途**：车机软件版本更新记录（含安装起止时间）。
- **行数 / 大小**：2 行 / 40 kB
- **主键**：`updates_pkey`（id）
- **外键**：
  - `updates_car_id_fkey` → `public.cars`　cars(id) ON DELETE CASCADE
- **索引**：
  - `INDEX updates_car_id_index ON updates USING btree (car_id)`

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int4 | 否 | 自增 | 自增主键 |
| 2 | `start_date` | timestamp | 否 |  | 开始时间 |
| 3 | `end_date` | timestamp | 是 |  | 结束时间（NULL 表示仍在进行中） |
| 4 | `version` | varchar(255) | 是 |  | 车机软件版本号 |
| 5 | `car_id` | int2 | 否 |  | 所属车辆，关联 cars.id |

### 6.7 地理信息

#### `addresses` —— 地址缓存

- **用途**：反向地理编码（OSM / Nominatim）缓存，避免重复请求地址服务。
- **行数 / 大小**：32 行 / 128 kB
- **主键**：`addresses_pkey`（id）
- **索引**：
  - `UNIQUE addresses_osm_id_osm_type_index ON addresses USING btree (osm_id, osm_type)`

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int4 | 否 | 自增 | 自增主键 |
| 2 | `display_name` | varchar(512) | 是 |  | 地址完整显示名（OSM display_name） |
| 3 | `latitude` | numeric(8,6) | 是 |  | 纬度（WGS84） |
| 4 | `longitude` | numeric(9,6) | 是 |  | 经度（WGS84） |
| 5 | `name` | varchar(255) | 是 |  | POI 名称 |
| 6 | `house_number` | varchar(255) | 是 |  | 门牌号 |
| 7 | `road` | varchar(255) | 是 |  | 道路名 |
| 8 | `neighbourhood` | varchar(255) | 是 |  | 街区 / 社区 |
| 9 | `city` | varchar(255) | 是 |  | 城市 |
| 10 | `county` | varchar(255) | 是 |  | 区县 |
| 11 | `postcode` | varchar(255) | 是 |  | 邮政编码 |
| 12 | `state` | varchar(255) | 是 |  | 省 / 州 |
| 13 | `state_district` | varchar(255) | 是 |  | 省级行政区补充（地区） |
| 14 | `country` | varchar(255) | 是 |  | 国家 |
| 15 | `raw` | jsonb | 是 |  | 地址服务返回的原始 JSON |
| 16 | `inserted_at` | timestamp | 否 |  | 记录创建时间 |
| 17 | `updated_at` | timestamp | 否 |  | 记录更新时间 |
| 18 | `osm_id` | int8 | 是 |  | OpenStreetMap 要素 ID |
| 19 | `osm_type` | text | 是 |  | OpenStreetMap 要素类型（node / way / relation） |

#### `geofences` —— 地理围栏

- **用途**：用户自定义圆形地理围栏，可绑定电价与计费方式。
- **行数 / 大小**：0 行 / 8192 bytes
- **主键**：`geofences_pkey`（id）

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int4 | 否 | 自增 | 自增主键 |
| 2 | `name` | varchar(255) | 否 |  | 围栏名称 |
| 3 | `latitude` | numeric(8,6) | 否 |  | 纬度（WGS84） |
| 4 | `longitude` | numeric(9,6) | 否 |  | 经度（WGS84） |
| 5 | `radius` | int2 | 否 | `25` | 围栏半径（m） |
| 6 | `inserted_at` | timestamp | 否 |  | 记录创建时间 |
| 7 | `updated_at` | timestamp | 否 |  | 记录更新时间 |
| 8 | `cost_per_unit` | numeric(9,4) | 是 |  | 电价（元/kWh 或 元/分钟，取决于 billing_type） |
| 9 | `session_fee` | numeric(14,2) | 是 |  | 每次充电附加服务费（元） |
| 10 | `billing_type` | billing_type | 否 | `'per_kwh'::billing_type` | 计费方式枚举：per_kwh（按电量）/ per_minute（按时长） |

### 6.8 数据导入

#### `import_file_checkpoints` —— 导入文件断点

- **用途**：导入批次内的文件级断点，支持中断后续传。
- **行数 / 大小**：0 行 / 24 kB
- **主键**：`import_file_checkpoints_pkey`（id）
- **外键**：
  - `import_file_checkpoints_run_id_fkey` → `public.import_runs`　import_runs(id) ON DELETE CASCADE
- **索引**：
  - `UNIQUE import_file_checkpoints_identity ON import_file_checkpoints USING btree (run_id, file_name, file_fingerprint)`

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int8 | 否 | 自增 | 自增主键 |
| 2 | `run_id` | int8 | 否 |  | 所属导入批次，关联 import_runs.id |
| 3 | `file_name` | varchar(255) | 否 |  | 导入文件名 |
| 4 | `file_fingerprint` | varchar(255) | 否 |  | 文件指纹（用于断点续传去重） |
| 5 | `completed_at` | timestamp | 否 |  | 文件处理完成时间 |
| 6 | `inserted_at` | timestamp | 否 |  | 记录创建时间 |
| 7 | `updated_at` | timestamp | 否 |  | 记录更新时间 |

#### `import_rejections` —— 导入拒绝记录

- **用途**：导入过程中被拒绝的行及原因，便于排查脏数据。
- **行数 / 大小**：0 行 / 24 kB
- **主键**：`import_rejections_pkey`（id）
- **外键**：
  - `import_rejections_run_id_fkey` → `public.import_runs`　import_runs(id) ON DELETE CASCADE
- **索引**：
  - `UNIQUE import_rejections_row_identity ON import_rejections USING btree (run_id, file_name, file_fingerprint, "row")`

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int8 | 否 | 自增 | 自增主键 |
| 2 | `run_id` | int8 | 否 |  | 所属导入批次，关联 import_runs.id |
| 3 | `file_name` | varchar(255) | 否 |  | 导入文件名 |
| 4 | `file_fingerprint` | varchar(255) | 否 |  | 文件指纹（用于断点续传去重） |
| 5 | `row` | int4 | 否 |  | 原始文件中的行号 |
| 6 | `reason` | varchar(255) | 否 |  | 拒绝原因 |
| 7 | `fields` | varchar[] | 否 | 空数组 | 被拒绝行的原始字段内容 |
| 8 | `inserted_at` | timestamp | 否 |  | 记录创建时间 |
| 9 | `updated_at` | timestamp | 否 |  | 记录更新时间 |

#### `import_runs` —— 导入批次

- **用途**：Tesla 官方数据导出包（CSV）的导入批次记录。
- **行数 / 大小**：0 行 / 24 kB
- **主键**：`import_runs_pkey`（id）
- **外键**：
  - `import_runs_car_id_fkey` → `public.cars`　cars(id) ON DELETE SET NULL
- **索引**：
  - `UNIQUE import_runs_one_running_per_source ON import_runs USING btree (source_key) WHERE ((status)::text = 'running'::text)`

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int8 | 否 | 自增 | 自增主键 |
| 2 | `source_key` | varchar(255) | 否 |  | 导入数据源标识 |
| 3 | `status` | varchar(255) | 否 |  | 导入状态（如 running / finished） |
| 4 | `timezone` | varchar(255) | 否 |  | 时区 |
| 5 | `date_limit` | timestamp | 是 |  | 导入截止时间 |
| 6 | `date_limit_captured` | bool | 否 | `false` | 是否已记录截止时间 |
| 7 | `car_id` | int2 | 是 |  | 所属车辆，关联 cars.id |
| 8 | `inserted_at` | timestamp | 否 |  | 记录创建时间 |
| 9 | `updated_at` | timestamp | 否 |  | 记录更新时间 |

### 6.9 中文版扩展

#### `charging_process_cost_overrides` —— 费用覆盖

- **用途**：充电费用覆盖表（手工单价 / 历史金额迁移），带来源标记。
- **行数 / 大小**：0 行 / 16 kB
- **表注释**：费用覆盖（手工单价 / 早期版本搬迁过来的原始金额），带来源标记；不写 TeslaMate 原表
- **主键**：`charging_process_cost_overrides_pkey`（charging_process_id）
- **外键**：
  - `charging_process_cost_overrides_charging_process_id_fkey` → `public.charging_processes`　charging_processes(id) ON DELETE CASCADE

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `charging_process_id` | int4 | 否 |  | 所属充电过程，关联 charging_processes.id |
| 2 | `cost` | numeric(10,4) | 否 |  | 覆盖后的费用金额 |
| 3 | `source` | text | 否 |  | 费用来源标记（manual / legacy 等） |
| 4 | `rate` | numeric(10,4) | 是 |  | 电价（元/kWh） |
| 5 | `updated_at` | timestamptz | 否 | `now()` | 记录更新时间 |
| 6 | `original_cost` | numeric(10,4) | 是 |  | 迁移前的原始费用金额 |

#### `charging_processes_tou_cost` —— TOU 费用结果

- **用途**：旁路存储 TOU 计算得到的充电费用，不修改 TeslaMate 原表。
- **行数 / 大小**：0 行 / 16 kB
- **表注释**：旁路存储 TOU 计算后的 cost，不动 TeslaMate 原表
- **主键**：`charging_processes_tou_cost_pkey`（charging_process_id）
- **外键**：
  - `charging_processes_tou_cost_charging_process_id_fkey` → `public.charging_processes`　charging_processes(id) ON DELETE CASCADE

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `charging_process_id` | int4 | 否 |  | 所属充电过程，关联 charging_processes.id |
| 2 | `cost_tou` | numeric(10,4) | 是 |  | 按分时电价计算出的充电费用 |
| 3 | `energy_by_period` | jsonb | 是 |  | 各时段电量明细（JSON） |
| 4 | `computed_at` | timestamptz | 是 | `now()` | TOU 费用计算时间 |
| 5 | `rates_signature` | text | 是 |  | 电价格签名（电价变更后用于失效重算） |

#### `terrain_elevation_queue` —— 高程补全队列

- **用途**：地形高程补全任务队列（按行程），用于补齐 ascent / descent。
- **行数 / 大小**：0 行 / 8192 bytes
- **主键**：`terrain_elevation_queue_pkey`（drive_id）
- **外键**：
  - `terrain_elevation_queue_drive_id_fkey` → `public.drives`　drives(id) ON DELETE CASCADE

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `drive_id` | int4 | 否 |  | 所属行程，关联 drives.id |
| 2 | `attempted_at` | timestamp | 是 |  | 最近一次尝试获取高程数据的时间 |

#### `teslamate_cn_extension_meta` —— 扩展版本信息

- **用途**：中文版扩展的版本元信息（SQL 修订号 + 项目版本）。
- **行数 / 大小**：1 行 / 32 kB
- **主键**：`teslamate_cn_extension_meta_pkey`（id）

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int4 | 否 | `1` | 固定为 1 的单行约束主键 |
| 2 | `sql_revision` | int4 | 否 |  | 扩展 SQL 脚本版本号 |
| 3 | `updated_at` | timestamptz | 否 | `now()` | 记录更新时间 |
| 4 | `project_version` | text | 是 |  | 配套程序版本号 |

#### `tou_rates` —— 分时电价规则

- **用途**：分时电价（TOU）规则表：按围栏 + 小时区间 + 星期 + 有效期定义电价。
- **行数 / 大小**：0 行 / 32 kB
- **表注释**：TeslaMate 中文版独家：分时电价配置表
- **主键**：`tou_rates_pkey`（id）
- **外键**：
  - `tou_rates_geofence_id_fkey` → `public.geofences`　geofences(id) ON DELETE CASCADE
- **索引**：
  - `INDEX tou_rates_geofence_idx ON tou_rates USING btree (geofence_id)`
  - `UNIQUE tou_rates_unique_idx ON tou_rates USING btree (COALESCE(geofence_id, '-1'::integer), hour_start, hour_end, COALESCE(valid_from, '0001-01-01'::date), COALESCE(valid_to, '9999-12-31'::date), apply_to_dc)`

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | int4 | 否 | 自增 | 自增主键 |
| 2 | `geofence_id` | int4 | 是 |  | 关联的地理围栏，NULL 表示未落入任何围栏（全局规则） |
| 3 | `hour_start` | int4 | 否 |  | 时段起始小时（0-23，含） |
| 4 | `hour_end` | int4 | 否 |  | 时段结束小时（0-23，不含） |
| 5 | `rate` | numeric(10,4) | 否 |  | 该时段电价（元/kWh） |
| 6 | `weekday_mask` | int2 | 是 | `127` | 生效星期位掩码（默认 127 = 每天） |
| 7 | `valid_from` | date | 是 |  | 规则生效起始日期 |
| 8 | `valid_to` | date | 是 |  | 规则生效结束日期 |
| 9 | `apply_to_dc` | bool | 是 | `false` | 是否适用于直流快充 |
| 10 | `label` | text | 是 |  | 时段标签（如 峰 / 平 / 谷） |
| 11 | `timezone` | text | 是 | `'Asia/Shanghai'` | 时区 |
| 12 | `created_at` | timestamptz | 是 | `now()` | 创建时间 |

#### `tou_settings` —— 分时电价设置

- **用途**：分时电价系统全局设置（单行），含默认电价。
- **行数 / 大小**：1 行 / 32 kB
- **表注释**：分时电价系统的全局设置（单行）。default_rate = 默认电价元/度：NULL 未设置、0 明确免费
- **主键**：`tou_settings_pkey`（id）

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `id` | bool | 否 | `true` | 固定为 true 的单行约束主键 |
| 2 | `default_rate` | numeric(10,4) | 是 |  | 默认电价（元/kWh）：NULL 未设置，0 表示明确免费 |
| 3 | `updated_at` | timestamptz | 否 | `now()` | 记录更新时间 |
| 4 | `legacy_default_migrated_at` | timestamptz | 是 |  | 旧版默认电价迁移时间 |
| 5 | `legacy_default_note` | text | 是 |  | 旧版默认电价迁移备注 |
| 6 | `view_rebuild_note` | text | 是 |  | 视图重建说明 |

### 6.10 系统

#### `schema_migrations` —— 迁移历史

- **用途**：Ecto 迁移版本历史，记录已执行的数据库迁移。
- **行数 / 大小**：109 行 / 24 kB
- **主键**：`schema_migrations_pkey`（version）

| # | 字段 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | `version` | int8 | 否 |  | 迁移版本号（时间戳格式） |
| 2 | `inserted_at` | timestamp | 是 |  | 记录创建时间 |

## 七、中文版扩展对象

TeslaMate 中文版在原版基础上追加了分时电价（TOU）、费用覆盖、地形高程补全等能力，全部以**旁路表 + 函数**方式实现，不改动原表结构与数据。

| 类别 | 对象 |
| --- | --- |
| 数据表 | `tou_rates`、`tou_settings`、`charging_processes_tou_cost`、`charging_process_cost_overrides`、`terrain_elevation_queue`、`teslamate_cn_extension_meta` |
| 触发器 | `public.charging_processes` 上的 `tou_recalc`（充电过程写入/更新后重算 TOU 费用） |
| 核心函数 | `compute_tou_cost()`、`backfill_all_tou()`、`effective_cost()`、`lookup_tou_rate()`、`apply_tou_pattern()`、`apply_city_template()`、`audit_tou_config()`、`uninstall_tou()` |
| 辅助函数 | `_tou_*` 系列解析/采样函数、`wgs84_to_gcj02_lat/lng`（WGS84→GCJ02 坐标偏移修正）、`is_outside_china()`、`lat_for_map/lng_for_map` |
| 单位换算 | `convert_km()`、`convert_m()`、`convert_celsius()`、`convert_tire_pressure()` |
| 几何扩展 | `cube`、`earthdistance` 提供 `ll_to_earth()`、`earth_box()`、`earth_distance()`，用于围栏/地址半径匹配 |

## 八、关系与业务逻辑要点

1. **数据流**：Tesla 账号凭证存于 `private.tokens` → 采集器抓取车辆原始数据写入 `positions` 与 `states` → 分别聚合出 `drives`、`charging_processes`，再从 `positions` 提取 `charges` 明细。
2. **一对一**：`cars` ↔ `car_settings`（`cars.settings_id`）；`settings`、`tou_settings`、`teslamate_cn_extension_meta` 均为单行配置表。
3. **删除级联**：`cars` 删除会级联删除该车的 `positions`、`drives`、`charging_processes`、`states`、`updates`；`charging_processes` 删除会级联删除 `charges`、TOU 费用与费用覆盖记录。
4. **弱关联**：`charging_processes` 与 `drives` 之间没有外键，业务上通过时间区间（`start_date`/`end_date`）判定充电发生在哪段行程之间。
5. **地理能力**：`addresses` 是反向地理编码缓存（`osm_id + osm_type` 唯一），`geofences` 为用户围栏，配合 `earthdistance` 做半径匹配；`geofences` 亦承载电价（`cost_per_unit`、`session_fee`、`billing_type`）。
6. **性能设计**：`positions` 体量最大（约 24 万行 / 39 MB），主键 btree 之外还建了 `(car_id, date)` 复合索引与两条 BRIN 索引（`date`、`drive_id+date`），用于大范围时间序列扫描；`states` 上有 `(car_id, end_date IS NULL)` 的部分唯一索引，保证每车同时只存在一个进行中的状态。
7. **导入体系**：`import_runs` → `import_file_checkpoints` / `import_rejections` 支撑 Tesla 官方 CSV 导出包的断点续传式导入，`import_runs_one_running_per_source` 唯一索引保证同一数据源同时只有一个 running 批次。
8. **数据缺口（供排查参考）**：当前库 `charges` 有 2,599 行但 `charging_processes` 仅 5 行、`geofences` 与 `tou_rates` 为空，说明围栏/电价规则尚未配置，且充电明细与充电过程汇总的导入进度不一致。

## 九、常用查询示例

```sql
-- 1. 各表行数
SELECT relname, n_live_tup FROM pg_stat_user_tables ORDER BY n_live_tup DESC;

-- 2. 最近 10 段行程
SELECT id, start_date, end_date, distance, duration_min, start_km, end_km
FROM drives ORDER BY start_date DESC LIMIT 10;

-- 3. 充电过程与费用（含 TOU 计算结果，COALESCE 回落到原表 cost）
SELECT cp.id, cp.start_date, cp.end_date, cp.charge_energy_added,
       cp.cost AS base_cost, tc.cost_tou, co.cost AS override_cost
FROM charging_processes cp
LEFT JOIN charging_processes_tou_cost tc ON tc.charging_process_id = cp.id
LEFT JOIN charging_process_cost_overrides co ON co.charging_process_id = cp.id
ORDER BY cp.start_date DESC;

-- 4. 每日行驶里程与耗电
SELECT date_trunc('day', start_date)::date AS day, count(*) AS trips,
       round(sum(distance)::numeric, 1) AS km, sum(duration_min) AS minutes
FROM drives GROUP BY 1 ORDER BY 1 DESC;

-- 5. 车辆在线率（按状态区间统计）
SELECT state, count(*) AS segments, sum(extract(epoch FROM (coalesce(end_date, now()) - start_date))/3600)::numeric(10,1) AS hours
FROM states GROUP BY state;

-- 6. 某车某天位置轨迹
SELECT date, latitude, longitude, speed, battery_level, power
FROM positions WHERE car_id = 1 AND date >= current_date - 1 ORDER BY date;
```

## 十、附录

### 10.1 连接方式

```text
host: db.example.com
port: 5432
database: teslamate
user: teslamate
password: （略，详见凭据管理）
JDBC: jdbc:postgresql://db.example.com:5432/teslamate
```

### 10.2 导出与备份命令

```bash
# 仅结构
pg_dump -h db.example.com -U teslamate -d teslamate --schema-only -f teslamate_schema.sql

# 结构与数据（自定义格式，便于 pg_restore）
pg_dump -h db.example.com -U teslamate -d teslamate -Fc -f teslamate_full.dump

# 单表 CSV
\copy public.drives TO 'drives.csv' CSV HEADER
```

### 10.3 未包含对象说明

- 库中**没有**视图、物化视图、分区表与外部表，22 个关系全部是普通表。
- 除中文版扩展的 6 张表外，其余表无表注释、列注释（TeslaMate 上游本身不写入 COMMENT）。
- 本文件中的“说明”列为依据字段名与 TeslaMate 业务语义整理，非数据库内注释。

---

_文档由数据库实时采集生成：PostgreSQL 18.7 / TeslaMate v1.14.0_