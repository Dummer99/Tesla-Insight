import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { authController } from './auth.controller.js';
import { loginBodySchema } from './auth.schema.js';

/** 挂载于 /api/v1/auth：公开端点（login/status/logout 在鉴权闸门白名单内） */
export const authRoutes: Router = Router();

authRoutes.get('/status', authController.status);
authRoutes.post('/login', validate({ body: loginBodySchema }), authController.login);
authRoutes.post('/logout', authController.logout);
