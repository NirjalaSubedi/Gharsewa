import { Router, type RequestHandler, type Response } from 'express';
import type { AuthenticatedRequest } from '../controllers/authController.js';
import {
  clearAllNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from '../controllers/notificationController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = Router();

function asyncHandler(
  handler: (req: AuthenticatedRequest, res: Response) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    void handler(req as AuthenticatedRequest, res).catch(next);
  };
}

router.use(authMiddleware);
router.get('/', asyncHandler(listNotifications));
router.post('/read-all', asyncHandler(markAllNotificationsRead));
router.delete('/clear-all', asyncHandler(clearAllNotifications));
router.patch('/:id/read', asyncHandler(markNotificationRead));

export default router;
