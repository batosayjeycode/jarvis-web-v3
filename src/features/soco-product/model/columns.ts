// The product table's columns (legacy soco/product.vue `listTab[0].tableStructure`): order, header text
// (lodash startCase, no overrides apply), how each value is shown, which columns the keyword search
// matches (and so highlights), and the columns "Freeze" pins.

import { startCase } from 'lodash-es';

/** The tag levels: table columns and the "Filter By" choices, in legacy order. */
export const TAG_COLUMNS = [
  'level_1_category',
  'level_1a_subcategory',
  'level_2_product_origins',
  'level_2a_product_country_origins',
  'level_3_type',
  'level_3a_subtype',
  'level_4_format',
  'level_4a_format_ii',
  'level_5_colors',
  'level_6_finish',
  'level_7_improvement_focus',
  'level_7a_benefit',
  'skin_hair_type',
  'my_interest',
  'skin_tone',
  'skin_undertone',
  'concern',
  'scent',
  'special_needs',
  'active_ingredients',
  'ingredients_ii',
  'ingredients_iii',
  'motherhood_stage',
  'child_age',
] as const;
export type TagColumn = (typeof TAG_COLUMNS)[number];
export const isTagColumn = (key: string): key is TagColumn => (TAG_COLUMNS as readonly string[]).includes(key);

export const BOOLEAN_COLUMNS = [
  'sellable_in_sociolla',
  'sellable_in_lilla',
  'sellable_in_offline_store',
  'enabled_in_review',
  'enabled_in_event_microsite',
] as const;

export const COLUMN_KEYS = [
  'id',
  'reference',
  'ean13',
  'product_name',
  'product_attribute',
  'brand',
  'product_classification',
  ...BOOLEAN_COLUMNS,
  'total_review',
  'registered_date',
  'category_default',
  'tree_categories',
  ...TAG_COLUMNS,
] as const;
export type ColumnKey = (typeof COLUMN_KEYS)[number];

export type ColumnKind = 'text' | 'boolean' | 'number' | 'datetime';
export function columnKind(key: string): ColumnKind {
  if ((BOOLEAN_COLUMNS as readonly string[]).includes(key)) return 'boolean';
  if (key === 'total_review') return 'number';
  if (key === 'registered_date') return 'datetime';
  return 'text';
}

/** Legacy header text. */
export const columnLabel = (key: string): string => startCase(key);

/**
 * Columns the backend keyword search matches (product name, EAN, default category, brand, reference and
 * the category tree); only these highlight the keywords. The "Filter By" column highlights its own terms.
 */
export const KEYWORD_COLUMNS: readonly string[] = [
  'reference',
  'ean13',
  'product_name',
  'category_default',
  'brand',
  'tree_categories',
];

/** "Freeze" pins these (legacy widths, px); everything up to and including Product Attribute. */
export const FROZEN_WIDTHS: Readonly<Record<string, number>> = {
  id: 75,
  reference: 150,
  ean13: 150,
  product_name: 250,
  product_attribute: 200,
};
