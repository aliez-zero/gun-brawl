import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  getHex, HEX_CATALOG, HEX_IDS, HEX_PRESETS, MAX_HEX_SLOTS, MAX_PRISMATIC_HEXES, normalizeHexLoadout,
} from '../src/content/hexes';
import { hexPicker, toggleHexInLoadout } from '../src/ui/loadout/HexPicker';
import { SaveStore } from '../src/storage/SaveStore';
import type { StoragePort } from '../src/storage/SaveStore';

function memoryStorage(initial: string | null = null): StoragePort {
  let current = initial;
  return { getItem: () => current, setItem: (_key, value) => { current = value; } };
}

describe('Hex Augments catalog and rules', () => {
  it('matches exported server hexes.json order and ids exactly', () => {
    const exported = JSON.parse(
      readFileSync(new URL('../../server/crates/content/data/hexes.json', import.meta.url), 'utf8'),
    ) as { id: string; tier: string }[];
    expect(exported.map((entry) => entry.id)).toEqual([...HEX_IDS]);
    expect(HEX_CATALOG).toHaveLength(12);
    expect(HEX_CATALOG.filter((hex) => hex.tier === 'prismatic')).toHaveLength(4);
    expect(HEX_CATALOG.filter((hex) => hex.tier === 'gold')).toHaveLength(4);
    expect(HEX_CATALOG.filter((hex) => hex.tier === 'silver')).toHaveLength(4);
  });

  it('normalizes loadouts with dedup, max slots, and single prismatic cap', () => {
    expect(normalizeHexLoadout([
      'arsenal-drop', 'triple-jump', 'arsenal-drop', 'bounty-rampage', 'rapid-trigger', 'bomb-belt',
    ])).toEqual(['arsenal-drop', 'bounty-rampage', 'rapid-trigger']);

    expect(normalizeHexLoadout(['invalid', null, 42, 'sleight-of-hand'])).toEqual(['sleight-of-hand']);
  });

  it('keeps every preset within slot and prismatic caps', () => {
    expect(HEX_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of HEX_PRESETS) {
      expect(preset.hexes.length).toBeLessThanOrEqual(MAX_HEX_SLOTS);
      const prismatics = preset.hexes.filter((id) => getHex(id).tier === 'prismatic');
      expect(prismatics.length).toBeLessThanOrEqual(MAX_PRISMATIC_HEXES);
      expect(normalizeHexLoadout(preset.hexes)).toEqual([...preset.hexes]);
    }
  });

  it('toggles augments and auto-replaces existing prismatic when selecting another prismatic', () => {
    let loadout = toggleHexInLoadout([], 'arsenal-drop');
    loadout = toggleHexInLoadout(loadout, 'bounty-rampage');
    loadout = toggleHexInLoadout(loadout, 'sleight-of-hand');
    expect(loadout).toEqual(['arsenal-drop', 'bounty-rampage', 'sleight-of-hand']);

    // Selecting another prismatic replaces arsenal-drop instead of dropping a gold/silver slot
    loadout = toggleHexInLoadout(loadout, 'triple-jump');
    expect(loadout).toEqual(['bounty-rampage', 'sleight-of-hand', 'triple-jump']);

    // Clicking an equipped hex unequips it
    loadout = toggleHexInLoadout(loadout, 'triple-jump');
    expect(loadout).toEqual(['bounty-rampage', 'sleight-of-hand']);
  });

  it('persists P1/P2 hex loadouts, migrates v2 saves without hexes, and resets on clear()', () => {
    const migrated = new SaveStore(memoryStorage(JSON.stringify({
      version: 2,
      lastMode: 'duel-ai',
      sidearms: { 1: 'deagle', 2: 'pistol' },
    })));
    expect(migrated.data.hexes).toEqual({ 1: [], 2: [] });
    expect(migrated.data.sidearms[1]).toBe('deagle');

    const storage = memoryStorage();
    const store = new SaveStore(storage);
    store.data.hexes[1] = ['arsenal-drop', 'bounty-rampage', 'sleight-of-hand'];
    store.data.hexes[2] = ['triple-jump', 'longshot-grow'];
    store.persist();

    const restored = new SaveStore(storage);
    expect(restored.data.hexes[1]).toEqual(['arsenal-drop', 'bounty-rampage', 'sleight-of-hand']);
    expect(restored.data.hexes[2]).toEqual(['triple-jump', 'longshot-grow']);

    restored.clear();
    expect(restored.data.hexes).toEqual({ 1: [], 2: [] });
  });

  it('renders picker HTML with slots, presets, and active card badges', () => {
    const html = hexPicker(1, ['arsenal-drop', 'bounty-rampage'], false, true);
    expect(html).toContain('天降军火');
    expect(html).toContain('越战越勇');
    expect(html).toContain('实时生效');
    expect(html).toContain('确认携带（2/3）');
    expect(html).toContain('data-action="apply-hex-preset"');
  });
});
