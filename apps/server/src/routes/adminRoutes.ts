import { Router, type RequestHandler, type Response } from 'express';
import {
  getProviderCitizenshipImage,
  deleteProviderAccount,
  listUsers,
  updateProviderBlockStatus,
  updateProviderVerification
} from '../controllers/authController.js';
import { getAdminBookings } from '../controllers/bookingController.js';
import { createCategory, deleteCategory, listCategories } from '../controllers/categoryController.js';
import { listProviderReports } from '../controllers/providerReportController.js';
import { authMiddleware, requireRole } from '../middleware/authMiddleware.js';
import type { AuthenticatedRequest } from '../controllers/authController.js';

const router = Router();

function asyncHandler(
  handler: (req: AuthenticatedRequest, res: Response) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    void handler(req as AuthenticatedRequest, res).catch(next);
  };
}

router.get('/bookings', authMiddleware, requireRole('admin'), getAdminBookings);
router.get(
  '/provider-reports',
  authMiddleware,
  requireRole('admin'),
  asyncHandler(listProviderReports)
);
router.get('/users', authMiddleware, requireRole('admin'), listUsers);
router.patch(
  '/providers/:id/block',
  authMiddleware,
  requireRole('admin'),
  updateProviderBlockStatus
);
router.delete(
  '/providers/:id',
  authMiddleware,
  requireRole('admin'),
  deleteProviderAccount
);

router.get(
  '/provider-citizenship/:filename',
  authMiddleware,
  requireRole('admin'),
  getProviderCitizenshipImage
);

router.get('/categories', authMiddleware, requireRole('admin'), listCategories);
router.post('/categories', authMiddleware, requireRole('admin'), createCategory);
router.delete('/categories/:id', authMiddleware, requireRole('admin'), deleteCategory);

router.patch(
  '/providers/:id/verification',
  authMiddleware,
  requireRole('admin'),
  updateProviderVerification
);

export default router;
