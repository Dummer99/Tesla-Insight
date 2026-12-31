import type {
  AlertAcknowledgeResponse,
  AlertEvaluateResponse,
  AlertRuleItem,
  AlertRulesResponse,
  AlertRuleUpdateRequest,
  AlertsResponse,
} from '@tesla-insight/shared';
import { request } from '../../../api/http';

export function getAlerts(carId: number, limit = 20): Promise<AlertsResponse> {
  return request<AlertsResponse>({ method: 'GET', url: '/alerts', params: { carId, limit } });
}

export function evaluateAlerts(carId: number): Promise<AlertEvaluateResponse> {
  return request<AlertEvaluateResponse>({
    method: 'POST',
    url: '/alerts/evaluate',
    params: { carId },
  });
}

export function acknowledgeAlert(carId: number, id: number): Promise<AlertAcknowledgeResponse> {
  return request<AlertAcknowledgeResponse>({
    method: 'POST',
    url: `/alerts/${id}/acknowledge`,
    params: { carId },
  });
}

export function getAlertRules(carId: number): Promise<AlertRulesResponse> {
  return request<AlertRulesResponse>({ method: 'GET', url: '/alerts/rules', params: { carId } });
}

export function updateAlertRule(
  code: string,
  body: AlertRuleUpdateRequest,
): Promise<AlertRuleItem> {
  return request<AlertRuleItem>({ method: 'PUT', url: `/alerts/rules/${code}`, data: body });
}
