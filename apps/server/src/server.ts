import './config/loadEnv.js';
import express, { type ErrorRequestHandler } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import { z } from 'zod';
import { pool } from './config/db.js';
import { profilePhotoUploadDirectory } from './services/profilePhotoStorage.js';
import aiEstimateRoutes from './routes/aiEstimateRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import authRoutes from './routes/authRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import estimateRoutes from './routes/estimateRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import providerRoutes from './routes/providerRoutes.js';
import { UploadValidationError } from './middleware/providerCitizenshipUpload.js';
import { deleteExpiredBookingMessages } from './services/bookingChatRetention.js';

const app = express();
const isProduction = process.env.NODE_ENV === 'production';

if (process.env.TRUST_PROXY) {
  // Lets req.ip reflect the real client IP behind a proxy so that
  // per-client rate limiting keys on the right address.
  app.set('trust proxy', process.env.TRUST_PROXY);
}

app.use(express.json({ limit: '1mb' }));
app.use(helmet());
const configuredOrigins = process.env.CORS_ORIGIN?.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
// In development, additionally allow localhost/127.0.0.1 and LAN-IP access
// to the Vite dev server so the app keeps working from any local origin.
const allowedOrigins = [
  ...(configuredOrigins ?? ['http://localhost:5173']),
  ...(isProduction ? [] : ['http://127.0.0.1:5173'])
];
app.use(cors({
  origin: (origin, callback) => {
    // curl and other same-origin/CLI requests send no Origin header.
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    if (!isProduction && /^https?:\/\/(localhost|127\.0\.0\.1|\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})(:\d+)?$/u.test(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error(`Origin "${origin}" is not allowed by CORS.`));
  },
  credentials: true
}));
app.use(
  '/uploads',
  helmet.crossOriginResourcePolicy({ policy: 'cross-origin' }),
  express.static(profilePhotoUploadDirectory, { index: false, dotfiles: 'deny' })
);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'gharsewa-api' });
});

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/provider', providerRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/ai', aiEstimateRoutes);
app.use('/api/estimate', estimateRoutes);

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    res.status(status).json({
      error: error.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded images must be no larger than 5 MB each.'
        : 'Invalid image upload.'
    });
    return;
  }
  if (error instanceof UploadValidationError) {
    res.status(400).json({ error: error.message });
    return;
  }
  if (error instanceof SyntaxError && 'body' in error) {
    res.status(400).json({ error: 'Invalid JSON body' });
    return;
  }
  if (error instanceof z.ZodError) {
    // In production, suppress validation details so we don't echo back
    // submitted input values or internal schema structure to the client.
    res.status(400).json({
      error: 'Invalid request',
      ...(isProduction ? {} : { details: error.flatten() })
    });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'Internal server error' });
};

app.use(errorHandler);

const port = Number(process.env.PORT ?? 5000);

async function start(): Promise<void> {
  await pool.query('SELECT 1');
  const cleanExpiredChats = () => {
    void deleteExpiredBookingMessages().catch((error: unknown) => {
      console.error('Unable to delete expired booking messages:', error);
    });
  };
  cleanExpiredChats();
  const chatCleanupTimer = setInterval(cleanExpiredChats, 5 * 60 * 1000);
  chatCleanupTimer.unref();
  app.listen(port, () => {
    console.log(`GharSewa API listening on http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error('Failed to start server:', error);
  process.exitCode = 1;
});