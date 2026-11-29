import { Router } from 'express';
import {
  getProviderCitizenshipImage,
  listUsers,
  updateProviderVerification
} from '../controllers/authController.js';
import { createCategory, deleteCategory, listCategories } from '../controllers/categoryController.js';
import { authMiddleware, requireRole } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/users', authMiddleware, listUsers);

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
