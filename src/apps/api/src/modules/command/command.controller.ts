import type { Request, Response } from 'express';
import { successResponse } from '../../common/http/index.js';
import type {
  CommandExecuteBodyInput,
  CommandExecuteParamsInput,
  CommandLogsQueryInput,
} from './command.schema.js';
import * as commandService from './command.service.js';

export const commandController = {
  async catalog(_req: Request, res: Response): Promise<void> {
    res.json(successResponse(commandService.getCommandCatalog(), _req.requestId));
  },

  async execute(req: Request, res: Response): Promise<void> {
    const params = req.validated.params as CommandExecuteParamsInput;
    const body = req.validated.body as CommandExecuteBodyInput;
    const result = await commandService.executeCommand(params.carId, body, {
      requestId: req.requestId,
      actor: req.auth?.userId ?? 'local',
      sourceIp: req.ip ?? null,
      permissions: req.auth?.permissions ?? [],
    });
    res.json(successResponse(result, req.requestId));
  },

  async logs(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as CommandLogsQueryInput;
    const result = await commandService.listCommandLogs(query.carId, query.limit);
    res.json(successResponse(result, req.requestId));
  },
};
