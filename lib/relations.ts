/**
 * Supabase returns embedded to-one relations as an object, but a few clients
 * type them as arrays. Normalize without trusting either shape.
 */
export function normalizeRelation<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}
