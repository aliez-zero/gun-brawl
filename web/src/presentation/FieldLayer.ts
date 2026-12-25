import Phaser from 'phaser';
import { getWeapon } from '../content/weapons';
import { BOMB } from '../game/core/constants';
import type { BattleEvent, MatchState, WeaponId } from '../game/core/types';
import { BOMB_ART, bombArtKey, createBombArtCanvas } from './BombArt';
import { createWeaponIconCanvas, weaponAccentColor, weaponIconKey } from './WeaponArt';

const accentOf = (id: WeaponId): number => Number.parseInt(weaponAccentColor(id).slice(1), 16);

interface Burst {
  x: number;
  y: number;
  radius: number;
  age: number;
  source: 'bomb' | 'rocket' | 'hex';
  seed: number;
}

/**
 * T10 field layer for boxes, detailed rotating grenades, and layered explosions.
 * Lives outside ArenaRenderer so map rendering stays cleanly separated.
 */
export class FieldLayer {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly fxGraphics: Phaser.GameObjects.Graphics;
  private readonly icons = new Map<number, Phaser.GameObjects.Image>();
  private readonly bombSprites = new Map<number, Phaser.GameObjects.Image>();
  private readonly bombAngles = new Map<number, number>();
  private readonly ownedTextures = new Set<string>();
  private bursts: Burst[] = [];
  private clock = 0;

  constructor(private readonly scene: Phaser.Scene) {
    this.graphics = scene.add.graphics().setDepth(4.1);
    this.fxGraphics = scene.add.graphics().setDepth(4.35);
  }

  handle(events: readonly BattleEvent[]): void {
    for (const event of events) {
      if (event.type === 'explosion') {
        this.bursts.push({
          x: event.position.x,
          y: event.position.y,
          radius: event.radius,
          age: 0,
          source: event.source,
          seed: Math.abs(Math.sin(event.position.x * 12.9898 + event.position.y * 78.233)) * 100,
        });
      }
    }
  }

  draw(state: Readonly<MatchState> | null, alpha: number, dt: number): void {
    this.clock += dt;
    this.graphics.clear();
    this.fxGraphics.clear();
    if (!state) {
      for (const icon of this.icons.values()) icon.setVisible(false);
      for (const sprite of this.bombSprites.values()) sprite.setVisible(false);
      this.bombAngles.clear();
      this.bursts = [];
      return;
    }
    const interpolate = state.phase === 'playing';
    const visibleIcons = new Set<number>();
    for (const drop of state.drops) {
      const accent = accentOf(drop.weaponId);
      const x = drop.position.x;
      if (drop.state === 'incoming') {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 10);
        this.graphics.lineStyle(2, accent, 0.35 + pulse * 0.4);
        this.graphics.lineBetween(x, drop.position.y - 78, x, drop.position.y - 8);
        this.graphics.lineStyle(2, accent, 0.8);
        this.graphics.strokeCircle(x, drop.position.y - 8, 12 + pulse * 5);
        this.graphics.fillStyle(accent, 0.22 + pulse * 0.18);
        this.graphics.fillCircle(x, drop.position.y - 8, 8);
        continue;
      }

      visibleIcons.add(drop.id);
      const bob = Math.sin(this.clock * 3 + drop.id) * 1.8;
      const y = drop.position.y - 20 + bob;
      const alphaBox = drop.warning ? 0.55 + 0.45 * Math.sin(this.clock * 14) : 1;
      const isUltimate = getWeapon(drop.weaponId).tier === 'ultimate';
      if (isUltimate) {
        const beacon = 0.5 + 0.5 * Math.sin(this.clock * 7 + drop.id);
        this.graphics.fillStyle(accent, (0.09 + 0.08 * beacon) * alphaBox);
        this.graphics.fillRect(x - 16, y - 92, 32, 82);
        this.graphics.lineStyle(2, accent, (0.35 + 0.4 * beacon) * alphaBox);
        this.graphics.strokeRoundedRect(x - 29, y - 22, 58, 44, 8);
      }
      this.graphics.fillStyle(0x101a21, 0.92 * alphaBox);
      this.graphics.lineStyle(3, accent, alphaBox);
      this.graphics.fillRoundedRect(x - 25, y - 18, 50, 36, 6);
      this.graphics.strokeRoundedRect(x - 25, y - 18, 50, 36, 6);
      this.graphics.fillStyle(accent, 0.26 * alphaBox);
      this.graphics.fillRoundedRect(x - 21, y - 14, 42, 9, 3);
      this.graphics.fillStyle(0xe8eef2, 0.1 * alphaBox);
      this.graphics.fillCircle(x, y + 2, 15);
      this.graphics.lineStyle(1, 0xe8eef2, 0.5 * alphaBox);
      this.graphics.lineBetween(x - 21, y + 13, x + 21, y + 13);
      for (const side of [-1, 1]) {
        this.graphics.fillStyle(accent, 0.9 * alphaBox);
        this.graphics.fillCircle(x + side * 19, y - 12, 1.8);
        this.graphics.fillCircle(x + side * 19, y + 12, 1.8);
      }

      let icon = this.icons.get(drop.id);
      if (!icon) {
        icon = this.scene.add.image(x, y, this.ensureTexture(drop.weaponId)).setDepth(4.2).setScale(0.32);
        this.icons.set(drop.id, icon);
      }
      icon.setTexture(this.ensureTexture(drop.weaponId)).setPosition(x, y + 2).setAlpha(alphaBox).setVisible(true);
    }
    for (const [id, icon] of this.icons) if (!visibleIcons.has(id)) icon.setVisible(false);

    const visibleBombs = new Set<number>();
    const normalKey = this.ensureBombTexture(false);
    const urgentKey = this.ensureBombTexture(true);

    for (const bomb of state.bombs) {
      visibleBombs.add(bomb.id);
      const x = interpolate ? Phaser.Math.Linear(bomb.previous.x, bomb.position.x, alpha) : bomb.position.x;
      const y = interpolate ? Phaser.Math.Linear(bomb.previous.y, bomb.position.y, alpha) : bomb.position.y;
      const ratio = Phaser.Math.Clamp(bomb.fuseRemaining / Math.max(0.01, BOMB.fuse), 0, 1);
      const urgent = bomb.fuseRemaining < 0.55;
      const critical = bomb.fuseRemaining < 0.28;
      const pulseSpeed = critical ? 36 : urgent ? 22 : 12;
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * pulseSpeed + bomb.id);

      // Integrate natural spin from horizontal travel speed while playing.
      let angle = this.bombAngles.get(bomb.id) ?? 0;
      if (interpolate) {
        const spin = Math.abs(bomb.velocity.x) > 12 ? bomb.velocity.x * 0.022 : 0;
        angle += spin * dt;
        this.bombAngles.set(bomb.id, angle);
      }

      // Subtle blast-radius warning halo during the final 0.65 s so the 215 px threat reads clearly.
      if (bomb.fuseRemaining < 0.65) {
        const warnT = 1 - bomb.fuseRemaining / 0.65;
        const ringColor = critical ? 0xff4c4c : 0xffaa44;
        this.graphics.lineStyle(1.5, ringColor, (0.14 + 0.22 * pulse) * warnT);
        this.graphics.strokeCircle(x, y, BOMB.radius * (0.28 + 0.72 * warnT));
        this.graphics.fillStyle(ringColor, 0.04 * warnT);
        this.graphics.fillCircle(x, y, BOMB.radius * 0.45 * warnT);
      }

      // 高速下坠炸弹的速降流线与尾迹（直观体现空投炸弹极速砸下）
      if (bomb.velocity.y > 400) {
        const streakLen = Math.min(58, (bomb.velocity.y - 320) * 0.045);
        const speedMag = Math.hypot(bomb.velocity.x, bomb.velocity.y) || 1;
        const ux = bomb.velocity.x / speedMag;
        const uy = bomb.velocity.y / speedMag;
        this.fxGraphics.lineStyle(3.4, 0xffaa44, 0.32);
        this.fxGraphics.lineBetween(x - ux * streakLen, y - uy * streakLen, x, y);
        this.fxGraphics.lineStyle(1.6, 0xfff0b8, 0.72);
        this.fxGraphics.lineBetween(x - ux * streakLen * 0.72, y - uy * streakLen * 0.72, x, y);
        for (const side of [-7, 7]) {
          this.fxGraphics.lineStyle(1.2, 0xdff4ff, 0.45);
          this.fxGraphics.lineBetween(
            x + side - ux * streakLen * 0.85,
            y - uy * streakLen * 0.85,
            x + side - ux * 6,
            y - uy * 6,
          );
        }
      }

      // Ground contact shadow + outer countdown progress ring around the grenade body
      this.graphics.fillStyle(0x060c11, 0.34);
      this.graphics.fillEllipse(x, y + 13, 24, 6.5);

      const ringRadius = 15.5 + (critical ? pulse * 2.2 : 0);
      const ringColor = critical ? 0xff4646 : urgent ? 0xff8d3b : 0xf6cf56;
      this.graphics.lineStyle(2.2, 0x0b1319, 0.55);
      this.graphics.strokeCircle(x, y, ringRadius);
      this.graphics.lineStyle(2.4, ringColor, 0.85 + 0.15 * pulse);
      this.graphics.beginPath();
      this.graphics.arc(x, y, ringRadius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio, false);
      this.graphics.strokePath();

      // Detailed 3x supersampled grenade sprite
      let sprite = this.bombSprites.get(bomb.id);
      if (!sprite) {
        sprite = this.scene.add.image(x, y, normalKey)
          .setOrigin(BOMB_ART.centerX / BOMB_ART.width, BOMB_ART.centerY / BOMB_ART.height)
          .setDepth(4.28);
        this.bombSprites.set(bomb.id, sprite);
      }
      const scalePulse = critical ? 1 + 0.08 * pulse : 1;
      sprite
        .setTexture(urgent && pulse > 0.45 ? urgentKey : normalKey)
        .setPosition(x, y)
        .setRotation(angle)
        .setScale(BOMB_ART.displayScale * scalePulse)
        .setVisible(true);

      // Live fuse burning sparks aligned to the rotated fuse tip
      const scaleWorld = BOMB_ART.displayScale * 3;
      const fx = BOMB_ART.fuseTipX * scaleWorld;
      const fy = BOMB_ART.fuseTipY * scaleWorld;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const tipX = x + fx * cos - fy * sin;
      const tipY = y + fx * sin + fy * cos;

      const sparkSize = (critical ? 6.5 : urgent ? 5.0 : 3.8) + pulse * 2.2;
      this.fxGraphics.fillStyle(0xff9933, 0.35 + 0.25 * pulse);
      this.fxGraphics.fillCircle(tipX, tipY, sparkSize * 1.45);
      this.fxGraphics.lineStyle(1.6, 0xffe484, 0.95);
      for (let ray = 0; ray < 4; ray++) {
        const a = this.clock * 14 + ray * (Math.PI / 2);
        const len = sparkSize * (ray % 2 === 0 ? 1.15 : 0.78);
        this.fxGraphics.lineBetween(
          tipX - Math.cos(a) * len,
          tipY - Math.sin(a) * len,
          tipX + Math.cos(a) * len,
          tipY + Math.sin(a) * len,
        );
      }
      this.fxGraphics.fillStyle(0xffffff, 0.98);
      this.fxGraphics.fillCircle(tipX, tipY, critical ? 2.6 : 1.9);
    }
    for (const [id, sprite] of this.bombSprites) {
      if (!visibleBombs.has(id)) {
        sprite.setVisible(false);
        this.bombAngles.delete(id);
      }
    }

    // Multi-layered shockwave & shrapnel burst rendering
    const maxAge = 0.46;
    for (const burst of this.bursts) {
      burst.age += dt;
      const t = Math.min(1, burst.age / maxAge);
      const easeOut = 1 - (1 - t) * (1 - t);
      const outerR = burst.radius * (0.28 + 0.72 * easeOut);

      // 1. Expanding fiery core & white flash in the first 35% of the blast
      const hexBlast = burst.source === 'hex';
      if (t < 0.45) {
        const coreT = t / 0.45;
        this.fxGraphics.fillStyle(hexBlast ? 0xc84bff : 0xff7722, 0.34 * (1 - coreT));
        this.fxGraphics.fillCircle(burst.x, burst.y, burst.radius * (0.24 + 0.56 * coreT));
        this.fxGraphics.fillStyle(hexBlast ? 0xfce7ff : 0xfff5d6, 0.65 * (1 - coreT) * (1 - coreT));
        this.fxGraphics.fillCircle(burst.x, burst.y, burst.radius * (0.16 + 0.28 * coreT));
      }

      // 2. Primary crisp pressure shockwave ring matching true explosion radius
      const hellfireBlast = burst.source === 'rocket' && burst.radius >= 250;
      const waveColor = hexBlast ? 0xe879f9 : burst.source === 'bomb' ? 0xffb347 : hellfireBlast ? 0xff2b1f : 0xff7840;
      this.fxGraphics.lineStyle((hellfireBlast || hexBlast ? 7 : 5.5) * (1 - t) + 1.2, waveColor, 0.94 * (1 - t));
      this.fxGraphics.strokeCircle(burst.x, burst.y, outerR);
      this.fxGraphics.lineStyle(2.4 * (1 - t) + 0.6, hexBlast ? 0xfde2ff : hellfireBlast ? 0xffa64d : 0xfff0b3, 0.8 * (1 - t));
      this.fxGraphics.strokeCircle(burst.x, burst.y, outerR * 0.76);
      if (hellfireBlast || hexBlast) {
        this.fxGraphics.lineStyle(2.5 * (1 - t), hexBlast ? 0x67e8f9 : 0xc824ff, 0.58 * (1 - t));
        this.fxGraphics.strokeCircle(burst.x, burst.y, outerR * 0.52);
      }

      // 3. Flying shrapnel / ember streaks radiating from detonation core
      const sparks = hellfireBlast ? 16 : 10;
      for (let i = 0; i < sparks; i++) {
        const a = (i / sparks) * Math.PI * 2 + burst.seed + (i % 2) * 0.14;
        const speedFactor = 0.72 + ((i * 37) % 10) * 0.04;
        const head = burst.radius * easeOut * speedFactor;
        const tail = Math.max(0, head - 22 * (1 - t * 0.6));
        this.fxGraphics.lineStyle(2.2 * (1 - t) + 0.8, i % 2 === 0 ? 0xffe07d : 0xff6b35, (1 - t) * 0.9);
        this.fxGraphics.lineBetween(
          burst.x + Math.cos(a) * tail,
          burst.y + Math.sin(a) * tail,
          burst.x + Math.cos(a) * head,
          burst.y + Math.sin(a) * head,
        );
      }
    }
    this.bursts = this.bursts.filter((burst) => burst.age < maxAge);
  }

  reset(): void {
    this.graphics.clear();
    this.fxGraphics.clear();
    for (const icon of this.icons.values()) icon.setVisible(false);
    for (const sprite of this.bombSprites.values()) sprite.setVisible(false);
    this.bombAngles.clear();
    this.bursts = [];
    this.clock = 0;
  }

  destroy(): void {
    this.graphics.destroy();
    this.fxGraphics.destroy();
    for (const icon of this.icons.values()) icon.destroy();
    for (const sprite of this.bombSprites.values()) sprite.destroy();
    this.icons.clear();
    this.bombSprites.clear();
    this.bombAngles.clear();
    for (const key of this.ownedTextures) if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    this.ownedTextures.clear();
  }

  private ensureTexture(id: WeaponId): string {
    const key = weaponIconKey(id);
    if (!this.scene.textures.exists(key)) {
      this.scene.textures.addCanvas(key, createWeaponIconCanvas(id));
      this.ownedTextures.add(key);
    }
    return key;
  }

  private ensureBombTexture(urgent: boolean): string {
    const key = bombArtKey(urgent);
    if (!this.scene.textures.exists(key)) {
      this.scene.textures.addCanvas(key, createBombArtCanvas(urgent));
      this.ownedTextures.add(key);
    }
    return key;
  }
}
