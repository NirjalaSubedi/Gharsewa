import { Router } from 'express';
import {
  login,
  getProfilePhoto,
  me,
  register,
  verifyEmail,
  verifyOtp
} from '../controllers/authController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { providerCitizenshipUpload } from '../middleware/providerCitizenshipUpload.js';

const router = Router();

router.get('/profile-photo/:filename', getProfilePhoto);
router.post('/register', providerCitizenshipUpload, register);
router.post('/verify-email', verifyEmail);
router.post('/verify-otp', verifyOtp);
router.post('/login', login);
router.get('/me', authMiddleware, me);

export default router;