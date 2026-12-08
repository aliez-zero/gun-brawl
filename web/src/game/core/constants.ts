export const FIXED_STEP = 1 / 60;
export const ACTOR_WIDTH = 36;
export const ACTOR_HEIGHT = 52;
export const MOVEMENT = {
  speed: 300,
  acceleration: 2500,
  braking: 3000,
  gravity: 1800,
  jump: 720,
  airJump: 620,
  coyoteTime: 0.1,
  inputBuffer: 0.1,
  dropTime: 0.2,
  impulseHalfLife: 0.3,
  maxImpulse: 900,
} as const;
export const RESPAWN_DELAY = 1;
export const PROTECTION_TIME = 1.5;
export const HIT_CREDIT_WINDOW = 5;
export const AIRDROP = {
  /** 空降入场高度（位于屏幕顶部安全区内，距顶部出界线留足余量）。 */
  spawnY: 36,
  /** 缓降终端速度（px/s），落到中下层主平台约 5 秒。 */
  fallSpeed: 98,
  /** 缓降期间的柔和重力（px/s^2）。 */
  gravity: 480,
  /** 空降中按跳跃的向上提拉速度（px/s），最多可跳两次延迟落地。 */
  jumpVelocity: 260,
  /** 采样平台安全落点时相对平台左右端点的安全边距（px）。 */
  edgeMargin: 36,
} as const;

export const BOMB = {
  perLife: 10,
  cooldown: 0.6,
  maxActive: 2,
  // Short fuse so the throw is a commit: you cannot throw and walk away from it.
  fuse: 1.0,
  radius: 215,
  centerImpulse: 1850,
  edgeImpulse: 620,
  // Consecutive bomb blasts within chainWindow stack both power and radius with geometric decay.
  chainWindow: 2.0,
  chainPowerStep: 0.28,
  chainRadiusStep: 0.20,
  chainDecay: 0.65,
  // 重力接近人体 2 倍，保证炸弹下落速度远快于角色。
  gravity: 3400,
  throwVelocityX: 380,
  throwVelocityY: -260,
  // 空中/空降投掷时以高速向下俯冲，适合从高空偷袭地面目标。
  airThrowVelocityX: 220,
  airDropVelocityY: 520,
  throwOffsetX: 18,
  throwOffsetY: 34,
  bounce: 0.45,
  bodyRadius: 10,
  minBounceSpeed: 40,
} as const;

/** 火箭筒爆炸对发射者自身仅造成轻微击退，避免近距离开火把自己炸出场外。 */
export const ROCKET_SELF_IMPULSE_SCALE = 0.16;

/** 子弹首帧扫掠起点相对射手中心的前移距离，消除贴脸（< 12 px）枪口越过敌方碰撞箱导致的穿模丢命中。 */
export const MUZZLE_SWEEP_INSET = 6;

/** 高速单发狙击/重炮触发垂直命中容错的最低弹速（px/s）。 */
export const SNIPER_HITBOX_MIN_SPEED = 2800;

/** 高速单发狙击/重炮对敌方受击箱上下各放宽的像素容错（实心墙体不放宽）。 */
export const SNIPER_HITBOX_VERTICAL_PAD = 4;

export function bombChainMultiplier(step: number, baseStep: number, decay: number = BOMB.chainDecay): number {
  let bonus = 0;
  let factor = 1;
  for (let i = 0; i < step; i++) {
    bonus += baseStep * factor;
    factor *= decay;
  }
  return 1 + bonus;
}
