import type { LocalRenderPose } from '../net/MatchSource';
import Phaser from 'phaser';
import { presetAppearance } from '../content/appearances';
import { TRAINING_ARENA } from '../content/maps';
import { getWeapon, weaponBurstImpulse } from '../content/weapons';
import type { BattleEvent, CharacterAppearance, HumanSlot, MapDefinition, MatchState, Vec2, WeaponId } from '../game/core/types';
import { colorCss } from './CharacterArt';
import { paintWorld } from './WorldArt';
import { humanoidArtKey } from './characters/HumanoidArt';
import { HumanoidMotion, mountedWeaponMuzzle, previewHumanoidPose } from './characters/HumanoidRig';
import type { HumanoidPose, WeaponMount } from './characters/HumanoidRig';
import { HumanoidView } from './characters/HumanoidView';

interface Effect extends Vec2 { life: number; kind: 'hit' | 'shot' | 'respawn'; weaponId?: WeaponId; actorId?: string; facing?: -1 | 1; placed?: boolean }
interface CharacterView { rig?: HumanoidView; label: Phaser.GameObjects.Text }

interface TrailStyle { width: number; length: number; color: number; glow: number; glowWidth: number; glowAlpha: number }

const TRAIL_STYLES: Record<string, TrailStyle> = {
  pistol: { width: 1.5, length: 7, color: 0xfff1c4, glow: 0xffcf78, glowWidth: 4, glowAlpha: 0.13 },
  smg: { width: 1.8, length: 9, color: 0xffe39a, glow: 0xffc45c, glowWidth: 5, glowAlpha: 0.15 },
  rifle: { width: 2.4, length: 15, color: 0xffc766, glow: 0xff9a3d, glowWidth: 7, glowAlpha: 0.18 },
  shotgun: { width: 1.7, length: 8, color: 0xffb56d, glow: 0xff7d3d, glowWidth: 5, glowAlpha: 0.16 },
  sniper: { width: 3.2, length: 28, color: 0xd8f6ff, glow: 0x8fd9ff, glowWidth: 9, glowAlpha: 0.2 },
  rocket: { width: 2.4, length: 18, color: 0xffd28a, glow: 0xff6a2d, glowWidth: 10, glowAlpha: 0.2 },
  gatling: { width: 2.6, length: 18, color: 0xffe48f, glow: 0xff9d2e, glowWidth: 8, glowAlpha: 0.22 },
  cannon: { width: 5.4, length: 48, color: 0xfff6f4, glow: 0xff4666, glowWidth: 15, glowAlpha: 0.3 },
};

function trailStyle(id: WeaponId, speed: number): TrailStyle {
  const weapon = getWeapon(id);
  const family = weapon.family ?? id;
  const base = TRAIL_STYLES[family] ?? TRAIL_STYLES.rifle!;
  // Bigger single-shot guns get a slightly heavier tracer; shotgun pellets stay small.
  const boost = family === 'shotgun'
    ? 1
    : Math.max(0.8, Math.min(1.6, Math.sqrt(weaponBurstImpulse(weapon) / 500)));
  // Faster rounds read as longer, tighter streaks; a 720 px/s rocket stays stubby.
  const pace = Math.max(0.65, Math.min(1.55, speed / 1800));
  return {
    ...base,
    width: base.width * boost * (0.9 + pace * 0.15),
    length: base.length * boost * (0.6 + pace * 0.6),
    glowWidth: base.glowWidth * boost * (0.85 + pace * 0.2),
  };
}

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
    this.hitAt.clear(); this.landedAt.clear(); this.wasAirborne.clear(); this.clock = 0;
    for (const view of this.views.values()) { view.rig?.destroy(); view.label.destroy(); }
    this.humanoidMotions.clear(); this.weaponMounts.clear();
    this.views.clear(); this.shadows.clear(); this.effectsView.clear();
    this.scene.cameras.main.resetFX();
    this.trimAtlases();
  }

  handle(events: readonly BattleEvent[]): void {
    for (const event of events) {
      if (event.type === 'hit' || event.type === 'shot' || event.type === 'respawn') {
        this.effects.push({ ...event.position, life: 0.2, kind: event.type, ...(event.type === 'shot' ? { weaponId: event.weaponId, actorId: event.actorId } : {}) });
      }
      if (event.type === 'hit') this.hitAt.set(event.actorId, this.clock);
      if (event.type === 'respawn') { this.wasAirborne.delete(event.actorId); this.landedAt.delete(event.actorId); this.hitAt.delete(event.actorId); this.humanoidMotions.delete(event.actorId); }
      if (event.type === 'ringout' && !this.reducedMotion) this.scene.cameras.main.shake(110, 0.002);
    }
    this.effects = this.effects.slice(-40);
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
      const rigPose = motion.sample(actor, frozen ? 0 : seconds, hurtAge, landingAge);
      this.character(id, look, x, y, actor.facing, 1,
        actor.protectionRemaining > 0 ? 0.78 : 1, actor.config.name, actor.config.color, rigPose, hurtAge < 0.12);
      if (actor.protectionRemaining > 0) {
        g.lineStyle(2, actor.config.color, 0.65);
        g.strokeEllipse(x, y - 40, 65, 98);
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
      if (family === 'rocket') {
        // Sculpted warhead silhouette with stabilizing tail fins and layered exhaust plume.
        const px = -dy;
        const py = dx;
        g.lineStyle(style.glowWidth * 1.15, 0xff5a22, style.glowAlpha * 1.15);
        g.lineBetween(x - dx * Math.min(28, back), y - dy * Math.min(28, back), x - dx * 4, y - dy * 4);
        g.lineStyle(style.width * 1.15, 0xffc65c, 0.95);
        g.lineBetween(x - dx * Math.min(18, back), y - dy * Math.min(18, back), x - dx * 3, y - dy * 3);
        // Tail stabilizer fins
        g.lineStyle(2, 0x3b484f, 1);
        g.lineBetween(x - dx * 6 + px * 4.5, y - dy * 6 + py * 4.5, x - dx * 2, y - dy * 2);
        g.lineBetween(x - dx * 6 - px * 4.5, y - dy * 6 - py * 4.5, x - dx * 2, y - dy * 2);
        // Warhead body + pointed nose cone
        g.fillStyle(0x4c5d42, 1);
        g.fillTriangle(
          x + dx * 10, y + dy * 10,
          x - dx * 3 + px * 3.8, y - dy * 3 + py * 3.8,
          x - dx * 3 - px * 3.8, y - dy * 3 - py * 3.8,
        );
        g.lineStyle(1.4, 0xf2c94c, 1);
        g.lineBetween(x + dx * 2 + px * 2.4, y + dy * 2 + py * 2.4, x + dx * 2 - px * 2.4, y + dy * 2 - py * 2.4);
        g.fillStyle(0xfff1c4, 1).fillCircle(x + dx * 8.5, y + dy * 8.5, 1.5);
        continue;
      }
      g.lineStyle(style.glowWidth, style.glow, style.glowAlpha);
      g.lineBetween(x - dx * back, y - dy * back, x + dx * 3, y + dy * 3);
      g.lineStyle(style.width, style.color, 1);
      g.lineBetween(x - dx * back * 0.72, y - dy * back * 0.72, x + dx * 4, y + dy * 4);
      if (family === 'cannon') {
        // High-energy railgun sonic shock rings trailing the hypervelocity slug.
        const px = -dy;
        const py = dx;
        for (const offset of [10, 24]) {
          if (back < offset) continue;
          const rx = x - dx * offset;
          const ry = y - dy * offset;
          const half = offset === 10 ? 7.5 : 10.5;
          g.lineStyle(1.6, 0xff6b84, offset === 10 ? 0.8 : 0.45);
          g.lineBetween(rx + px * half, ry + py * half, rx - px * half, ry - py * half);
        }
      }
    }
    for (const effect of this.effects) {
      if (effect.kind === 'shot' && !effect.placed) {
        const actor = state.actors.find((entry) => entry.config.id === effect.actorId);
        if (actor) effect.facing = actor.facing;
        const mount = effect.actorId ? this.weaponMounts.get(effect.actorId) : undefined;
        if (mount && actor && actor.weapon.definition.id === (effect.weaponId ?? 'pistol')) {
          Object.assign(effect, mountedWeaponMuzzle(mount, effect.weaponId ?? 'pistol', actor.facing));
        }
        effect.placed = true;
      }
      if (!frozen) effect.life -= seconds;
      const opacity = Math.max(0, effect.life / 0.2);
      const radius = (1 - opacity) * (effect.kind === 'respawn' ? 45 : 20) + 3;
      g.lineStyle(2, effect.kind === 'hit' ? 0xffb595 : 0xffe7a3, opacity);
      if (effect.kind === 'shot') this.drawMuzzle(g, effect, opacity, radius);
      else g.strokeCircle(effect.x, effect.y, radius);
    }
    this.effects = this.effects.filter((effect) => effect.life > 0);
  }

  private drawMuzzle(g: Phaser.GameObjects.Graphics, effect: Effect, opacity: number, radius: number): void {
    const weapon = getWeapon(effect.weaponId ?? 'pistol');
    const family = weapon.family ?? effect.weaponId ?? 'pistol';
    // Heavier guns get a visibly larger flash; shotgun is wider but short-lived.
    const flashBoost = family === 'shotgun'
      ? 1.2
      : Math.max(0.85, Math.min(1.8, Math.sqrt(weaponBurstImpulse(weapon) / 500)));
    radius *= flashBoost;
    const color = effect.weaponId === 'cannon' ? 0xff7d8f : family === 'rocket' ? 0xffc45c : 0xffe7a3;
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
    if (family === 'gatling' || family === 'cannon') {
      g.lineStyle(3, color, opacity);
      g.strokeCircle(effect.x, effect.y, radius * 1.1);
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3;
        g.lineBetween(effect.x, effect.y, effect.x + Math.cos(angle) * radius * 1.8, effect.y + Math.sin(angle) * radius * 1.8);
      }
      return;
    }
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2 + 0.3;
      g.lineBetween(effect.x + Math.cos(angle) * 3, effect.y + Math.sin(angle) * 3,
        effect.x + Math.cos(angle) * radius, effect.y + Math.sin(angle) * radius);
    }
  }

  private character(id: string, look: CharacterAppearance, x: number, y: number, facing: -1 | 1, scale: number, alpha: number, name: string, identity: number, rigPose?: HumanoidPose, hurt = false): void {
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
    this.shadows.fillStyle(0x091723, 0.3 * alpha);
    this.shadows.fillEllipse(x, y + 3, 44 * scale, 8 * scale);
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
