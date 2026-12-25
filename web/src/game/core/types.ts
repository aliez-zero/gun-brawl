export interface Vec2 { x: number; y: number }
export interface Rect { x: number; y: number; width: number; height: number }
export type GameMode = 'duel-ai' | 'local-duel' | 'training' | 'custom' | 'campaign';
export type MatchPhase = 'countdown' | 'playing' | 'paused' | 'finished';
export type ActorStatus = 'alive' | 'respawning' | 'eliminated';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type DropMode = 'all' | 'standard' | 'none';
export type TrainingTaskId = 'move' | 'double-jump' | 'drop' | 'hit' | 'ringout' | 'bomb';
export interface TrainingState {
  completed: Record<TrainingTaskId, boolean>;
  completedTasks: TrainingTaskId[];
  moveTime: number;
  dummyMoving: boolean;
}
export type HumanSlot = 1 | 2;
/** Stable IDs for the six PRD families. Five non-rocket families have content; rocket waits for T02. */
export type PistolId = 'pistol' | 'p1911' | 'deagle';
export type WeaponId =
  | 'pistol' | 'smg' | 'rifle' | 'shotgun' | 'sniper' | 'rocket' | 'gatling' | 'cannon' | 'hellfire'
  | 'p1911' | 'deagle'
  | 'ump45' | 'vector' | 'uzi'
  | 'm416' | 'akm' | 'scar-l'
  | 's686' | 's1897' | 's12k'
  | 'kar98k' | 'm24' | 'awm'
  | 'm72' | 'rpg7' | 'at4';
export type WeaponTier = 'standard' | 'ultimate';
export type WeaponGrade = 'low' | 'mid' | 'high';
export type HexTier = 'silver' | 'gold' | 'prismatic';
export type HexId =
  | 'arsenal-drop'
  | 'triple-jump'
  | 'glass-cannon'
  | 'martyrdom-nova'
  | 'last-mag-surge'
  | 'longshot-grow'
  | 'bounty-rampage'
  | 'clutch-anchor'
  | 'sleight-of-hand'
  | 'steady-stance'
  | 'bomb-belt'
  | 'rapid-trigger';
export interface HexDefinition {
  id: HexId;
  name: string;
  tier: HexTier;
  tag: string;
  summary: string;
  detail: string;
  accent: string;
}
export type CharacterStyle = 'cowboy' | 'ronin' | 'operative' | 'astronaut' | 'knight';
export type Headwear = 'cowboy' | 'straw' | 'beret' | 'space' | 'knight' | 'none';
export interface CharacterAppearance {
  style: CharacterStyle;
  hat: Headwear;
  outfit: CharacterStyle;
  color: number;
  skin: number;
}
export type MapTheme = 'training' | 'citadel' | 'city' | 'starship';

export type ActorConfig = {
  id: string;
  name: string;
  color: number;
  appearance?: CharacterAppearance;
  /** Initial carried pistol; also used on respawn, overtime and when a picked-up weapon runs dry. */
  sidearm?: PistolId;
  /** Up to 3 Hex Augments carried into the match (max 1 prismatic). */
  hexes?: HexId[];
} & (
  | { control: 'human'; inputSlot: HumanSlot }
  | { control: 'bot'; difficulty: Difficulty }
  | { control: 'dummy' }
  | { control: 'external'; provider: 'deepseek' }
);

export interface ActorInput {
  moveX: -1 | 0 | 1;
  jumpPressed: boolean;
  dropPressed: boolean;
  shootHeld: boolean;
  /** Press-edge consumed by T02; K / Numpad1 are wired by the keyboard adapter. */
  bombPressed: boolean;
  /** Press-edge; starts a manual reload when magazine and reserve allow it. */
  reloadPressed: boolean;
}

export const idleInput = (): ActorInput => ({
  moveX: 0, jumpPressed: false, dropPressed: false, shootHeld: false, bombPressed: false,
  reloadPressed: false,
});

export interface Platform extends Rect { id: string; kind: 'one-way' | 'solid' }

export interface MapDefinition {
  id: string;
  name: string;
  width: number;
  height: number;
  platforms: readonly Platform[];
  spawns: readonly Vec2[];
  /** Optional T04-provided safe drop points; T03 derives platform points when absent. */
  dropPoints?: readonly Vec2[];
  bounds: { left: number; right: number; top: number; bottom: number };
  theme?: MapTheme;
  subtitle?: string;
  description?: string;
  accent?: number;
}

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  /** Concrete model uses a family's art / audio silhouette. */
  family?: WeaponId;
  /** Ultimate weapons are rare drops / training-only showcases, never the default pistol. */
  tier: WeaponTier;
  /** Standard model grade within its family: low (下品), mid (中品), or high (上品). */
  grade?: WeaponGrade;
  interval: number;
  projectileSpeed: number;
  range: number;
  knockback: number;
  recoil: number;
  /** Optional separate vertical recoil; models use it while legacy families keep 0. */
  recoilY?: number;
  /** Magazine capacity; null means an unmagazined infinite weapon. */
  maxAmmo: number | null;
  /** Rounds carried outside the magazine; refilled on pickup / spawn, not by firing. */
  reserveAmmo?: number;
  /** Infinite reserve ammo while keeping magazine size and reload cycles (all pistols). */
  infiniteReserve?: boolean;
  /** Seconds to refill the magazine from reserve. */
  reloadTime?: number;
  /**
   * Weapon-weight action speed scale in (0, 1]; defaults to 1.
   * Scales horizontal speed/accel/braking and jump ascent/descent speed while keeping jump height unchanged.
   */
  mobility?: number;
  /** Projectiles per trigger; one trigger consumes one ammo even when this is greater than one. */
  pellets: number;
  /** Maximum absolute spread from the facing axis, in radians; 0 means a straight shot. */
  spreadRadians: number;
  /** Rocket-style payload; absent for ordinary bullets. */
  explosion?: ExplosionProfile;
  /** Optional higher clamp for a single direct hit (cannon-style launch). */
  impulseCap?: number;
  /** Minimum knockback multiplier at max range in (0, 1]; e.g. shotguns fall off with distance. */
  rangeFalloffMin?: number;
  /** Seconds of continuous fire before reaching full cadence (e.g. Gatling 0.5 s). */
  spinUpTime?: number;
  /** Firing interval during spin-up before reaching full cadence. */
  spinUpInterval?: number;
  /** Optional guided-missile tracking profile (e.g. Hellfire launcher). */
  homing?: HomingProfile;
}

export interface HomingProfile {
  /** Maximum angular steering speed in radians per second. */
  turnRate: number;
  /** Acquisition radius (px) to lock onto the nearest enemy; flies straight if none in range. */
  acquireRadius: number;
}

export interface ExplosionProfile {
  radius: number;
  centerImpulse: number;
  edgeImpulse: number;
  /** Optional proximity detonation radius (px) around opposing actors. */
  proximityRadius?: number;
}

/**
 * Per-actor weapon state. The definition is a content value shared by all instances;
 * ammo is per actor. Fire cooldown stays on ActorState so switching guns cannot reset it.
 */
export interface WeaponInstance {
  readonly definition: WeaponDefinition;
  /** Rounds currently in the magazine; null for the infinite pistol. */
  ammoRemaining: number | null;
  /** Rounds available for reloads; starts at WeaponDefinition.reserveAmmo. */
  reserveRemaining: number;
}

export const weaponMobility = (weapon: Pick<WeaponDefinition, 'mobility'>): number => {
  const value = weapon.mobility ?? 1;
  return Number.isFinite(value) ? Math.max(0.25, Math.min(1, value)) : 1;
};

export const createWeaponInstance = (definition: WeaponDefinition): WeaponInstance => ({
  definition, ammoRemaining: definition.maxAmmo, reserveRemaining: definition.reserveAmmo ?? 0,
});

export interface MatchConfig {
  mode: GameMode;
  map: MapDefinition;
  actors: readonly ActorConfig[];
  /** Reset target for spawn, respawn and overtime; pickups only change the current instance. */
  startingWeapon: WeaponDefinition;
  stocks: number;
  duration: number;
  countdown: number;
  seed: number;
  /** Per-match identity; decoupled from seed so the same seed can produce distinct results. */
  matchId?: string;
  /** Custom matches can disable drops or keep the standard pool only. */
  dropMode?: DropMode;
  /** Training progress restored from the save file. */
  trainingCompleted?: TrainingTaskId[];
  /** Set only by campaign levels; used for independent progression submission. */
  campaignLevelId?: string;
}

export interface ActorState {
  config: ActorConfig;
  position: Vec2;
  previous: Vec2;
  moveVelocity: number;
  verticalVelocity: number;
  impulse: Vec2;
  facing: -1 | 1;
  groundedOn: string | null;
  /** 空降缓降状态：出生/复活从空中缓降，落地瞬间自动解除。 */
  airdropping?: boolean;
  jumpsRemaining: number;
  coyoteRemaining: number;
  jumpBuffer: number;
  dropPlatform: string | null;
  dropRemaining: number;
  stocks: number;
  status: ActorStatus;
  respawnRemaining: number;
  protectionRemaining: number;
  fireCooldown: number;
  /** Seconds left in the current reload; 0 means not reloading. */
  reloadRemaining: number;
  /** Continuous trigger spin-up timer (seconds) for spin-up weapons like Gatling. */
  spinUpElapsed?: number;
  weapon: WeaponInstance;
  bombsRemaining: number;
  bombCooldown: number;
  bombChain: number;
  lastBombExplosionAt: number | null;
  lastHit: { by: string; at: number } | null;
  stats: { knockouts: number; falls: number; selfFalls: number };
  /** Carried Hex Augments active for this actor. */
  hexes?: HexId[];
  /** Runtime state for `arsenal-drop`: seconds until next weapon grant (0 when absent). */
  arsenalTimer?: number;
  /** Runtime state for `arsenal-drop`: grants modulo 3 (0, 1, 2; next grant at 2 is ultimate). */
  arsenalCount?: number;
  /** Runtime state for `bounty-rampage`: remaining frenzy seconds. */
  frenzyRemaining?: number;
  /** Runtime state for `clutch-anchor`: active near edge or under heavy knockback. */
  clutchActive?: boolean;
}

export interface Projectile {
  id: number;
  owner: string;
  /** Weapon and hit parameters are frozen when the shot is created; switching guns cannot alter it. */
  weaponId: WeaponId;
  position: Vec2;
  previous: Vec2;
  /** Muzzle spawn point; keeps the visual trail from extending behind the barrel. */
  origin?: Vec2;
  /** 首帧扫掠起点（位于射手身前、枪口之后），仅首帧生效并消耗，用于防止贴脸穿模丢伤害。 */
  sweepFrom?: Vec2;
  direction: -1 | 1;
  velocity: Vec2;
  impulse: Vec2;
  distanceRemaining: number;
  /** Total range frozen at fire time, used for distance-based knockback falloff. */
  maxRange?: number;
  /** Frozen minimum knockback multiplier at max range in (0, 1]. */
  rangeFalloffMin?: number;
  /** Frozen at fire time; rockets explode instead of applying a direct hit. */
  explosion?: ExplosionProfile;
  /** Frozen clamp override for this projectile's direct hit. */
  impulseCap?: number;
  /** Frozen homing parameters for guided projectiles. */
  homing?: HomingProfile;
  /** True when fired as an empowered final-magazine round (`last-mag-surge`). */
  empowered?: boolean;
  /** True when projectile gains bonus knockback with travel distance (`longshot-grow`). */
  growLongshot?: boolean;
}

export interface WeaponDrop {
  id: number;
  weaponId: WeaponId;
  position: Vec2;
  state: 'incoming' | 'active';
  /** Seconds until landing, then seconds of active lifetime. */
  timer: number;
  warning: boolean;
}

export interface Bomb {
  id: number;
  owner: string;
  position: Vec2;
  previous: Vec2;
  velocity: Vec2;
  /** Remaining logical seconds before this bomb explodes. */
  fuseRemaining: number;
  /** Collision radius, kept in the frozen state so rendering and physics agree. */
  radius: number;
}

export type ExplosionSource = 'bomb' | 'rocket' | 'hex';

/** T02 owns the resolver. T01's rocket and T02's bomb pass a request, then apply the returned hits. */
export interface ExplosionRequest {
  ownerId: string;
  source: ExplosionSource;
  center: Vec2;
  radius: number;
  centerImpulse: number;
  edgeImpulse: number;
  /** Travel direction for a direct rocket impact; bombs omit it and stay radial. */
  direction?: Vec2;
}

export interface ExplosionHit {
  actorId: string;
  impulse: Vec2;
}

export interface ExplosionResolver {
  resolve(state: MatchState, request: ExplosionRequest): ExplosionHit[];
}

export interface MatchResult {
  id: string;
  mode: GameMode;
  campaignLevelId?: string;
  winner: string | null;
  duration: number;
  overtime: boolean;
  actors: Array<{
    id: string;
    name: string;
    stocks: number;
    knockouts: number;
    falls: number;
    selfFalls: number;
  }>;
}

export interface MatchState {
  config: MatchConfig;
  phase: MatchPhase;
  actors: ActorState[];
  projectiles: Projectile[];
  bombs: Bomb[];
  drops: WeaponDrop[];
  elapsed: number;
  remaining: number;
  countdownRemaining: number;
  overtime: boolean;
  result: MatchResult | null;
  training?: TrainingState;
}

export type BattleEvent =
  | { type: 'shot'; actorId: string; position: Vec2; weaponId?: WeaponId }
  | { type: 'reload-start'; actorId: string; position: Vec2; weaponId: WeaponId }
  | { type: 'hit'; actorId: string; position: Vec2 }
  | { type: 'bomb'; actorId: string; position: Vec2; bombId: number }
  | { type: 'bomb-empty'; actorId: string; position: Vec2 }
  | { type: 'explosion'; source: ExplosionSource; ownerId: string; position: Vec2; radius: number }
  | { type: 'drop-incoming'; dropId: number; weaponId: WeaponId; position: Vec2 }
  | { type: 'drop-landed'; dropId: number; weaponId: WeaponId; position: Vec2 }
  | { type: 'drop-expired'; dropId: number; position: Vec2 }
  | { type: 'pickup'; actorId: string; weaponId: WeaponId; position: Vec2; dropId: number }
  | { type: 'ringout'; actorId: string; position: Vec2; creditedTo: string | null }
  | { type: 'respawn'; actorId: string; position: Vec2 }
  | { type: 'hex'; actorId: string; hexId: HexId; position: Vec2; weaponId?: WeaponId; count?: number }
  | { type: 'phase'; phase: MatchPhase }
  | { type: 'overtime' }
  | { type: 'finished'; result: MatchResult };
