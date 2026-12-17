import { Router, type RequestHandler, type Response } from 'express';
import {
  changeProviderPassword,
  deleteOwnProviderAccount,
  me,
  type AuthenticatedRequest
} from '../controllers/authController.js';
import {
  getProviderCitizenshipImage,
  getProviderCount,
  getRecentPublicReviews,
  getPublicProviderDetails,
  reuploadProviderCitizenship,
  searchPublicProviders,
  updateProviderProfile
} from '../controllers/providerController.js';
import {
  getBookingMessages,
  getProviderBookings,
  getProviderReviews,
  sendBookingMessage,
  updateProviderBooking
} from '../controllers/bookingController.js';
import {
  addFavoriteProvider,
  getFavoriteProviders,
  removeFavoriteProvider
} from '../controllers/favoriteController.js';
import { createProviderReport } from '../controllers/providerReportController.js';
import { authMiddleware, requireRole } from '../middleware/authMiddleware.js';
import { providerCitizenshipUpload } from '../middleware/providerCitizenshipUpload.js';
import { requireApprovedProvider } from '../middleware/requireApprovedProvider.js';

const router = Router();

function asyncHandler(
  handler: (req: AuthenticatedRequest, res: Response) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    void handler(req as AuthenticatedRequest, res).catch(next);
  };
}

router.get('/directory', asyncHandler(searchPublicProviders));
router.get('/stats/provider-count', asyncHandler(getProviderCount));
router.get('/reviews/recent', asyncHandler(getRecentPublicReviews));
router.get(
  '/favorites',
  authMiddleware,
  requireRole('taker'),
  asyncHandler(getFavoriteProviders)
);
router.post(
  '/favorites/:providerId',
  authMiddleware,
  requireRole('taker'),
  asyncHandler(addFavoriteProvider)
);
router.delete(
  '/favorites/:providerId',
  authMiddleware,
  requireRole('taker'),
  asyncHandler(removeFavoriteProvider)
);
router.get('/directory/:id', asyncHandler(getPublicProviderDetails));
router.post(
  '/:providerId/reports',
  authMiddleware,
  requireRole('taker'),
  asyncHandler(createProviderReport)
);
router.get('/profile', authMiddleware, requireRole('provider'), asyncHandler(me));
router.patch(
  '/password',
  authMiddleware,
  requireRole('provider'),
  asyncHandler(changeProviderPassword)
);
router.delete(
  '/account',
  authMiddleware,
  requireRole('provider'),
  asyncHandler(deleteOwnProviderAccount)
);
router.patch(
  '/profile',
  authMiddleware,
  requireRole('provider'),
  providerCitizenshipUpload,
  asyncHandler(updateProviderProfile)
);
router.patch(
  '/citizenship',
  authMiddleware,
  requireRole('provider'),
  providerCitizenshipUpload,
  asyncHandler(reuploadProviderCitizenship)
);
router.get(
  '/citizenship/:filename',
  authMiddleware,
  requireRole('provider'),
  asyncHandler(getProviderCitizenshipImage)
);
router.get(
  '/bookings',
  authMiddleware,
  requireRole('provider'),
  requireApprovedProvider,
  asyncHandler(getProviderBookings)
);
router.patch(
  '/bookings/:id',
  authMiddleware,
  requireRole('provider'),
  requireApprovedProvider,
  asyncHandler(updateProviderBooking)
);
router.get(
  '/bookings/:id/messages',
  authMiddleware,
  requireRole('provider'),
  requireApprovedProvider,
  asyncHandler(getBookingMessages)
);
router.post(
  '/bookings/:id/messages',
  authMiddleware,
  requireRole('provider'),
  requireApprovedProvider,
  asyncHandler(sendBookingMessage)
);
router.get(
  '/reviews',
  authMiddleware,
  requireRole('provider'),
  requireApprovedProvider,
  asyncHandler(getProviderReviews)
);

export default router;

