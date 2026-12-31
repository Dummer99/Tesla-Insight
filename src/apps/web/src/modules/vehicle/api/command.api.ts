import type {
  CommandCatalogResponse,
  CommandExecuteRequest,
  CommandExecuteResponse,
  CommandLogsResponse,
} from '@tesla-insight/shared';
import { request } from '../../../api/http';

export function getCommandCatalog(carId: number): Promise<CommandCatalogResponse> {
  return request<CommandCatalogResponse>({
    method: 'GET',
    url: '/command/catalog',
    params: { carId },
  });
}

export function executeCommand(
  carId: number,
  body: CommandExecuteRequest,
): Promise<CommandExecuteResponse> {
  return request<CommandExecuteResponse>({
    method: 'POST',
    url: `/command/${carId}`,
    data: body,
  });
}

export function getCommandLogs(carId: number, limit = 8): Promise<CommandLogsResponse> {
  return request<CommandLogsResponse>({
    method: 'GET',
    url: '/command/logs',
    params: { carId, limit },
  });
}
