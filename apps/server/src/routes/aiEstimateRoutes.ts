import { Router } from 'express';
import { createAiServiceEstimate } from '../controllers/aiEstimateController.js';

const router = Router();

router.post('/estimate', (req, res, next) => {
  void createAiServiceEstimate(req, res).catch(next);
});

export default router;
