import { Router } from 'express';
import {
  login,
  getProfilePhoto,
  me,
  register,
  verifyEmail,
  verifyOtp
} from '../controllers/authController.js';
import { listActiveCategories } from '../controllers/categoryController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { providerCitizenshipUpload } from '../middleware/providerCitizenshipUpload.js';

const router = Router();

router.get('/profile-photo/:filename', getProfilePhoto);
router.get('/categories', (req, res, next) => {
  void listActiveCategories(req, res).catch(next);
});
router.post('/register', providerCitizenshipUpload, (req, res, next) => {
  void register(req, res).catch(next);
});
router.post('/verify-email', verifyEmail);
router.post('/verify-otp', verifyOtp);
router.post('/login', login);
router.get('/me', authMiddleware, me);

export default router;