import type { Request, Response } from 'express';
import { z } from 'zod';

const estimateRequestSchema = z.object({
  prompt: z.string().trim().min(5).max(500)
});

const priceGuides = [
  {
    category: 'Plumbing',
    pattern: /\b(plumb\w*|tap|sink|leak\w*|pipe|water|toilet|faucet)\b|धारा|पानी|पाइप|चुहावट|शौचालय/i,
    min: 600,
    max: 3000
  },
  {
    category: 'Electrical',
    pattern: /\b(electric\w*|wiring|wire|switch|socket|light|fan)\b|बिजुली|तार|बत्ती|पंखा|स्विच/i,
    min: 700,
    max: 3500
  },
  {
    category: 'Home cleaning',
    pattern: /\b(clean\w*|maid|housekeep\w*)\b|सफा|सफाइ|सफाई/i,
    min: 1000,
    max: 4500
  },
  {
    category: 'Appliance repair',
    pattern: /\b(appliance|fridge|refrigerator|washing machine|microwave|repair)\b|फ्रिज|मेसिन मर्मत/i,
    min: 800,
    max: 5000
  },
  {
    category: 'Carpentry',
    pattern: /\b(carpent\w*|furniture|door|cabinet|wood)\b|फर्निचर|ढोका|काठ/i,
    min: 800,
    max: 5000
  },
  {
    category: 'Gardening',
    pattern: /\b(garden\w*|lawn|plant\w*|grass)\b|बगैँचा|बिरुवा|घाँस/i,
    min: 700,
    max: 3500
  },
  {
    category: 'Beauty services',
    pattern: /\b(beaut\w*|salon|makeup|bridal|haircut)\b|मेकअप|सौन्दर्य|कपाल/i,
    min: 800,
    max: 6000
  },
  {
    category: 'Cooking / chef',
    pattern: /\b(cook\w*|chef|meal|food|kitchen)\b|खाना|भान्सा|पकाउने/i,
    min: 1000,
    max: 4500
  }
] as const;

const higherScopePattern =
  /\b(full|whole|complete|multiple|several|deep|install|replace|emergency|urgent)\b|पूरै|धेरै|जडान|बदल्नु|जरुरी/i;

export async function createServiceEstimate(req: Request, res: Response): Promise<void> {
  const { prompt } = estimateRequestSchema.parse(req.body);
  const guide = priceGuides.find(({ pattern }) => pattern.test(prompt));
  const base = guide ?? { category: 'General home service', min: 700, max: 4000 };
  const scopeMultiplier = higherScopePattern.test(prompt) ? 1.5 : 1;

  res.json({
    estimate: {
      category: base.category,
      minimum: Math.round((base.min * scopeMultiplier) / 100) * 100,
      maximum: Math.round((base.max * scopeMultiplier) / 100) * 100,
      currency: 'NPR',
      method: 'rules_based',
      note: 'Indicative range only. Parts, travel, and the final on-site scope may change the provider quote.'
    }
  });
}
