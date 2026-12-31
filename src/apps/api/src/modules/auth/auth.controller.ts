import type { Request, Response } from 'express';
import { successResponse } from '../../common/http/index.js';
import type { LoginBodyInput } from './auth.schema.js';
import * as authService from './auth.service.js';

export const authController = {
  async status(req: Request, res: Response): Promise<void> {
    res.json(successResponse(authService.getAuthStatus(req), req.requestId));
  },

  async login(req: Request, res: Response): Promise<void> {
    const body = req.validated.body as LoginBodyInput;
    const result = authService.login(body.username, body.password, req.ip ?? 'unknown');
    // httpOnly Cookie 供同源 Web 使用；token 同时返回给原生/非浏览器客户端以 Bearer 发送
    res.cookie(authService.AUTH_SESSION_COOKIE_NAME, result.token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: req.secure,
      path: '/',
      maxAge: result.ttlSeconds * 1000,
    });
    res.json(successResponse(result, req.requestId));
  },

  async logout(req: Request, res: Response): Promise<void> {
    authService.revokeSessionFromHeaders({
      authorization: req.headers.authorization,
      cookie: req.headers.cookie,
    });
    res.clearCookie(authService.AUTH_SESSION_COOKIE_NAME, { path: '/' });
    res.json(successResponse({ loggedOut: true }, req.requestId));
  },
};
