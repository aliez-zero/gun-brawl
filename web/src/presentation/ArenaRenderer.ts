import type { LocalRenderPose } from '../net/MatchSource';
import Phaser from 'phaser';
import { presetAppearance } from '../content/appearances';
import { TRAINING_ARENA } from '../content/maps';
import { getHex } from '../content/hexes';
import { getWeapon, weaponBurstImpulse } from '../content/weapons';
import { ACTOR_HEIGHT, ACTOR_WIDTH, SNIPER_HITBOX_MIN_SPEED, SNIPER_HITBOX_VERTICAL_PAD } from '../game/core/constants';
import type { BattleEvent, CharacterAppearance, HumanSlot, MapDefinition, MatchState, Vec2, WeaponId } from '../game/core/types';
import { colorCss } from './CharacterArt';
import { trailStyle } from './ProjectileStyle';
import { paintWorld } from './WorldArt';
import { humanoidArtKey } from './characters/HumanoidArt';
import { HumanoidMotion, mountedWeaponMuzzle, previewHumanoidPose } from './characters/HumanoidRig';
import type { HumanoidPose, WeaponMount } from './characters/HumanoidRig';
import { HumanoidView } from './characters/HumanoidView';
import { CharacterVfx, projectGroundShadow, type GroundShadow } from './characters/CharacterVfx';

interface Effect extends Vec2 {
  life: number;
  maxLife?: number;
  kind: 'hit' | 'shot' | 'respawn' | 'tracer' | 'hex';
  weaponId?: WeaponId;
  actorId?: string;
  facing?: -1 | 1;
  placed?: boolean;
  endX?: number;
  dirX?: number;
  hexColor?: number;
}
interface CharacterView { rig?: HumanoidView; label: Phaser.GameObjects.Text }

export class ArenaRenderer {
  private readonly background: Phaser.GameObjects.Image;
  private readonly shadows: Phaser.GameObjects.Graphics;
  private readonly effectsView: Phaser.GameObjects.Graphics;
  private readonly views = new Map<string, CharacterView>();
  private readonly ownedTextures = new Set<string>();
  private readonly appearanceKeys = new Set<string>();
  private readonly hitAt = new Map<string, number>();
  private readonly landedAt = new Map<string, number>();
  private readonly wasAirborne = new Set<string>();
  private readonly humanoidMotions = new Map<string, HumanoidMotion>();
  private readonly lastReloadProgress = new Map<string, number>();
  private readonly skidAt = new Map<string, number>();
  private readonly characterVfx = new CharacterVfx();
  readonly weaponMounts = new Map<string, WeaponMount>();
  private effects: Effect[] = [];
  private clock = 0;
  private previewLooks: Record<HumanSlot, CharacterAppearance> = { 1: presetAppearance('cowboy'), 2: presetAppearance('ronin') };
  private previewFeet: Record<HumanSlot, Vec2> = { 1: { x: 1035, y: 620 }, 2: { x: 807, y: 620 } };
  reducedMotion = false;

  constructor(private readonly scene: Phaser.Scene) {
    this.background = scene.add.image(0, 0, '__WHITE').setOrigin(0).setDepth(-20);
    this.shadows = scene.add.graphics().setDepth(0);
    this.effectsView = scene.add.graphics().setDepth(4);
    this.setMap(TRAINING_ARENA);
  }

  setMap(map: MapDefinition): void {
    const key = `world-${map.id}`;
    if (!this.scene.textures.exists(key)) {
      const canvas = document.createElement('canvas');
      canvas.width = map.width; canvas.height = map.height;
      paintWorld(canvas.getContext('2d')!, map);
      this.scene.textures.addCanvas(key, canvas);
      this.ownedTextures.add(key);
    }
    this.background.setTexture(key);
  }

  setMenuPreview(map: MapDefinition, looks: Record<HumanSlot, CharacterAppearance>): void {
    this.setMap(map);
    this.previewLooks = { 1: { ...looks[1] }, 2: { ...looks[2] } };
    const landing = (x: number, preferredY: number): Vec2 => {
      const safeX = (p: MapDefinition['platforms'][number]): number => Math.max(p.x + 35, Math.min(x, p.x + p.width - 35));
      const distance = (p: MapDefinition['platforms'][number]): number => Math.abs(safeX(p) - x) + Math.abs(p.y - preferredY) * 0.3;
      const platform = map.platforms.filter((p) => p.width >= 70 && p.y >= 480)
        .sort((a, b) => distance(a) - distance(b))[0];
      return platform ? { x: safeX(platform), y: platform.y } : { ...map.spawns.at(-1)! };
    };
    this.previewFeet = { 1: landing(1055, 610), 2: landing(807, 540) };
  }

  reset(): void {
    this.effects = [];
    this.characterVfx.clear();
    this.hitAt.clear(); this.landedAt.clear(); this.wasAirborne.clear(); this.clock = 0;
    this.lastReloadProgress.clear(); this.skidAt.clear();
    for (const view of this.views.values()) { view.rig?.destroy(); view.label.destroy(); }
    this.humanoidMotions.clear(); this.weaponMounts.clear();
    this.views.clear(); this.shadows.clear(); this.effectsView.clear();
    this.scene.cameras.main.resetFX();
    this.trimAtlases();
  }

  handle(events: readonly BattleEvent[]): void {
    for (const event of events) {
      if (event.type === 'hit' || event.type === 'shot' || event.type === 'respawn') {
        this.effects.push({
          ...event.position,
          life: 0.2,
          kind: event.type,
          actorId: event.actorId,
          ...(event.type === 'shot' ? { weaponId: event.weaponId } : {}),
        });
      }
      if (event.type === 'shot') {
        const weaponId = event.weaponId ?? 'pistol';
        const weapon = getWeapon(weaponId);
        if (weapon.projectileSpeed >= SNIPER_HITBOX_MIN_SPEED && !weapon.explosion) {
          this.effects.push({
            ...event.position,
            life: 0.13,
            maxLife: 0.13,
            kind: 'tracer',
            weaponId,
            actorId: event.actorId,
          });
        }
      }
      if (event.type === 'hit') this.hitAt.set(event.actorId, this.clock);
      if (event.type === 'shot' && !this.reducedMotion) {
        if (event.weaponId === 'cannon') this.scene.cameras.main.shake(95, 0.0024);
        else if (event.weaponId === 'hellfire') this.scene.cameras.main.shake(70, 0.0016);
      }
      if (event.type === 'respawn') {
        this.wasAirborne.delete(event.actorId);
        this.landedAt.delete(event.actorId);
        this.hitAt.delete(event.actorId);
        this.humanoidMotions.delete(event.actorId);
        this.lastReloadProgress.delete(event.actorId);
        this.skidAt.delete(event.actorId);
      }
      if (event.type === 'hex') {
        const hex = getHex(event.hexId);
        const color = Number.parseInt(hex.accent.slice(1), 16) || 0xe879f9;
        this.effects.push({
          x: event.position.x,
          y: event.position.y - 28,
          life: 0.42,
          maxLife: 0.42,
          kind: 'hex',
          actorId: event.actorId,
          hexColor: color,
        });
      }
      if (event.type === 'ringout' && !this.reducedMotion) this.scene.cameras.main.shake(110, 0.002);
    }
    this.effects = this.effects.slice(-96);
  }

  draw(
    state: Readonly<MatchState> | null,
    alpha: number,
    seconds: number,
    localPoses?: ReadonlyMap<number, LocalRenderPose>,
  ): void {
    const g = this.effectsView;
    g.clear(); this.shadows.clear(); this.weaponMounts.clear();
    if (!state) {
      this.character('preview-2', this.previewLooks[2], this.previewFeet[2].x, this.previewFeet[2].y, 1, 1.85, 1, '', 0x82d5e3);
      this.character('preview-1', this.previewLooks[1], this.previewFeet[1].x, this.previewFeet[1].y, -1, 3.15, 1, '', 0xc4f56b);
      return;
    }
    const frozen = state.phase !== 'playing';
    if (!frozen) this.clock += Math.min(seconds, 0.1);
    for (let index = 0; index < state.actors.length; index++) {
      const actor = state.actors[index]!;
      const id = actor.config.id;
      if (actor.status !== 'alive') {
        this.views.get(id)?.rig?.setVisible(false);
        this.views.get(id)?.label.setVisible(false);
        this.wasAirborne.delete(id); this.landedAt.delete(id);
        continue;
      }
      // The locally predicted actor advances on its own 60 Hz clock, so it needs its own
      // interpolation fraction; everything else follows the snapshot alpha.
      const prediction = localPoses?.get(index);
      const actorAlpha = prediction?.alpha ?? alpha;
      const offset = prediction?.offset;
      const x = frozen
        ? actor.position.x + (offset?.x ?? 0)
        : Phaser.Math.Linear(actor.previous.x, actor.position.x, actorAlpha) + (offset?.x ?? 0);
      const y = frozen
        ? actor.position.y + (offset?.y ?? 0)
        : Phaser.Math.Linear(actor.previous.y, actor.position.y, actorAlpha) + (offset?.y ?? 0);
      if (!frozen) {
        if (actor.groundedOn === null) this.wasAirborne.add(id);
        else if (this.wasAirborne.delete(id)) this.landedAt.set(id, this.clock);
      }
      const hurtAge = this.clock - (this.hitAt.get(id) ?? -10);
      const landingAge = this.clock - (this.landedAt.get(id) ?? -10);
      const look = actor.config.appearance ?? presetAppearance('cowboy');
      let motion = this.humanoidMotions.get(id);
      if (!motion) { motion = new HumanoidMotion(); this.humanoidMotions.set(id, motion); }
      const victory = state.phase === 'finished' && state.result?.winner === id ? 1 : 0;
      const rigPose = motion.sample(actor, frozen ? 0 : seconds, hurtAge, landingAge, victory);
      const shadow = projectGroundShadow(x, y, state.config.map.platforms);
      this.character(id, look, x, y, actor.facing, 1,
        actor.protectionRemaining > 0 ? 0.78 : 1, actor.config.name, actor.config.color, rigPose, hurtAge < 0.12, shadow);
      if (!frozen) {
        const events = motion.lastEvents;
        if (events?.footstep) this.characterVfx.emitFootstep(x, y, actor.facing);
        if (events?.jumped) this.characterVfx.emitJump(x, y);
        if (events?.doubleJumped) this.characterVfx.emitDoubleJump(x, y);
        if (events?.landForce) this.characterVfx.emitLanding(x, y, events.landForce);
        if (events?.turned) this.characterVfx.emitSkid(x, y, -actor.facing);
        if (events?.skidding && this.clock - (this.skidAt.get(id) ?? -1) > 0.05) {
          this.skidAt.set(id, this.clock);
          this.characterVfx.emitSkid(x, y, actor.impulse.x >= 0 ? 1 : -1);
        }
        const reloadDuration = actor.weapon.definition.reloadTime ?? 1;
        const reloadProgress = actor.reloadRemaining > 0 ? Math.max(0, Math.min(1, 1 - actor.reloadRemaining / reloadDuration)) : 0;
        const prevReload = this.lastReloadProgress.get(id) ?? 0;
        if (prevReload < 0.18 && reloadProgress >= 0.18) {
          const mount = this.weaponMounts.get(id);
          this.characterVfx.emitMagazine(mount?.x ?? x, mount?.y ?? y - 34, actor.facing, actor.weapon.definition.id);
        }
        this.lastReloadProgress.set(id, reloadProgress);
      }
      if (actor.protectionRemaining > 0) {
        g.lineStyle(2, actor.config.color, 0.65);
        g.strokeEllipse(x, y - 40, 65, 98);
      }
      if ((actor.frenzyRemaining ?? 0) > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 14 + index);
        g.lineStyle(2.2, 0xfb923c, 0.45 + 0.4 * pulse);
        g.strokeEllipse(x, y - 34, 54 + pulse * 6, 80 + pulse * 6);
      }
      if (actor.clutchActive) {
        g.lineStyle(2.0, 0xeab308, 0.65);
        g.strokeEllipse(x, y - 6, 46, 13);
      }
      const knockSpeed = Math.abs(actor.impulse.x);
      if (knockSpeed >= 480) {
        const pushDir = actor.impulse.x >= 0 ? 1 : -1;
        const intensity = Math.min(1, (knockSpeed - 420) / 1100);
        const streak = 24 + intensity * 46;
        const streakColor = knockSpeed >= 1000 ? 0xff7b54 : 0xffd280;
        g.lineStyle(2.1, streakColor, 0.34 + intensity * 0.42);
        g.lineBetween(x - pushDir * 14, y - 34, x - pushDir * (14 + streak), y - 34);
        g.lineStyle(1.4, 0xfff3d1, 0.28 + intensity * 0.36);
        g.lineBetween(x - pushDir * 10, y - 46, x - pushDir * (10 + streak * 0.75), y - 46);
        g.lineBetween(x - pushDir * 10, y - 20, x - pushDir * (10 + streak * 0.72), y - 20);
      }
      if (actor.airdropping) {
        if (y < 32) {
          // 极高空屏外阶段：顶部阵营色落点指引箭头 + 垂线 + 剩余延迟跳双点（无降落伞）
          const ix = Phaser.Math.Clamp(x, 44, 1236);
          const iy = 94;
          const pulse = 0.5 + 0.5 * Math.sin(this.clock * 10 + index);
          g.lineStyle(1.4, actor.config.color, 0.22 + 0.18 * pulse);
          g.lineBetween(ix, iy + 8, ix, 640);
          g.fillStyle(actor.config.color, 0.92);
          g.fillTriangle(ix, iy + 9, ix - 8, iy - 3, ix + 8, iy - 3);
          g.lineStyle(1.5, 0xf2f8ea, 0.78);
          g.strokeTriangle(ix, iy + 9, ix - 8, iy - 3, ix + 8, iy - 3);
          for (let pip = 0; pip < 2; pip++) {
            const lit = pip < actor.jumpsRemaining;
            g.fillStyle(lit ? 0xc8ff68 : 0x2a3b3c, lit ? 0.95 : 0.6);
            g.fillCircle(ix + (pip === 0 ? -5 : 5), iy - 9, 2.2);
          }
        } else if (actor.verticalVelocity > 150) {
          // 入屏高速自由落体俯冲风痕
          const trail = Math.min(72, (actor.verticalVelocity - 100) * 0.11);
          g.lineStyle(2.2, actor.config.color, 0.35);
          g.lineBetween(x, y - 48 - trail, x, y - 46);
          g.lineStyle(1.4, 0xebf8ff, 0.52);
          g.lineBetween(x - 13, y - 34 - trail * 0.75, x - 13, y - 30);
          g.lineBetween(x + 13, y - 34 - trail * 0.75, x + 13, y - 30);
        }
      }
      if (actor.weapon.definition.tier === 'ultimate') {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 8 + index);
        const aura = actor.weapon.definition.id === 'cannon'
          ? 0xff4066
          : actor.weapon.definition.id === 'hellfire'
            ? 0xff3b1f
            : 0xffa834;
        g.lineStyle(2.2, aura, 0.28 + 0.32 * pulse);
        g.strokeEllipse(x, y - 34, 58 + pulse * 6, 86 + pulse * 6);
        g.fillStyle(aura, 0.06 + 0.05 * pulse);
        g.fillEllipse(x, y - 4, 48 + pulse * 8, 12);
        // Rotating spark orbiting the ultimate wielder.
        const orbit = this.clock * 5.2 + index * 2;
        g.fillStyle(0xfff0c2, 0.85);
        g.fillCircle(x + Math.cos(orbit) * 28, y - 36 + Math.sin(orbit) * 34, 2.2);
      }
    }
    for (const projectile of state.projectiles) {
      const x = frozen ? projectile.position.x : Phaser.Math.Linear(projectile.previous.x, projectile.position.x, alpha);
      const y = frozen ? projectile.position.y : Phaser.Math.Linear(projectile.previous.y, projectile.position.y, alpha);
      const speed = Math.hypot(projectile.velocity.x, projectile.velocity.y);
      const dx = speed > 1e-8 ? projectile.velocity.x / speed : projectile.direction;
      const dy = speed > 1e-8 ? projectile.velocity.y / speed : 0;
      const style = trailStyle(projectile.weaponId, speed);
      const family = getWeapon(projectile.weaponId).family ?? projectile.weaponId;
      // Never draw the trail behind the muzzle on the first frame after firing.
      const origin = projectile.origin ?? projectile.position;
      const travel = Math.hypot(x - origin.x, y - origin.y);
      let visualTravel = travel;
      const owner = state.actors.find((entry) => entry.config.id === projectile.owner);
      const mount = this.weaponMounts.get(projectile.owner);
      if (
        owner && owner.status === 'alive' && mount
        && owner.facing === projectile.direction
        && owner.weapon.definition.id === projectile.weaponId
        && travel < 96
      ) {
        const tip = mountedWeaponMuzzle(mount, projectile.weaponId, owner.facing);
        if ((tip.x - origin.x) * projectile.direction > 0) {
          const pastTip = (x - tip.x) * projectile.direction;
          if (pastTip < 0) continue;
          visualTravel = Math.min(travel, pastTip / Math.max(0.25, Math.abs(dx)));
        }
      }
      const back = Math.min(style.length, visualTravel);
      if (family === 'rocket' || family === 'hellfire') {
        const isHellfire = family === 'hellfire';
        const px = -dy;
        const py = dx;
        const scale = isHellfire ? 1.28 : Math.max(0.95, Math.min(1.25, (getWeapon(projectile.weaponId).explosion?.centerImpulse ?? 1850) / 1900));
        const plume = Math.min(isHellfire ? 42 : 30, back);
        g.lineStyle(style.glowWidth * (isHellfire ? 1.35 : 1.15), isHellfire ? 0xff2214 : 0xff5a22, style.glowAlpha * 1.25);
        g.lineBetween(x - dx * plume, y - dy * plume, x - dx * 4, y - dy * 4);
        g.lineStyle(style.width * 1.15, isHellfire ? 0xff9a38 : 0xffc65c, 0.96);
        g.lineBetween(x - dx * Math.min(isHellfire ? 26 : 18, back), y - dy * Math.min(isHellfire ? 26 : 18, back), x - dx * 3, y - dy * 3);
        // Tail stabilizer fins
        g.lineStyle(2.1, isHellfire ? 0x2a141a : 0x3b484f, 1);
        g.lineBetween(x - dx * 6 * scale + px * 4.8 * scale, y - dy * 6 * scale + py * 4.8 * scale, x - dx * 2, y - dy * 2);
        g.lineBetween(x - dx * 6 * scale - px * 4.8 * scale, y - dy * 6 * scale - py * 4.8 * scale, x - dx * 2, y - dy * 2);
        // Warhead body + pointed nose cone
        g.fillStyle(isHellfire ? 0x42141a : 0x4c5d42, 1);
        g.fillTriangle(
          x + dx * 10 * scale, y + dy * 10 * scale,
          x - dx * 3 * scale + px * 3.8 * scale, y - dy * 3 * scale + py * 3.8 * scale,
          x - dx * 3 * scale - px * 3.8 * scale, y - dy * 3 * scale - py * 3.8 * scale,
        );
        g.lineStyle(1.6, isHellfire ? 0xff3b1f : 0xf2c94c, 1);
        g.lineBetween(x + dx * 2 * scale + px * 2.5 * scale, y + dy * 2 * scale + py * 2.5 * scale, x + dx * 2 * scale - px * 2.5 * scale, y + dy * 2 * scale - py * 2.5 * scale);
        g.fillStyle(isHellfire ? 0xffd27d : 0xfff1c4, 1).fillCircle(x + dx * 8.5 * scale, y + dy * 8.5 * scale, 1.8 * scale);
        if (isHellfire) {
          // Homing seeker energy ring & swirling ember trail around the hellfire missile.
          const spin = this.clock * 16 + projectile.id;
          g.lineStyle(1.6, 0xff4b2b, 0.78);
          g.strokeCircle(x, y, 9 + Math.sin(spin) * 2);
          g.fillStyle(0xffc966, 0.9);
          g.fillCircle(x - dx * 14 + px * Math.sin(spin) * 5, y - dy * 14 + py * Math.sin(spin) * 5, 2.2);
          g.fillStyle(0xff3824, 0.85);
          g.fillCircle(x - dx * 22 - px * Math.cos(spin) * 6, y - dy * 22 - py * Math.cos(spin) * 6, 1.9);
        }
        continue;
      }
      g.lineStyle(style.glowWidth, style.glow, style.glowAlpha);
      g.lineBetween(x - dx * back, y - dy * back, x + dx * 3, y + dy * 3);
      g.lineStyle(style.width, style.color, 1);
      g.lineBetween(x - dx * back * 0.72, y - dy * back * 0.72, x + dx * 4, y + dy * 4);
      // Bullet nose head scales with round thickness so heavier rounds visibly look larger.
      if (style.width >= 2.2) {
        g.fillStyle(style.color, 0.96).fillCircle(x + dx * 3, y + dy * 3, Math.min(5.5, style.width * 0.58));
      }
      if (family === 'gatling') {
        const spark = Math.sin(this.clock * 32 + projectile.id) * 3.5;
        g.fillStyle(0xffc857, 0.85).fillCircle(x - dx * Math.min(10, back) - dy * spark, y - dy * Math.min(10, back) + dx * spark, 1.6);
      }
      if (family === 'cannon') {
        // High-energy railgun sonic shock rings trailing the hypervelocity slug.
        const px = -dy;
        const py = dx;
        for (const offset of [10, 26, 44]) {
          if (back < offset) continue;
          const rx = x - dx * offset;
          const ry = y - dy * offset;
          const half = offset === 10 ? 9 : offset === 26 ? 13 : 16;
          g.lineStyle(2.0, 0xff5a7c, offset === 10 ? 0.9 : offset === 26 ? 0.6 : 0.35);
          g.lineBetween(rx + px * half, ry + py * half, rx - px * half, ry - py * half);
        }
      }
    }
    for (const effect of this.effects) {
      if ((effect.kind === 'shot' || effect.kind === 'tracer') && !effect.placed) {
        const actor = state.actors.find((entry) => entry.config.id === effect.actorId);
        if (actor) effect.facing = actor.facing;
        const mount = effect.actorId ? this.weaponMounts.get(effect.actorId) : undefined;
        if (mount && actor && actor.weapon.definition.id === (effect.weaponId ?? 'pistol')) {
          Object.assign(effect, mountedWeaponMuzzle(mount, effect.weaponId ?? 'pistol', actor.facing));
        }
        if (effect.kind === 'shot' && !frozen && actor) {
          this.characterVfx.emitShellCasing(
            mount?.x ?? effect.x,
            mount?.y ?? effect.y,
            actor.facing,
            effect.weaponId ?? 'pistol',
          );
        }
        if (effect.kind === 'tracer') {
          effect.endX = this.resolveTracerEndX(state, effect);
        }
        effect.placed = true;
      }
      if (effect.kind === 'hit' && !effect.placed) {
        const actor = state.actors.find((entry) => entry.config.id === effect.actorId);
        effect.dirX = actor && Math.abs(actor.impulse.x) > 1 ? (actor.impulse.x >= 0 ? 1 : -1) : 1;
        effect.placed = true;
      }
      if (!frozen) effect.life -= seconds;
      const maxLife = effect.maxLife ?? 0.2;
      const opacity = Math.max(0, effect.life / maxLife);
      if (effect.kind === 'tracer') {
        this.drawTracer(g, effect, opacity);
        continue;
      }
      if (effect.kind === 'hex') {
        const hexColor = effect.hexColor ?? 0xe879f9;
        const r = (1 - opacity) * 44 + 14;
        g.lineStyle(2.6, hexColor, opacity);
        g.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i - Math.PI / 6;
          const px = effect.x + Math.cos(a) * r;
          const py = effect.y + Math.sin(a) * r;
          if (i === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath();
        g.strokePath();
        g.lineStyle(1.4, 0xffffff, opacity * 0.7);
        g.strokeCircle(effect.x, effect.y, r * 0.65);
        continue;
      }
      const radius = (1 - opacity) * (effect.kind === 'respawn' ? 45 : 22) + 3;
      g.lineStyle(2, effect.kind === 'hit' ? 0xffb595 : 0xffe7a3, opacity);
      if (effect.kind === 'shot') this.drawMuzzle(g, effect, opacity, radius);
      else if (effect.kind === 'hit') {
        g.strokeCircle(effect.x, effect.y, radius);
        const dir = effect.dirX ?? 1;
        const reach = (1 - opacity) * 26 + 8;
        g.lineStyle(2.1, 0xfff1c9, opacity * 0.95);
        for (const spreadY of [-0.55, -0.18, 0.22, 0.58]) {
          g.lineBetween(
            effect.x + dir * (reach * 0.35),
            effect.y + spreadY * reach * 0.35,
            effect.x + dir * reach,
            effect.y + spreadY * reach,
          );
        }
      } else g.strokeCircle(effect.x, effect.y, radius);
    }
    this.effects = this.effects.filter((effect) => effect.life > 0);
    this.characterVfx.step(frozen ? 0 : seconds, state.config.map.platforms);
    this.characterVfx.renderPhaser(g);
  }

  private resolveTracerEndX(state: Readonly<MatchState>, effect: Effect): number {
    const dir = effect.facing ?? 1;
    const weapon = getWeapon(effect.weaponId ?? 'sniper');
    let bestDist = Math.min(weapon.range, state.config.map.width);
    for (const platform of state.config.map.platforms) {
      if (platform.kind !== 'solid') continue;
      if (effect.y < platform.y || effect.y > platform.y + platform.height) continue;
      const edgeX = dir > 0 ? platform.x : platform.x + platform.width;
      const dist = (edgeX - effect.x) * dir;
      if (dist > 0 && dist < bestDist) bestDist = dist;
    }
    const halfW = ACTOR_WIDTH / 2;
    for (const actor of state.actors) {
      if (actor.status !== 'alive' || actor.config.id === effect.actorId) continue;
      const top = actor.position.y - ACTOR_HEIGHT - SNIPER_HITBOX_VERTICAL_PAD;
      const bottom = actor.position.y + SNIPER_HITBOX_VERTICAL_PAD;
      if (effect.y < top || effect.y > bottom) continue;
      const edgeX = dir > 0 ? actor.position.x - halfW : actor.position.x + halfW;
      const dist = (edgeX - effect.x) * dir;
      if (dist > -ACTOR_WIDTH && dist < bestDist) bestDist = Math.max(24, dist);
    }
    return effect.x + dir * bestDist;
  }

  private drawTracer(g: Phaser.GameObjects.Graphics, effect: Effect, opacity: number): void {
    const endX = effect.endX ?? effect.x;
    if (Math.abs(endX - effect.x) < 4) return;
    const isCannon = effect.weaponId === 'cannon';
    const glowColor = isCannon ? 0xff4066 : 0xffd26a;
    const coreColor = isCannon ? 0xffdce4 : 0xfff8dc;
    g.lineStyle(isCannon ? 9 : 4.5, glowColor, opacity * (isCannon ? 0.42 : 0.28));
    g.lineBetween(effect.x, effect.y, endX, effect.y);
    g.lineStyle(isCannon ? 3.2 : 1.7, coreColor, opacity * 0.92);
    g.lineBetween(effect.x, effect.y, endX, effect.y);
  }

  private drawMuzzle(g: Phaser.GameObjects.Graphics, effect: Effect, opacity: number, radius: number): void {
    const weapon = getWeapon(effect.weaponId ?? 'pistol');
    const family = weapon.family ?? effect.weaponId ?? 'pistol';
    // Heavier guns get a visibly larger flash; shotgun is wider but short-lived.
    const flashBoost = family === 'shotgun'
      ? 1.2
      : Math.max(0.85, Math.min(1.8, Math.sqrt(weaponBurstImpulse(weapon) / 500)));
    radius *= flashBoost;
    const color = effect.weaponId === 'cannon'
      ? 0xff5a7c
      : effect.weaponId === 'hellfire'
        ? 0xff3b1f
        : family === 'rocket'
          ? 0xffc45c
          : 0xffe7a3;
    const dir = effect.facing ?? 1;
    g.lineStyle(2, color, opacity);
    if (family === 'shotgun') {
      for (let i = -2; i <= 2; i++) g.lineBetween(effect.x, effect.y, effect.x + dir * radius * 1.3, effect.y + i * radius * 0.3);
      return;
    }
    if (family === 'sniper') {
      g.lineBetween(effect.x - dir * radius * 2, effect.y, effect.x + dir * radius * 1.6, effect.y);
      g.lineStyle(1, color, opacity * 0.6);
      g.lineBetween(effect.x, effect.y - radius * 0.5, effect.x + dir * radius, effect.y + radius * 0.4);
      return;
    }
    if (family === 'rocket') {
      g.lineStyle(3, 0xffb84f, opacity * 0.8);
      g.strokeCircle(effect.x - dir * radius * 0.5, effect.y + radius * 0.4, radius * 0.8);
      g.lineBetween(effect.x - dir * radius * 1.8, effect.y + radius * 0.7, effect.x - dir * radius * 0.2, effect.y);
      return;
    }
    if (family === 'gatling' || family === 'cannon' || family === 'hellfire') {
      g.lineStyle(3.2, color, opacity);
      g.strokeCircle(effect.x, effect.y, radius * 1.2);
      g.lineStyle(1.8, 0xfff3d1, opacity * 0.85);
      g.strokeCircle(effect.x, effect.y, radius * 0.65);
      const rays = family === 'cannon' ? 8 : 6;
      for (let i = 0; i < rays; i++) {
        const angle = i * (Math.PI * 2 / rays);
        g.lineBetween(effect.x, effect.y, effect.x + Math.cos(angle) * radius * 2.0, effect.y + Math.sin(angle) * radius * 2.0);
      }
      return;
    }
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2 + 0.3;
      g.lineBetween(effect.x + Math.cos(angle) * 3, effect.y + Math.sin(angle) * 3,
        effect.x + Math.cos(angle) * radius, effect.y + Math.sin(angle) * radius);
    }
  }

  private character(
    id: string,
    look: CharacterAppearance,
    x: number,
    y: number,
    facing: -1 | 1,
    scale: number,
    alpha: number,
    name: string,
    identity: number,
    rigPose?: HumanoidPose,
    hurt = false,
    shadow?: GroundShadow | null,
  ): void {
    let view = this.views.get(id);
    if (!view) {
      view = {
        label: this.scene.add.text(0, 0, '', { fontFamily: 'Segoe UI, Microsoft YaHei, sans-serif', fontSize: '13px', fontStyle: 'bold', stroke: '#14202a', strokeThickness: 4 }).setOrigin(0.5, 1).setDepth(8),
      };
      this.views.set(id, view);
    }
    const key = humanoidArtKey(look);
    if (view.rig?.key !== key) {
      view.rig?.destroy(); view.rig = new HumanoidView(this.scene, look);
      this.ownedTextures.add(key); this.appearanceKeys.add(key);
    }
    const mount = view.rig!.draw(x, y, facing, scale, rigPose ?? previewHumanoidPose({}, look), alpha, rigPose === undefined, hurt);
    if (rigPose) this.weaponMounts.set(id, mount);
    if (shadow !== null) {
      const sy = shadow ? shadow.y + 3 : y + 3;
      const sw = (shadow ? shadow.widthScale : 1) * (rigPose?.rootScale?.x ?? 1);
      const sa = (shadow ? shadow.alphaScale : 1) * alpha;
      this.shadows.fillStyle(0x091723, 0.32 * sa);
      this.shadows.fillEllipse(x, sy, 44 * scale * sw, 8 * scale * (0.7 + 0.3 * sw));
    }
    const offscreen = x < 22 || x > 1258 || y < 85 || y > 710;
    const direction = x < 22 ? '←' : x > 1258 ? '→' : y < 85 ? '↑' : '↓';
    view.label.setVisible(Boolean(name)).setColor(colorCss(identity)).setPosition(Phaser.Math.Clamp(x, 44, 1236), Phaser.Math.Clamp(y - 92, 110, 674))
      .setText(offscreen ? `${direction} ${name}` : name);
    this.trimAtlases();
  }

  private trimAtlases(): void {
    if (this.appearanceKeys.size <= 8) return;
    const active = new Set([...this.views.values()].map((view) => view.rig?.key));
    for (const key of this.appearanceKeys) {
      if (active.has(key)) continue;
      this.scene.textures.remove(key); this.appearanceKeys.delete(key); this.ownedTextures.delete(key);
      if (this.appearanceKeys.size <= 8) break;
    }
  }

  destroy(): void {
    this.reset(); this.background.destroy(); this.shadows.destroy(); this.effectsView.destroy();
    for (const key of this.ownedTextures) this.scene.textures.remove(key);
    this.ownedTextures.clear(); this.appearanceKeys.clear();
  }
}
