import type { NextFunction, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { QueryResult } from 'pg';
import { pool } from '../config/db.js';
import type { AuthenticatedRequest, AuthUserPayload, UserRole } from '../controllers/authController.js';

export async function authMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    res.status(500).json({ error: 'JWT_SECRET is not configured' });
    return;
  }

  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;

  if (!token) {
    res.status(401).json({ error: 'Authentication token required' });
    return;
  }

  let decoded: string | jwt.JwtPayload;
  try {
    decoded = jwt.verify(token, secret);
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token' });
    return;
  }

  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    typeof decoded.id !== 'number' ||
    typeof decoded.email !== 'string' ||
    !['taker', 'provider', 'admin'].includes(String(decoded.role))
  ) {
    res.status(401).json({ error: 'Invalid authentication token' });
    return;
  }

  let accountResult: QueryResult<{ is_blocked: boolean; is_deleted: boolean }>;
  try {
    accountResult = await pool.query<{ is_blocked: boolean; is_deleted: boolean }>(
      'SELECT is_blocked, is_deleted FROM public.users WHERE id = $1',
      [decoded.id]
    );
  } catch (error) {
    next(error);
    return;
  }
  if (!accountResult.rowCount || accountResult.rows[0].is_deleted) {
    res.status(403).json({ error: 'This account is no longer available' });
    return;
  }
  if (accountResult.rows[0].is_blocked) {
    res.status(403).json({ error: 'This account has been blocked by an administrator' });
    return;
  }

  req.user = {
    id: decoded.id,
    email: decoded.email,
    role: decoded.role as UserRole
  };
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }
    next();
  };
}