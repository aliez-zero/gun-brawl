import type { WeaponId } from '../game/core/types';

export interface DropPoolEntry {
  weaponId: WeaponId;
  weight: number;
}

/**
 * Non-pistol drop weights tiered by weapon grade:
 * low (common) > mid (standard) > high (rare) > ultimate (mythic).
 */
export const DEFAULT_DROP_POOL: readonly DropPoolEntry[] = [
  { weaponId: 'uzi', weight: 18 },
  { weaponId: 'ump45', weight: 14 },
  { weaponId: 'vector', weight: 9 },
  { weaponId: 'm416', weight: 18 },
  { weaponId: 'scar-l', weight: 14 },
  { weaponId: 'akm', weight: 9 },
  { weaponId: 's12k', weight: 16 },
  { weaponId: 's686', weight: 12 },
  { weaponId: 's1897', weight: 8 },
  { weaponId: 'kar98k', weight: 14 },
  { weaponId: 'm24', weight: 10 },
  { weaponId: 'awm', weight: 6 },
  { weaponId: 'm72', weight: 12 },
  { weaponId: 'rpg7', weight: 8 },
  { weaponId: 'at4', weight: 5 },
  { weaponId: 'gatling', weight: 3 },
  { weaponId: 'cannon', weight: 2 },
  { weaponId: 'hellfire', weight: 2 },
];

/** No ultimate weapons; used by custom "standard only" matches. */
export const STANDARD_DROP_POOL: readonly DropPoolEntry[] = DEFAULT_DROP_POOL.filter(
  (entry) => entry.weaponId !== 'gatling' && entry.weaponId !== 'cannon' && entry.weaponId !== 'hellfire',
);

/** Invalid or non-positive weights are ignored; an empty pool is a legal "no drops" rule. */
export function normalizeDropPool(pool: readonly DropPoolEntry[]): DropPoolEntry[] {
  return pool
    .filter((entry) => Number.isFinite(entry.weight) && entry.weight > 0)
    .map((entry) => ({ weaponId: entry.weaponId, weight: entry.weight }));
}
