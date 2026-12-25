import { createWeaponInstance, weaponMobility } from '../game/core/types';
import type { PistolId, WeaponDefinition, WeaponGrade, WeaponId, WeaponInstance } from '../game/core/types';

const DEG = Math.PI / 180;

/**
 * Gun Mayhem-style knockback roster.
 *
 * The stage is 1280 wide, so 640 px is "half a screen": the distance a target
 * must travel to be ringed out from the middle. Knockback is a velocity impulse
 * with a 0.3 s half-life, so one hit displaces roughly `0.433 × knockback`.
 * Values are tuned against that unit; measured numbers live in docs/WEAPONS.md.
 *
 *   role        single trigger   sustained (target runs back, lab)
 *   pistol      152 px           ~2.0 s
 *   SMG         108–121 px       1.0–1.2 s   (rapid suppression, 45%-hit moving mag > 900 px)
 *   rifle       174–212 px       1.1–1.4 s   (heavy hits > pistol, fast rounds)
 *   shotgun     245–370 px       close range only; falls out of its own range
 *   sniper      487–614 px       1.6–1.8 s   (launch, slow follow-up)
 *   rocket      600–700 px       burst tool; 3–4 rounds, 2.8–3.0 s reloads
 *   minigun     156 px           ~0.95 s     (ultimate suppression, 300-round belt, 2800 cap)
 *   cannon     1470 px           one shot    (9 rounds, 3-round mag, 1.35 s cadence)
 *
 * Per-shot values above the 900 impulse cap are deliberate: burst weapons must
 * exceed the cap to launch, automatics must stay under it long enough for the
 * target to fight back.
 *
 * Projectile speed is its own tier axis, measured as "seconds to cross the
 * 1280 px screen": pistol 0.80–0.67, SMG 0.88–0.78, rifle 0.64–0.58, shotgun
 * 0.88–0.80, sniper 0.43–0.38, rocket 1.78–1.60, gatling 0.56, cannon 0.34.
 * Rifle and sniper rounds are fast enough that leading a target is almost
 * unnecessary; rockets stay slow enough to be dodged.
 */
export const BASIC_PISTOL: WeaponDefinition = {
  id: 'pistol', name: '基础手枪', tier: 'standard', grade: 'mid', interval: 0.3,
  // Sidearm: one hit nudges; sustained fire still contests an approach.
  projectileSpeed: 1600, range: 750, knockback: 360, recoil: 12,
  maxAmmo: 12, infiniteReserve: true, reloadTime: 1.1, mobility: 0.96,
  pellets: 1, spreadRadians: 0,
};

export const SMG: WeaponDefinition = {
  id: 'smg', name: '冲锋枪', tier: 'standard', interval: 0.06,
  projectileSpeed: 1880, range: 865, knockback: 280, recoil: 5,
  maxAmmo: 38, reserveAmmo: 152, reloadTime: 1.05, mobility: 0.89,
  pellets: 1, spreadRadians: 0, impulseCap: 1620,
};

export const RIFLE: WeaponDefinition = {
  id: 'rifle', name: '突击步枪', tier: 'standard', interval: 0.12,
  projectileSpeed: 2150, range: 970, knockback: 455, recoil: 15,
  maxAmmo: 32, reserveAmmo: 96, reloadTime: 1.4, mobility: 0.84,
  pellets: 1, spreadRadians: 0, impulseCap: 1560,
};

export const SHOTGUN: WeaponDefinition = {
  id: 'shotgun', name: '霰弹枪', tier: 'standard', interval: 0.95,
  projectileSpeed: 1550, range: 215, knockback: 440, recoil: 36,
  maxAmmo: 6, reserveAmmo: 24, reloadTime: 1.4, mobility: 0.85,
  pellets: 5, spreadRadians: 4.5 * DEG,
  impulseCap: 2350, rangeFalloffMin: 0.73,
};

export const SNIPER: WeaponDefinition = {
  id: 'sniper', name: '狙击枪', tier: 'standard', interval: 1.05,
  projectileSpeed: 3350, range: 1450, knockback: 3050, recoil: 64,
  maxAmmo: 5, reserveAmmo: 25, reloadTime: 1.5, mobility: 0.78,
  pellets: 1, spreadRadians: 0, impulseCap: 3200,
};

export const ROCKET: WeaponDefinition = {
  id: 'rocket', name: '火箭筒', tier: 'standard', interval: 1.35,
  projectileSpeed: 1600, range: 980, knockback: 2250, recoil: 56,
  maxAmmo: 1, reserveAmmo: 6, reloadTime: 2.3, mobility: 0.77,
  pellets: 1, spreadRadians: 0,
  explosion: { radius: 230, centerImpulse: 2250, edgeImpulse: 1000, proximityRadius: 72 },
};

/** Ultimate: 300/900 belt, 0.5 s spin-up at rifle mean cadence (0.12 s), then 1.5x fastest SMG speed. */
export const GATLING: WeaponDefinition = {
  id: 'gatling', name: '加特林', tier: 'ultimate', interval: 1 / 30,
  spinUpTime: 0.5, spinUpInterval: 0.12,
  projectileSpeed: 2300, range: 960, knockback: 420, recoil: 11, recoilY: 1.5,
  maxAmmo: 300, reserveAmmo: 900, reloadTime: 2.0, mobility: 0.75,
  pellets: 1, spreadRadians: 1.5 * DEG,
  impulseCap: 3000,
};

/** Ultimate: anti-materiel rail cannon; 1.5x fastest sniper cadence, 3x standard heavy sniper power. */
export const CANNON: WeaponDefinition = {
  id: 'cannon', name: '重炮狙击枪', tier: 'ultimate', interval: 0.6,
  projectileSpeed: 4200, range: 1800, knockback: 9150, recoil: 95, recoilY: 16,
  maxAmmo: 3, reserveAmmo: 6, reloadTime: 1.8, mobility: 0.75,
  pellets: 1, spreadRadians: 0,
  impulseCap: 9400,
};

/** Ultimate: guided hellfire rocket launcher; 1.2x standard rocket cadence, tracks nearest enemy. */
export const HELLFIRE: WeaponDefinition = {
  id: 'hellfire', name: '地狱火箭筒', tier: 'ultimate', interval: 1.125,
  projectileSpeed: 1600, range: 1400, knockback: 3150, recoil: 68, recoilY: 16,
  maxAmmo: 3, reserveAmmo: 6, reloadTime: 2.3, mobility: 0.75,
  pellets: 1, spreadRadians: 0,
  explosion: { radius: 260, centerImpulse: 3150, edgeImpulse: 1350, proximityRadius: 85 },
  homing: { turnRate: 4.2, acquireRadius: 900 },
};

/**
 * Concrete 18-model catalog (6 standard families x low / mid / high grades).
 * Generic family ids above remain valid aliases for training / old saves.
 */
export const P1911: WeaponDefinition = {
  id: 'p1911', name: 'P1911', family: 'pistol', tier: 'standard', grade: 'low', interval: 0.2,
  projectileSpeed: 1550, range: 640, knockback: 300, recoil: 18, recoilY: 2.5,
  maxAmmo: 10, infiniteReserve: true, reloadTime: 1.0, mobility: 0.98, pellets: 1, spreadRadians: 0,
};

export const DEAGLE: WeaponDefinition = {
  id: 'deagle', name: 'Deagle', family: 'pistol', tier: 'standard', grade: 'high', interval: 0.46,
  projectileSpeed: 1900, range: 820, knockback: 620, recoil: 44, recoilY: 9,
  maxAmmo: 8, infiniteReserve: true, reloadTime: 1.25, mobility: 0.93, pellets: 1, spreadRadians: 0,
};

export const UMP45: WeaponDefinition = {
  id: 'ump45', name: 'UMP45', family: 'smg', tier: 'standard', grade: 'mid', interval: 0.06,
  projectileSpeed: SMG.projectileSpeed, range: 865, knockback: SMG.knockback, recoil: 5, recoilY: 1.6,
  maxAmmo: 38, reserveAmmo: 152, reloadTime: 1.05, mobility: 0.89, pellets: 1, spreadRadians: 0,
  impulseCap: SMG.impulseCap,
};

export const VECTOR: WeaponDefinition = {
  id: 'vector', name: 'Vector', family: 'smg', tier: 'standard', grade: 'high', interval: 0.05,
  projectileSpeed: 1820, range: 855, knockback: 250, recoil: 4, recoilY: 1.1,
  maxAmmo: 36, reserveAmmo: 144, reloadTime: 0.95, mobility: 0.88, pellets: 1, spreadRadians: 0,
  impulseCap: 1680,
};

export const UZI: WeaponDefinition = {
  id: 'uzi', name: 'UZI', family: 'smg', tier: 'standard', grade: 'low', interval: 0.058,
  projectileSpeed: 1750, range: 840, knockback: 255, recoil: 4, recoilY: 0.9,
  maxAmmo: 44, reserveAmmo: 176, reloadTime: 1.1, mobility: 0.91, pellets: 1, spreadRadians: 0,
  impulseCap: 1540,
};

export const M416: WeaponDefinition = {
  id: 'm416', name: 'M416', family: 'rifle', tier: 'standard', grade: 'low', interval: 0.115,
  projectileSpeed: 2050, range: 945, knockback: 410, recoil: 12, recoilY: 3.0,
  maxAmmo: 30, reserveAmmo: 90, reloadTime: 1.35, mobility: 0.86, pellets: 1, spreadRadians: 0,
  impulseCap: 1480,
};

export const AKM: WeaponDefinition = {
  id: 'akm', name: 'AKM', family: 'rifle', tier: 'standard', grade: 'high', interval: 0.125,
  projectileSpeed: 2100, range: 960, knockback: 500, recoil: 18, recoilY: 7.0,
  maxAmmo: 32, reserveAmmo: 96, reloadTime: 1.5, mobility: 0.83, pellets: 1, spreadRadians: 0,
  impulseCap: 1640,
};

export const SCAR_L: WeaponDefinition = {
  id: 'scar-l', name: 'SCAR-L', family: 'rifle', tier: 'standard', grade: 'mid', interval: 0.12,
  projectileSpeed: 2150, range: 970, knockback: RIFLE.knockback, recoil: 15, recoilY: 4.5,
  maxAmmo: 35, reserveAmmo: 105, reloadTime: 1.4, mobility: 0.84, pellets: 1, spreadRadians: 0,
  impulseCap: RIFLE.impulseCap,
};

export const S686: WeaponDefinition = {
  id: 's686', name: 'S686', family: 'shotgun', tier: 'standard', grade: 'mid', interval: 0.65,
  projectileSpeed: 1550, range: 220, knockback: 405, recoil: 34, recoilY: 9,
  maxAmmo: 2, reserveAmmo: 20, reloadTime: 1.25, mobility: 0.85, pellets: 6, spreadRadians: 4.5 * DEG,
  impulseCap: 2600, rangeFalloffMin: 0.73,
};

export const S1897: WeaponDefinition = {
  id: 's1897', name: 'S1897', family: 'shotgun', tier: 'standard', grade: 'high', interval: 1.15,
  projectileSpeed: 1500, range: 215, knockback: 395, recoil: 38, recoilY: 9,
  maxAmmo: 7, reserveAmmo: 28, reloadTime: 1.6, mobility: 0.83, pellets: 7, spreadRadians: 4 * DEG,
  impulseCap: 2950, rangeFalloffMin: 0.74,
};

export const S12K: WeaponDefinition = {
  id: 's12k', name: 'S12K', family: 'shotgun', tier: 'standard', grade: 'low', interval: 0.75,
  projectileSpeed: 1600, range: 210, knockback: 420, recoil: 28, recoilY: 7,
  maxAmmo: 8, reserveAmmo: 32, reloadTime: 1.35, mobility: 0.86, pellets: 5, spreadRadians: 4.5 * DEG,
  impulseCap: 2250, rangeFalloffMin: 0.73,
};

export const KAR98K: WeaponDefinition = {
  id: 'kar98k', name: 'Kar98k', family: 'sniper', tier: 'standard', grade: 'low', interval: 0.9,
  projectileSpeed: 3000, range: 1350, knockback: 2050, recoil: 46, recoilY: 10,
  maxAmmo: 5, reserveAmmo: 25, reloadTime: 1.35, mobility: 0.9, pellets: 1, spreadRadians: 0,
  impulseCap: 2200,
};

export const M24: WeaponDefinition = {
  id: 'm24', name: 'M24', family: 'sniper', tier: 'standard', grade: 'mid', interval: 1.05,
  projectileSpeed: 3350, range: 1450, knockback: 3050, recoil: 64, recoilY: 14,
  maxAmmo: 5, reserveAmmo: 25, reloadTime: 1.5, mobility: 0.78, pellets: 1, spreadRadians: 0,
  impulseCap: 3200,
};

export const AWM: WeaponDefinition = {
  id: 'awm', name: 'AWM', family: 'sniper', tier: 'standard', grade: 'high', interval: 1.3,
  projectileSpeed: 3700, range: 1550, knockback: 3550, recoil: 82, recoilY: 18,
  maxAmmo: 5, reserveAmmo: 20, reloadTime: 1.7, mobility: 0.74, pellets: 1, spreadRadians: 0,
  impulseCap: 3750,
};

export const M72: WeaponDefinition = {
  id: 'm72', name: 'M72 轻火箭', family: 'rocket', tier: 'standard', grade: 'low', interval: 1.2,
  projectileSpeed: 1600, range: 920, knockback: 1880, recoil: 46, recoilY: 14,
  maxAmmo: 1, reserveAmmo: 7, reloadTime: 2.1, mobility: 0.81, pellets: 1, spreadRadians: 0,
  explosion: { radius: 205, centerImpulse: 1880, edgeImpulse: 880, proximityRadius: 65 },
};

export const RPG7: WeaponDefinition = {
  id: 'rpg7', name: 'RPG-7', family: 'rocket', tier: 'standard', grade: 'mid', interval: 1.35,
  projectileSpeed: 1600, range: 980, knockback: 2250, recoil: 56, recoilY: 16,
  maxAmmo: 1, reserveAmmo: 6, reloadTime: 2.3, mobility: 0.77, pellets: 1, spreadRadians: 0,
  explosion: { radius: 230, centerImpulse: 2250, edgeImpulse: 1000, proximityRadius: 72 },
};

export const AT4: WeaponDefinition = {
  id: 'at4', name: 'AT4', family: 'rocket', tier: 'standard', grade: 'high', interval: 1.55,
  projectileSpeed: 1600, range: 1060, knockback: 2750, recoil: 66, recoilY: 18,
  maxAmmo: 1, reserveAmmo: 5, reloadTime: 2.6, mobility: 0.72, pellets: 1, spreadRadians: 0,
  explosion: { radius: 250, centerImpulse: 2750, edgeImpulse: 1200, proximityRadius: 80 },
};

export const WEAPON_MODELS: Readonly<Partial<Record<WeaponId, WeaponDefinition>>> = {
  p1911: P1911, deagle: DEAGLE,
  ump45: UMP45, vector: VECTOR, uzi: UZI,
  m416: M416, akm: AKM, 'scar-l': SCAR_L,
  s686: S686, s1897: S1897, s12k: S12K,
  kar98k: KAR98K, m24: M24, awm: AWM,
  m72: M72, rpg7: RPG7, at4: AT4,
};

export const WEAPON_GRADE_LABELS: Readonly<Record<WeaponGrade, string>> = {
  low: '下品',
  mid: '中品',
  high: '上品',
};

/** Short, player-facing role labels shown in the armory. */
export const WEAPON_ROLES: Readonly<Partial<Record<WeaponId, string>>> = {
  p1911: '轻快点射', pistol: '基准 · 全能', deagle: '重手炮',
  uzi: '大容弹幕', ump45: '稳健压制', vector: '极速爆发',
  m416: '轻稳步枪', 'scar-l': '精准步枪', akm: '重击步枪',
  s12k: '连喷霰弹', s686: '双管爆发', s1897: '重泵秒杀',
  kar98k: '轻狙 · 鸟狙', m24: '全屏重狙', awm: '顶配重狙',
  m72: '轻型近炸', rpg7: '均衡近炸', at4: '重型高爆',
  gatling: '预热狂潮 · 终极', cannon: '轨道重炮 · 终极', hellfire: '追踪炼狱 · 终极',
};

/**
 * Unified world-space firing origin relative to the actor's feet, facing right.
 * Every weapon spawns projectiles from this exact same point for consistent
 * ballistics and point-blank hit registration; HumanoidWeaponPose aligns every
 * weapon's resting barrel centerline to UNIFIED_MUZZLE.y (-43).
 */
export interface MuzzleOffset { x: number; y: number }

export const UNIFIED_MUZZLE: Readonly<MuzzleOffset> = { x: 30, y: -43 };

/** Facing-right muzzle offset from the actor's feet; mirror x for facing left. */
export function weaponMuzzle(_id: WeaponId): MuzzleOffset {
  return { ...UNIFIED_MUZZLE };
}

/** One trigger's total impulse, counting pellets or the explosion center. */
export function weaponBurstImpulse(weapon: WeaponDefinition): number {
  return weapon.explosion ? weapon.explosion.centerImpulse : weapon.knockback * Math.max(1, weapon.pellets);
}

/** Sustained impulse per second; useful for comparing spray guns with hand cannons. */
export function weaponSustainedImpulse(weapon: WeaponDefinition): number {
  return Math.round(weaponBurstImpulse(weapon) / Math.max(0.01, weapon.interval));
}

export function weaponRole(id: WeaponId): string {
  return WEAPON_ROLES[id as keyof typeof WEAPON_ROLES] ?? '标准';
}

export const PISTOL_IDS: readonly PistolId[] = ['pistol', 'p1911', 'deagle'];

export const PISTOL_WEAPONS: readonly WeaponDefinition[] = [BASIC_PISTOL, P1911, DEAGLE];

export function isPistolId(value: unknown): value is PistolId {
  return value === 'pistol' || value === 'p1911' || value === 'deagle';
}

export function normalizePistolId(value: unknown, fallback: PistolId = 'pistol'): PistolId {
  return isPistolId(value) ? value : fallback;
}

/** Percentage slowdown caused by a weapon's weight (e.g. 0.96 -> 4). */
export function weaponWeightPenalty(weapon: Pick<WeaponDefinition, 'mobility'>): number {
  return Math.round((1 - weaponMobility(weapon)) * 100);
}

export function weaponGradeLabel(weapon: Pick<WeaponDefinition, 'tier' | 'grade'>): string {
  if (weapon.tier === 'ultimate') return '终极';
  return weapon.grade ? WEAPON_GRADE_LABELS[weapon.grade] : '标准';
}

/** The 18 concrete models in armory order (6 families x low/mid/high); P92 is the baseline mid pistol. */
export const ARMORY_WEAPONS: readonly WeaponDefinition[] = [
  P1911, BASIC_PISTOL, DEAGLE,
  UZI, UMP45, VECTOR,
  M416, SCAR_L, AKM,
  S12K, S686, S1897,
  KAR98K, M24, AWM,
  M72, RPG7, AT4,
];

export const ULTIMATE_WEAPONS: readonly WeaponDefinition[] = [GATLING, CANNON, HELLFIRE];

/** Training hotbar order; also the stable 1-9 selection order. */
export const WEAPON_SLOTS: readonly WeaponId[] = [
  'pistol', 'smg', 'rifle', 'shotgun', 'sniper', 'rocket', 'gatling', 'cannon', 'hellfire',
];

/** Nine families are registered; rocket/hellfire payloads are resolved by ExplosionSystem. */
export const WEAPONS: Readonly<Partial<Record<WeaponId, WeaponDefinition>>> = {
  pistol: BASIC_PISTOL, smg: SMG, rifle: RIFLE, shotgun: SHOTGUN, sniper: SNIPER, rocket: ROCKET,
  gatling: GATLING, cannon: CANNON, hellfire: HELLFIRE,
};

export function getWeapon(id: WeaponId): WeaponDefinition {
  const weapon = WEAPONS[id] ?? WEAPON_MODELS[id];
  if (!weapon) throw new Error(`Weapon ${id} is not implemented`);
  return weapon;
}

export function createWeapon(id: WeaponId): WeaponInstance {
  return createWeaponInstance(getWeapon(id));
}
