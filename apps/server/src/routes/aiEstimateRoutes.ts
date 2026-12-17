import { Router } from 'express';
import { createAiServiceEstimate } from '../controllers/aiEstimateController.js';
import { aiEstimateRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.post('/estimate', aiEstimateRateLimiter, (req, res, next) => {
  void createAiServiceEstimate(req, res).catch(next);
});

export default router;
