import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DEFAULT_DROP_POOL, STANDARD_DROP_POOL } from '../../src/content/drops';
import { CAMPAIGN_LEVELS } from '../../src/content/campaign';
import { HEX_CATALOG } from '../../src/content/hexes';
import { ARENAS } from '../../src/content/maps';
import { WEAPONS, WEAPON_MODELS, weaponMuzzle } from '../../src/content/weapons';
import type { WeaponDefinition } from '../../src/game/core/types';

// One-shot generator: `EXPORT_CONTENT=1 pnpm vitest run tests/tools/export-content.test.ts`
const enabled = process.env.EXPORT_CONTENT === '1';
const here = dirname(fileURLToPath(import.meta.url));
const dataDir = resolve(here, '../../../server/crates/content/data');

function write(name: string, value: unknown): void {
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(resolve(dataDir, name), `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

describe.skipIf(!enabled)('content export', () => {
  it('writes maps, weapons and drop pools for the Rust core', () => {
    const maps = ARENAS.map((map) => ({ ...map }));
    const weapons = [...Object.values(WEAPONS), ...Object.values(WEAPON_MODELS)]
      .filter((weapon): weapon is WeaponDefinition => Boolean(weapon))
      .map((weapon) => ({ ...weapon, muzzle: weaponMuzzle(weapon.id) }));
    const difficulty = { easy: 0, normal: 1, hard: 2 } as const;
    const pools = { all: 0, standard: 1, none: 2 } as const;
    write('campaign.json', CAMPAIGN_LEVELS.map((level) => ({
      id: level.id, mapId: level.mapId, stocks: level.stocks, duration: level.duration,
      dropMode: pools[level.dropMode], difficulty: difficulty[level.difficulty],
    })));
    write('maps.json', maps);
    write('weapons.json', weapons);
    write('drops.json', { default: DEFAULT_DROP_POOL, standard: STANDARD_DROP_POOL });
    write('hexes.json', HEX_CATALOG.map((hex) => ({ id: hex.id, name: hex.name, tier: hex.tier })));

    expect(maps).toHaveLength(4);
    expect(weapons.length).toBeGreaterThan(20);
    expect(HEX_CATALOG).toHaveLength(12);
    expect(new Set(weapons.map((weapon) => weapon.id)).size).toBe(weapons.length);
  });
});
