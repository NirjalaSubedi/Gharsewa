import type { Request, Response } from 'express';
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

export async function listActiveCategories(_req: Request, res: Response): Promise<void> {
  const result = await pool.query(
    `
    SELECT id, name
    FROM public.categories
    WHERE is_active = TRUE
    ORDER BY name ASC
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
  const client = await pool.connect();
  type DeletedCategory = {
    id: number;
    name: string;
    description: string | null;
    is_active: boolean;
    created_at: Date;
  };
  let deletedCategory: DeletedCategory | undefined;

  try {
    await client.query('BEGIN');
    await client.query('UPDATE public.users SET category_id = NULL WHERE category_id = $1', [id]);
    const result = await client.query<DeletedCategory>(
      `
      DELETE FROM public.categories
      WHERE id = $1
      RETURNING id, name, description, is_active, created_at
      `,
      [id]
    );
    if (!result.rowCount) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Category not found' });
      return;
    }
    deletedCategory = result.rows[0];
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  if (!deletedCategory) {
    throw new Error('Category deletion did not return a deleted category.');
  }

  res.json({ category: deletedCategory });
}
