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
    WHERE is_active = TRUE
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

export async function deleteCategory(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = z.object({ id: z.coerce.number().int().positive() }).parse(req.params);
  const result = await pool.query(
    `
    UPDATE public.categories
    SET is_active = FALSE
    WHERE id = $1
    RETURNING id, name, description, is_active, created_at
    `,
    [id]
  );

  if (!result.rowCount) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }

  res.json({ category: result.rows[0] });
}
