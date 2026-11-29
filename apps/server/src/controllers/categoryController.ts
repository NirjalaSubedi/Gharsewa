import type { Request, Response } from 'express';
import { z } from 'zod';
import { pool } from '../config/db.js';

const createCategorySchema = z.object({
  name_en: z.string().trim().min(2).max(100),
  name_np: z.string().trim().min(1).max(100),
  category_slug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and hyphens for the slug'),
  base_price: z.number().finite().nonnegative()
});

export async function createCategory(req: Request, res: Response): Promise<void> {
  const category = createCategorySchema.parse(req.body);
  const result = await pool.query(
    `
    INSERT INTO public.services (name_en, name_np, category_slug, base_price)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (category_slug) DO NOTHING
    RETURNING name_en, name_np, category_slug, base_price
    `,
    [category.name_en, category.name_np, category.category_slug, category.base_price]
  );

  if (!result.rowCount) {
    res.status(409).json({ error: 'A category with this slug already exists' });
    return;
  }

  res.status(201).json({ category: result.rows[0] });
}
