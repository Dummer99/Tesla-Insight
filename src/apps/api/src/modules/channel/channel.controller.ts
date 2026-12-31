import type { Request, Response } from 'express';
import { successResponse } from '../../common/http/index.js';
import type { ChannelTestBodyInput } from './channel.schema.js';
import * as channelService from './channel.service.js';

export const channelController = {
  async status(req: Request, res: Response): Promise<void> {
    res.json(successResponse(channelService.getChannelStatus(), req.requestId));
  },

  async test(req: Request, res: Response): Promise<void> {
    const body = req.validated.body as ChannelTestBodyInput;
    const result = await channelService.testChannel(body);
    res.json(successResponse(result, req.requestId));
  },
};
