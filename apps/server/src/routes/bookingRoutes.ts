import { Router, type RequestHandler, type Response } from 'express';
import type { AuthenticatedRequest } from '../controllers/authController.js';
import {
  createBooking,
  createBookingReview,
  hideBookingConversation,
  getTakerBookings,
  getBookingMessages,
  sendBookingMessage
} from '../controllers/bookingController.js';
import { authMiddleware, requireRole } from '../middleware/authMiddleware.js';

const router = Router();

function asyncHandler(
  handler: (req: AuthenticatedRequest, res: Response) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    void handler(req as AuthenticatedRequest, res).catch(next);
  };
}

router.post('/', authMiddleware, requireRole('taker'), asyncHandler(createBooking));
router.get('/', authMiddleware, requireRole('taker'), asyncHandler(getTakerBookings));
router.delete('/:id/conversation', authMiddleware, asyncHandler(hideBookingConversation));
router.get(
  '/:id/messages',
  authMiddleware,
  requireRole('taker'),
  asyncHandler(getBookingMessages)
);
router.post(
  '/:id/messages',
  authMiddleware,
  requireRole('taker'),
  asyncHandler(sendBookingMessage)
);
router.post(
  '/:id/review',
  authMiddleware,
  requireRole('taker'),
  asyncHandler(createBookingReview)
);

export default router;
