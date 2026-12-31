import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { carController } from './car.controller.js';
import { carIdParamsSchema } from './car.schema.js';

export const carRoutes: Router = Router();

carRoutes.get('/', carController.list);
carRoutes.get('/:id/status', validate({ params: carIdParamsSchema }), carController.status);
