import countries from './countries.json';
import dogs from './dogs.json';
import elements from './elements.json';
import cities from './cities.json';
import instruments from './instruments.json';
import sports from './sports.json';
import animals from './animals.json';
import foods from './foods.json';
import type { CategoryDataset } from './types';

export * from './types';

export const CATEGORIES: CategoryDataset[] = [
  countries as CategoryDataset,
  dogs as CategoryDataset,
  elements as CategoryDataset,
  cities as CategoryDataset,
  instruments as CategoryDataset,
  sports as CategoryDataset,
  animals as CategoryDataset,
  foods as CategoryDataset,
];

export const CATEGORY_MAP: Record<string, CategoryDataset> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c])
);
