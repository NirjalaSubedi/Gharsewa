import type { Response } from 'express';
import { z } from 'zod';
import { pool } from '../config/db.js';
import type { AuthenticatedRequest } from './authController.js';

const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional()
});

export async function listCategories(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await pool.query(
    `
    SELECT id, name, description, is_active, created_at
    FROM public.categories
    ORDER BY id ASC
    `
  );

  res.json({ categories: result.rows });
}

export async function createCategory(req: AuthenticatedRequest, res: Response): Promise<void> {
  const category = createCategorySchema.parse(req.body);
  const result = await pool.query(
    `
    INSERT INTO public.categories (name, description, is_active, created_by)
    VALUES ($1, $2, TRUE, $3)
    RETURNING id, name, description, is_active, created_at
    `,
    [category.name, category.description || null, req.user!.id]
  );

  res.status(201).json({ category: result.rows[0] });
}
