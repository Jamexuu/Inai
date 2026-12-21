import { BloodPressureCategory } from '@/types';

export function getBPCategory(systolic: number, diastolic: number): BloodPressureCategory {
  if (systolic >= 180 || diastolic >= 120) {
    return 'crisis';
  }
  if (systolic >= 140 || diastolic >= 90) {
    return 'stage2';
  }
  if (systolic >= 130 || diastolic >= 80) {
    return 'stage1';
  }
  if (systolic >= 120 && diastolic < 80) {
    return 'elevated';
  }
  return 'normal';
}

export interface BPCategoryStyle {
  label: string;
  badgeBg: string;
  badgeBorder: string;
  textColor: string;
  description: string;
}

export function getBPCategoryStyle(category: BloodPressureCategory): BPCategoryStyle {
  switch (category) {
    case 'normal':
      return {
        label: 'Normal',
        badgeBg: 'bg-herbal-tint dark:bg-herbal-dark-tint',
        badgeBorder: 'border-herbal dark:border-herbal-dark',
        textColor: 'text-herbal dark:text-herbal-dark',
        description: 'Within healthy target range',
      };
    case 'elevated':
      return {
        label: 'Elevated',
        badgeBg: 'bg-amber-tint dark:bg-amber-dark-tint',
        badgeBorder: 'border-amber dark:border-amber-dark',
        textColor: 'text-amber dark:text-amber-dark',
        description: 'Slightly higher than normal',
      };
    case 'stage1':
      return {
        label: 'Stage 1 High',
        badgeBg: 'bg-terracotta-tint dark:bg-terracotta-dark-tint',
        badgeBorder: 'border-terracotta dark:border-terracotta-dark',
        textColor: 'text-terracotta dark:text-terracotta-dark',
        description: 'Stage 1 Hypertension',
      };
    case 'stage2':
      return {
        label: 'Stage 2 High',
        badgeBg: 'bg-brick-tint dark:bg-brick-dark-tint',
        badgeBorder: 'border-brick dark:border-brick-dark',
        textColor: 'text-brick dark:text-brick-dark',
        description: 'Stage 2 Hypertension',
      };
    case 'crisis':
      return {
        label: 'Crisis High',
        badgeBg: 'bg-brick-tint dark:bg-brick-dark-tint',
        badgeBorder: 'border-brick dark:border-brick-dark',
        textColor: 'text-brick dark:text-brick-dark',
        description: 'Consult doctor immediately',
      };
  }
}
