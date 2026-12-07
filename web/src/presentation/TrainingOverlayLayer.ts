import Phaser from 'phaser';
import { weaponBurstImpulse } from '../content/weapons';
import { ACTOR_HEIGHT } from '../game/core/constants';
import type { BattleEvent, MatchState } from '../game/core/types';
import type { LocalRenderPose } from '../net/MatchSource';

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  size: number;
}

interface PushMeasurement {
  originX: number;
  currentX: number;
  y: number;
  active: boolean;
  holdLife: number;
  ringout: boolean;
}

const MAX_FLOATS = 10;
const SCREEN_WIDTH = 1280;

/**
 * 训练场专属场景叠加层（纯只读表现层）：
 * 在画布上实时绘制当前武器射程刻度、人靶间距尺、击退起止动态测距尺、命中冲击飘字与连击提示。
 */
export class TrainingOverlayLayer {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly rangeLabel: Phaser.GameObjects.Text;
  private readonly gapLabel: Phaser.GameObjects.Text;
  private readonly pushLabel: Phaser.GameObjects.Text;
  private readonly comboLabel: Phaser.GameObjects.Text;
  private readonly floatPool: Phaser.GameObjects.Text[] = [];
  private floats: FloatingText[] = [];
  private push: PushMeasurement | null = null;
  private combo = 0;
  private comboTimer = 0;
  private lastDummyAlive = true;

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics().setDepth(3);
    const makeLabel = (fontSize: string, color: string, bg?: string): Phaser.GameObjects.Text =>
      scene.add.text(0, 0, '', {
        fontFamily: 'Consolas, "Microsoft YaHei", monospace',
        fontSize,
        fontStyle: 'bold',
        color,
        stroke: '#091316',
        strokeThickness: 3,
        ...(bg ? { backgroundColor: bg, padding: { left: 5, right: 5, top: 2, bottom: 2 } } : {}),
      }).setOrigin(0.5, 0.5).setDepth(9).setVisible(false);

    this.rangeLabel = makeLabel('11px', '#b8e994', '#0b1815cc');
    this.gapLabel = makeLabel('11px', '#9cd8e8', '#0a161dcc');
    this.pushLabel = makeLabel('13px', '#d8ff72', '#101d12e0');
    this.comboLabel = makeLabel('18px', '#ffd86b');

    for (let i = 0; i < MAX_FLOATS; i++) {
      this.floatPool.push(makeLabel('15px', '#fff2b2'));
    }
  }

  reset(): void {
    this.graphics.clear();
    this.rangeLabel.setVisible(false);
    this.gapLabel.setVisible(false);
    this.pushLabel.setVisible(false);
    this.comboLabel.setVisible(false);
    for (const label of this.floatPool) label.setVisible(false);
    this.floats = [];
    this.push = null;
    this.combo = 0;
    this.comboTimer = 0;
    this.lastDummyAlive = true;
  }

  handle(events: readonly BattleEvent[], state: Readonly<MatchState> | null): void {
    if (!state || state.config.mode !== 'training') return;
    const dummy = state.actors.find((actor) => actor.config.control === 'dummy');
    const human = state.actors.find((actor) => actor.config.control === 'human');
    for (const event of events) {
      if (event.type === 'hit' && dummy && event.actorId === dummy.config.id) {
        const impulse = Math.round(Math.hypot(dummy.impulse.x, dummy.impulse.y));
        const shown = impulse > 20 ? impulse : (human ? Math.round(weaponBurstImpulse(human.weapon.definition)) : 0);
        this.combo += 1;
        this.comboTimer = 2.0;
        const heavy = shown >= 1500;
        this.spawnFloat(
          event.position.x + ((this.combo % 3) - 1) * 14,
          event.position.y - 34,
          heavy ? `⚡ ${shown}!` : `+${shown}`,
          heavy ? '#ffd666' : '#c9f87c',
          heavy ? 18 : 14,
          0.85,
        );
        if (!this.push || !this.push.active) {
          this.push = {
            originX: dummy.position.x,
            currentX: dummy.position.x,
            y: Math.min(608, dummy.position.y - 12),
            active: true,
            holdLife: 1.8,
            ringout: false,
          };
        }
      } else if (event.type === 'ringout' && dummy && event.actorId === dummy.config.id) {
        const dist = this.push ? Math.round(Math.abs(event.position.x - this.push.originX)) : 0;
        if (this.push) {
          this.push.currentX = Math.max(24, Math.min(SCREEN_WIDTH - 24, event.position.x));
          this.push.active = false;
          this.push.ringout = true;
          this.push.holdLife = 2.0;
        }
        const clampX = Math.max(120, Math.min(SCREEN_WIDTH - 120, event.position.x));
        const clampY = Math.max(150, Math.min(540, event.position.y));
        const suffix = dist >= 40 ? ` · ${dist}px (${(dist / SCREEN_WIDTH).toFixed(2)}屏)` : '';
        this.spawnFloat(clampX, clampY, `RING OUT!${suffix}`, '#ff8a65', 17, 1.45);
      }
    }
  }

  draw(
    state: Readonly<MatchState> | null,
    alpha: number,
    seconds: number,
    localPoses?: ReadonlyMap<number, LocalRenderPose>,
  ): void {
    this.graphics.clear();
    if (!state || state.config.mode !== 'training') {
      this.hideLabels();
      return;
    }

    const dt = Math.min(Math.max(seconds, 0), 0.1);
    const frozen = state.phase !== 'playing';
    const humanIndex = state.actors.findIndex((actor) => actor.config.control === 'human');
    const dummyIndex = state.actors.findIndex((actor) => actor.config.control === 'dummy');
    const human = humanIndex >= 0 ? state.actors[humanIndex] : undefined;
    const dummy = dummyIndex >= 0 ? state.actors[dummyIndex] : undefined;

    const actorPos = (index: number): { x: number; y: number } | null => {
      const actor = state.actors[index];
      if (!actor || actor.status !== 'alive') return null;
      const pred = localPoses?.get(index);
      const a = pred?.alpha ?? alpha;
      const ox = pred?.offset.x ?? 0;
      const oy = pred?.offset.y ?? 0;
      return {
        x: (frozen ? actor.position.x : Phaser.Math.Linear(actor.previous.x, actor.position.x, a)) + ox,
        y: (frozen ? actor.position.y : Phaser.Math.Linear(actor.previous.y, actor.position.y, a)) + oy,
      };
    };

    const hPos = humanIndex >= 0 ? actorPos(humanIndex) : null;
    const dPos = dummyIndex >= 0 ? actorPos(dummyIndex) : null;

    // 1. 当前武器射程标线与火箭近炸引信圈
    if (human && hPos && state.phase === 'playing') {
      const weapon = human.weapon.definition;
      const dir = human.facing;
      const startX = hPos.x + dir * 30;
      const lineY = hPos.y - 43;
      const rawEndX = startX + dir * weapon.range;
      const endX = Math.max(14, Math.min(SCREEN_WIDTH - 14, rawEndX));
      const clipped = Math.abs(rawEndX - endX) > 2;
      const accent = weapon.tier === 'ultimate' ? 0xffc857 : 0xb8e994;

      this.drawDashedLine(startX, lineY, endX, lineY, accent, 0.24, 10, 8, 1.4);
      // 射程终点刻度标记
      this.graphics.lineStyle(2, accent, 0.55);
      this.graphics.lineBetween(endX, lineY - 9, endX, lineY + 9);
      if (clipped) {
        this.graphics.lineBetween(endX - dir * 6, lineY - 5, endX, lineY);
        this.graphics.lineBetween(endX - dir * 6, lineY + 5, endX, lineY);
      }

      // 若是近炸火箭/地狱火箭且假人存活，标出近炸触发半径
      if (weapon.explosion?.proximityRadius && dPos) {
        const pr = weapon.explosion.proximityRadius;
        this.graphics.lineStyle(1.4, 0xff9b42, 0.34);
        this.graphics.strokeCircle(dPos.x, dPos.y - ACTOR_HEIGHT / 2, pr);
      }

      const labelX = Math.max(96, Math.min(SCREEN_WIDTH - 96, endX - dir * 56));
      const rangeScreens = (weapon.range / SCREEN_WIDTH).toFixed(2);
      this.rangeLabel
        .setText(`射程 ${Math.round(weapon.range)}px (${rangeScreens}屏)`)
        .setPosition(labelX, lineY - 16)
        .setColor(weapon.tier === 'ultimate' ? '#ffd77a' : '#b8e994')
        .setVisible(true);
    } else {
      this.rangeLabel.setVisible(false);
    }

    // 2. 人 ↔ 靶实时间距测距线
    if (hPos && dPos) {
      const dist = Math.round(Math.abs(dPos.x - hPos.x));
      if (dist >= 24) {
        const y = Math.min(646, Math.max(hPos.y, dPos.y) + 12);
        this.drawDashedLine(hPos.x, y, dPos.x, y, 0x8ad5ea, 0.45, 6, 5, 1.3);
        this.graphics.lineStyle(1.5, 0x8ad5ea, 0.65);
        this.graphics.lineBetween(hPos.x, y - 5, hPos.x, y + 5);
        this.graphics.lineBetween(dPos.x, y - 5, dPos.x, y + 5);
        const midX = Math.max(95, Math.min(SCREEN_WIDTH - 95, (hPos.x + dPos.x) / 2));
        this.gapLabel
          .setText(`距 ${dist}px · ${(dist / SCREEN_WIDTH).toFixed(2)}屏`)
          .setPosition(midX, y + 13)
          .setVisible(true);
      } else {
        this.gapLabel.setVisible(false);
      }
    } else {
      this.gapLabel.setVisible(false);
    }

    // 3. 击退起止动态荧光测距尺
    if (dummy) {
      const alive = dummy.status === 'alive';
      if (alive && !this.lastDummyAlive && this.push && !this.push.ringout) {
        this.push = null;
      }
      this.lastDummyAlive = alive;

      if (this.push) {
        if (this.push.active && alive && dPos) {
          this.push.currentX = dPos.x;
          const imp = Math.hypot(dummy.impulse.x, dummy.impulse.y);
          if (imp < 25 && Math.abs(dummy.verticalVelocity) < 40) {
            this.push.active = false;
            this.push.holdLife = 1.6;
          }
        } else if (!frozen) {
          this.push.holdLife -= dt;
        }

        const span = Math.abs(this.push.currentX - this.push.originX);
        if (span >= 14) {
          const alphaScale = this.push.active ? 0.95 : Math.max(0, Math.min(1, this.push.holdLife / 0.6));
          const color = this.push.ringout ? 0xff8a65 : 0xc8ff5e;
          const y = this.push.y;
          const x1 = this.push.originX;
          const x2 = this.push.currentX;
          const dir = x2 >= x1 ? 1 : -1;

          this.graphics.lineStyle(3.2, color, 0.28 * alphaScale);
          this.graphics.lineBetween(x1, y, x2, y);
          this.graphics.lineStyle(1.8, color, 0.92 * alphaScale);
          this.graphics.lineBetween(x1, y, x2, y);
          // 起点圆锚 + 终点箭头
          this.graphics.fillStyle(color, 0.9 * alphaScale);
          this.graphics.fillCircle(x1, y, 3.5);
          this.graphics.lineBetween(x2 - dir * 8, y - 5, x2, y);
          this.graphics.lineBetween(x2 - dir * 8, y + 5, x2, y);

          const midX = Math.max(110, Math.min(SCREEN_WIDTH - 110, (x1 + x2) / 2));
          const px = Math.round(span);
          this.pushLabel
            .setText(`${this.push.ringout ? 'KO 推距' : '推距'} ${px}px (${(px / SCREEN_WIDTH).toFixed(2)}屏)`)
            .setPosition(midX, y - 16)
            .setColor(this.push.ringout ? '#ff9d7a' : '#d8ff72')
            .setAlpha(alphaScale)
            .setVisible(true);
        } else {
          this.pushLabel.setVisible(false);
        }

        if (!this.push.active && this.push.holdLife <= 0) {
          this.push = null;
          this.pushLabel.setVisible(false);
        }
      } else {
        this.pushLabel.setVisible(false);
      }
    }

    // 4. 连击脉冲计数
    if (!frozen && this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.combo >= 2 && dPos) {
      const fade = Math.min(1, this.comboTimer / 0.5);
      this.comboLabel
        .setText(`${this.combo} HIT`)
        .setPosition(Math.max(80, Math.min(SCREEN_WIDTH - 80, dPos.x + 56)), Math.max(120, dPos.y - 68))
        .setAlpha(fade)
        .setScale(1 + Math.min(0.28, (this.combo - 2) * 0.04))
        .setVisible(true);
    } else {
      this.comboLabel.setVisible(false);
    }

    // 5. 命中飘字更新与绘制
    for (const item of this.floats) {
      if (!frozen) {
        item.life -= dt;
        item.y += item.vy * dt;
        item.vy *= 0.94;
      }
    }
    this.floats = this.floats.filter((item) => item.life > 0);
    for (let i = 0; i < this.floatPool.length; i++) {
      const label = this.floatPool[i]!;
      const item = this.floats[i];
      if (!item) {
        label.setVisible(false);
        continue;
      }
      const alphaFloat = Math.max(0, Math.min(1, item.life / Math.min(0.4, item.maxLife)));
      label
        .setText(item.text)
        .setPosition(item.x, item.y)
        .setColor(item.color)
        .setFontSize(item.size)
        .setAlpha(alphaFloat)
        .setVisible(true);
    }
  }

  destroy(): void {
    this.graphics.destroy();
    this.rangeLabel.destroy();
    this.gapLabel.destroy();
    this.pushLabel.destroy();
    this.comboLabel.destroy();
    for (const label of this.floatPool) label.destroy();
    this.floatPool.length = 0;
  }

  private hideLabels(): void {
    this.rangeLabel.setVisible(false);
    this.gapLabel.setVisible(false);
    this.pushLabel.setVisible(false);
    this.comboLabel.setVisible(false);
    for (const label of this.floatPool) label.setVisible(false);
  }

  private spawnFloat(x: number, y: number, text: string, color: string, size: number, life: number): void {
    if (this.floats.length >= MAX_FLOATS) this.floats.shift();
    this.floats.push({ x, y, vy: -44, life, maxLife: life, text, color, size });
  }

  private drawDashedLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: number,
    alpha: number,
    dash: number,
    gap: number,
    width: number,
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 2) return;
    const ux = dx / len;
    const uy = dy / len;
    this.graphics.lineStyle(width, color, alpha);
    for (let d = 0; d < len; d += dash + gap) {
      const end = Math.min(len, d + dash);
      this.graphics.lineBetween(x1 + ux * d, y1 + uy * d, x1 + ux * end, y1 + uy * end);
    }
  }
}
