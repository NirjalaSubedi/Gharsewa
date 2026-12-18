import { Router } from 'express';
import {
  login,
  changeTakerPassword,
  getProfilePhoto,
  me,
  register,
  requestPasswordReset,
  resendVerificationOtp,
  resetPassword,
  type AuthenticatedRequest,
  updateTakerProfile,
  verifyEmail,
  verifyOtp
} from '../controllers/authController.js';
import { listActiveCategories } from '../controllers/categoryController.js';
import { authMiddleware, requireRole } from '../middleware/authMiddleware.js';
import {
  profilePhotoUpload,
  providerCitizenshipUpload
} from '../middleware/providerCitizenshipUpload.js';
import {
  loginRateLimiter,
  otpRateLimiter,
  registerRateLimiter
} from '../middleware/rateLimiter.js';

const router = Router();

router.get('/profile-photo/:filename', getProfilePhoto);
router.get('/categories', (req, res, next) => {
  void listActiveCategories(req, res).catch(next);
});
router.post('/register', registerRateLimiter, providerCitizenshipUpload, (req, res, next) => {
  void register(req, res).catch(next);
});
router.post('/verify-email', otpRateLimiter, verifyEmail);
router.post('/verify-otp', otpRateLimiter, verifyOtp);
router.post('/login', loginRateLimiter, login);
router.post('/resend-otp', otpRateLimiter, (req, res, next) => {
  void resendVerificationOtp(req, res).catch(next);
});
router.post('/request-password-reset', otpRateLimiter, requestPasswordReset);
router.post('/reset-password', otpRateLimiter, resetPassword);
router.get('/me', authMiddleware, me);
router.patch(
  '/profile',
  authMiddleware,
  requireRole('taker'),
  profilePhotoUpload,
  (req, res, next) => {
    void updateTakerProfile(req as AuthenticatedRequest, res).catch(next);
  }
);
router.patch(
  '/password',
  authMiddleware,
  requireRole('taker'),
  (req, res, next) => {
    void changeTakerPassword(req as AuthenticatedRequest, res).catch(next);
  }
);

export default router;