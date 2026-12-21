import { BloodSugarCategory, BloodSugarContext } from '@/types';

/**
 * Evaluates blood glucose category according to standard clinical targets
 * tailored for adults/seniors (ADA guidelines).
 */
export function getSugarCategory(
  level: number,
  _context?: BloodSugarContext
): BloodSugarCategory {
  if (level < 70) {
    return 'low';
  }
  if (level <= 140) {
    return 'normal';
  }
  if (level <= 180) {
    return 'elevated';
  }
  return 'high';
}

export interface SugarCategoryStyle {
  label: string;
  badgeBg: string;
  badgeBorder: string;
  textColor: string;
  description: string;
}

export function getSugarCategoryStyle(category: BloodSugarCategory): SugarCategoryStyle {
  switch (category) {
    case 'normal':
      return {
        label: 'Normal',
        badgeBg: 'bg-herbal-tint dark:bg-herbal-dark-tint',
        badgeBorder: 'border-herbal dark:border-herbal-dark',
        textColor: 'text-herbal dark:text-herbal-dark',
        description: 'Within healthy target range',
      };
    case 'low':
      return {
        label: 'Low Sugar',
        badgeBg: 'bg-terracotta-tint dark:bg-terracotta-dark-tint',
        badgeBorder: 'border-terracotta dark:border-terracotta-dark',
        textColor: 'text-terracotta dark:text-terracotta-dark',
        description: 'Have a gentle snack or fruit juice',
      };
    case 'elevated':
      return {
        label: 'Slightly Elevated',
        badgeBg: 'bg-amber-tint dark:bg-amber-dark-tint',
        badgeBorder: 'border-amber dark:border-amber-dark',
        textColor: 'text-amber dark:text-amber-dark',
        description: 'A little higher than usual',
      };
    case 'high':
      return {
        label: 'High Sugar',
        badgeBg: 'bg-brick-tint dark:bg-brick-dark-tint',
        badgeBorder: 'border-brick dark:border-brick-dark',
        textColor: 'text-brick dark:text-brick-dark',
        description: 'Drink water and consult doctor if persistent',
      };
  }
}

export function getSugarContextLabel(context: BloodSugarContext): string {
  switch (context) {
    case 'fasting':
      return 'Fasting (Morning)';
    case 'before_meal':
      return 'Before Meal';
    case 'after_meal':
      return 'After Meal';
    case 'bedtime':
      return 'Bedtime';
    case 'random':
      return 'Random Check';
  }
}
