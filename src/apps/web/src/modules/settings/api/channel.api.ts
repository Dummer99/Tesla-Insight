import type {
  ChannelStatusResponse,
  ChannelTestRequest,
  ChannelTestResponse,
} from '@tesla-insight/shared';
import { request } from '../../../api/http';

export function getChannelStatus(): Promise<ChannelStatusResponse> {
  return request<ChannelStatusResponse>({ method: 'GET', url: '/channels/status' });
}

export function testChannel(body: ChannelTestRequest): Promise<ChannelTestResponse> {
  return request<ChannelTestResponse>({ method: 'POST', url: '/channels/test', data: body });
}
