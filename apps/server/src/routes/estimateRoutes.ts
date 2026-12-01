import { Router } from 'express';
import { createServiceEstimate } from '../controllers/estimateController.js';

const router = Router();

router.post('/', (req, res, next) => {
  void createServiceEstimate(req, res).catch(next);
});

export default router;
