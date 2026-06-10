
export const ChefEventType = {
  ACCOUNT_CREATED:    'account_created',
  LOGGED_IN:          'logged_in',
  LOGGED_OUT:         'logged_out',
  ITEM_CREATED:       'item_created',
  ITEM_UPDATED:       'item_updated',
  ITEM_DELETED:       'item_deleted',
  RECIPE_CREATED:     'recipe_created',
  RECIPE_UPDATED:     'recipe_updated',
  RECIPE_DELETED:     'recipe_deleted',
  RECIPE_EDITED:      'recipe_edited',
  ITEM_STAPLE_SET:      'item_staple_set',
  ITEM_LOW_LEVEL_SET:   'item_low_level_set',
  ITEM_SUPPRESSION_SET: 'item_suppression_set',
  CHEF_SETTING_SET:     'chef_setting_set',
  REFERENCE_SAVED:      'reference_saved',
  REFERENCE_DELETED:    'reference_deleted',
  GROCERY_ITEM_ADDED:   'grocery_item_added',
  GROCERY_ITEM_REMOVED: 'grocery_item_removed',
  GROCERY_RECIPE_ADDED: 'grocery_recipe_added',
} as const

export type ChefEventType = typeof ChefEventType[keyof typeof ChefEventType]

export async function logChefEvent(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sql: any,
  chefId: number,
  eventType: ChefEventType,
  metadata?: Record<string, unknown>,
): Promise<void> {
  await sql`
    INSERT INTO chef_event (chef_id, event_type, metadata)
    VALUES (${chefId}, ${eventType}, ${metadata !== undefined ? sql.json(metadata) : null})
  `
}
