import type { EstimateSummary } from '../types/aiEstimate.js';

export interface FallbackCategory {
  id: number;
  name: string;
}

type FallbackRule = {
  pattern: RegExp;
  categoryFragments: string[];
  duration: string;
  costFactors: string;
};

const fallbackRules: FallbackRule[] = [
  {
    pattern: /\b(sink|pipe|plumb\w*|faucet|tap|leak\w*|toilet|drain)\b|धारा|पाइप|चुहावट|शौचालय/iu,
    categoryFragments: ['plumb'],
    duration: '1–3 hours',
    costFactors: 'The range covers common labor and setup. Parts, access, and the extent of the leak or blockage may change the final cost.'
  },
  {
    pattern: /\b(clean\w*|maid|housekeep\w*|janitor)\b|सफा|सफाइ|सफाई/iu,
    categoryFragments: ['clean'],
    duration: '2–4 hours',
    costFactors: 'The range depends on the area size and cleaning depth. Supplies and unusually heavy buildup may change the final cost.'
  },
  {
    pattern: /\b(wir\w*|electric\w*|fan|switch|socket|light|outlet)\b|बिजुली|तार|बत्ती|पंखा|स्विच/iu,
    categoryFragments: ['electric'],
    duration: '1–3 hours',
    costFactors: 'The range covers common inspection and repair labor. Wiring access, replacement parts, and safety requirements may change the final cost.'
  },
  {
    pattern: /\b(carpent\w*|furniture|door|cabinet|wood|shelf|bed)\b|फर्निचर|ढोका|काठ/iu,
    categoryFragments: ['carpent', 'furniture'],
    duration: '1–4 hours',
    costFactors: 'The range depends on the repair size and fitting work. Materials and custom measurements may change the final cost.'
  },
  {
    pattern: /\b(appliance|fridge|refrigerator|washing machine|microwave)\b|फ्रिज|मेसिन मर्मत/iu,
    categoryFragments: ['appliance'],
    duration: '1–3 hours',
    costFactors: 'The range covers inspection and common repair labor. The fault, replacement parts, and appliance model may change the final cost.'
  },
  {
    pattern: /\b(garden\w*|lawn|plant\w*|grass)\b|बगैँचा|बिरुवा|घाँस/iu,
    categoryFragments: ['garden'],
    duration: '1–4 hours',
    costFactors: 'The range depends on the area and amount of maintenance. Plants, materials, and disposal needs may change the final cost.'
  },
  {
    pattern: /\b(beaut\w*|salon|makeup|bridal|haircut|hair)\b|मेकअप|सौन्दर्य|कपाल/iu,
    categoryFragments: ['beaut', 'salon'],
    duration: '1–3 hours',
    costFactors: 'The range depends on the selected service and time required. Products and service complexity may change the final cost.'
  },
  {
    pattern: /\b(cook\w*|chef|meal|food|kitchen)\b|खाना|भान्सा|पकाउने/iu,
    categoryFragments: ['cook', 'chef'],
    duration: '1–4 hours',
    costFactors: 'The range depends on preparation time and the number of meals. Ingredients and menu complexity may change the final cost.'
  },
  {
    pattern: /\b(paint\w*|whitewash|wall)\b|रङ|रंग|पेन्ट/iu,
    categoryFragments: ['paint'],
    duration: '2–6 hours',
    costFactors: 'The range depends on the surface area and preparation needed. Paint, materials, and wall condition may change the final cost.'
  }
];

function normalize(value: string): string {
  return value.toLocaleLowerCase().replace(/[^a-z0-9\u0900-\u097f]/gu, '');
}

export function createFallbackEstimate(
  query: string,
  categories: FallbackCategory[]
): EstimateSummary {
  const normalizedQuery = normalize(query);
  const explicitlyMentionedCategory = categories.find((category) => {
    const categoryName = normalize(category.name);
    return categoryName.length > 0 && normalizedQuery.includes(categoryName);
  });

  for (const rule of fallbackRules) {
    if (!rule.pattern.test(query)) continue;
    const category = explicitlyMentionedCategory ??
      categories.find((candidate) => {
        const categoryName = normalize(candidate.name);
        return rule.categoryFragments.some((fragment) => categoryName.includes(fragment));
      });
    if (!category) continue;

    return {
      category_id: category.id,
      category_name: category.name,
      base_min_npr: 800,
      base_max_npr: 2500,
      estimated_duration: rule.duration,
      cost_factors: rule.costFactors,
      confidence: 'low',
      source: 'keyword_fallback'
    };
  }

  const category = explicitlyMentionedCategory ?? categories[0];
  if (!category) {
    throw new Error('Cannot create an estimate without an active service category.');
  }

  return {
    category_id: category.id,
    category_name: category.name,
    base_min_npr: 800,
    base_max_npr: 2500,
    estimated_duration: '1–3 hours',
    cost_factors:
      'This is a general keyword-based labor guide. The service scope, parts, access, and travel may change the final cost.',
    confidence: 'low',
    source: 'keyword_fallback'
  };
}
