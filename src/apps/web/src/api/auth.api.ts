import type {
  AuthStatusResponse,
  LoginRequest,
  LoginResponse,
  LogoutResponse,
} from '@tesla-insight/shared';
import { request } from './http';

export function getAuthStatus(): Promise<AuthStatusResponse> {
  return request<AuthStatusResponse>({ method: 'GET', url: '/auth/status' });
}

export function login(body: LoginRequest): Promise<LoginResponse> {
  return request<LoginResponse>({ method: 'POST', url: '/auth/login', data: body });
}

export function logout(): Promise<LogoutResponse> {
  return request<LogoutResponse>({ method: 'POST', url: '/auth/logout' });
}
