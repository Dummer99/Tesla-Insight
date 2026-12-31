import type {
  CommandCatalogItem,
  CommandLogResult,
  RemoteCommandName,
} from '@tesla-insight/shared';

/** 远程命令白名单（规范 §5.10）：命令枚举固定，未列出的命令一律拒绝 */
export const COMMAND_CATALOG: ReadonlyArray<CommandCatalogItem> = [
  { name: 'lock', dangerous: false, requiresStateCheck: false, description: '上锁' },
  {
    name: 'unlock',
    dangerous: true,
    requiresStateCheck: true,
    description: '解锁（危险命令，独立权限码 command:unlock）',
  },
  { name: 'climate_on', dangerous: false, requiresStateCheck: false, description: '开启空调' },
  { name: 'climate_off', dangerous: false, requiresStateCheck: false, description: '关闭空调' },
  {
    name: 'set_charge_limit',
    dangerous: false,
    requiresStateCheck: false,
    description: '设置充电上限（params.limit: 50–100）',
  },
  {
    name: 'start_charging',
    dangerous: false,
    requiresStateCheck: false,
    description: '开始充电',
  },
  {
    name: 'stop_charging',
    dangerous: false,
    requiresStateCheck: false,
    description: '停止充电',
  },
  {
    name: 'flash',
    dangerous: true,
    requiresStateCheck: true,
    description: '闪灯找车（危险命令，独立权限码 command:flash）',
  },
  {
    name: 'honk',
    dangerous: true,
    requiresStateCheck: true,
    description: '鸣笛（危险命令，独立权限码 command:honk）',
  },
];

export const COMMAND_NAMES: readonly RemoteCommandName[] = COMMAND_CATALOG.map((item) => item.name);

const COMMAND_BY_NAME: ReadonlyMap<string, CommandCatalogItem> = new Map(
  COMMAND_CATALOG.map((item) => [item.name, item]),
);

export function getCommandSpec(name: string): CommandCatalogItem | null {
  return COMMAND_BY_NAME.get(name) ?? null;
}

/** 权限码：危险命令独立权限码 command:<name>；其余统一 command:execute（规范 §5.10） */
export function permissionCodeForCommand(name: RemoteCommandName): string {
  const spec = getCommandSpec(name);
  return spec?.dangerous ? `command:${name}` : 'command:execute';
}

export interface CommandLogEntry {
  requestId: string;
  carId: number;
  command: string;
  params: Record<string, unknown> | null;
  result: CommandLogResult;
  errorCode: string | null;
  durationMs: number;
  actor: string;
  sourceIp: string | null;
}

export interface CommandExecuteContext {
  requestId: string;
  actor: string;
  sourceIp: string | null;
  permissions: readonly string[];
}
