import Phaser from 'phaser';
import type { CharacterAppearance, CharacterStyle } from '../../game/core/types';
import { HEAD_EXPRESSION_FRAMES, HUMANOID_ATLAS, humanoidArtKey, createHumanoidAtlas } from './HumanoidArt';
import { HUMANOID_PARTS, worldWeaponMount } from './HumanoidRig';
import type { HumanoidPart, HumanoidPose, WeaponMount } from './HumanoidRig';
import { LIMB_SKINS, SKIN_ROWS, SPINE_SKIN, skinRibbonStrip, skinSpineStrip, skinStrip } from './LimbSkin';
import { ribbonSkinSpec, type RibbonPart } from './ClothDynamics';
import { resolveHeadExpressionVariant } from './SpringDynamics';

/** One shared parts atlas per appearance; transforms, soft-body vertices & live expressions update per frame. */
export class HumanoidView {
  readonly key: string;
  private readonly outfit: CharacterStyle;
  private readonly images = new Map<HumanoidPart, Phaser.GameObjects.Image>();
  private readonly meshes = new Map<HumanoidPart, Phaser.GameObjects.Rope>();

  constructor(scene: Phaser.Scene, look: CharacterAppearance) {
    this.key = humanoidArtKey(look);
    this.outfit = look.outfit;
    if (!scene.textures.exists(this.key)) {
      const texture = scene.textures.addCanvas(this.key, createHumanoidAtlas(look))!;
      scene.textures.addSpriteSheet(this.key, texture, { frameWidth: HUMANOID_ATLAS.width, frameHeight: HUMANOID_ATLAS.height });
    }
    const isWebGL = scene.game.renderer.type === Phaser.WEBGL;
    HUMANOID_PARTS.forEach((part, index) => {
      const ribbon = isWebGL ? ribbonSkinSpec(look.outfit, part) : undefined;
      const spec = isWebGL
        ? (part === 'torso' ? SPINE_SKIN : LIMB_SKINS[part])
        : undefined;
      if (!spec && !ribbon) {
        this.images.set(part, scene.add.image(0, 0, this.key, index).setOrigin(HUMANOID_ATLAS.originX, HUMANOID_ATLAS.originY));
        return;
      }
      const points = Array.from({ length: SKIN_ROWS }, (_, row) => ({ x: 0, y: row }));
      const mesh = scene.add.rope(0, 0, this.key, index, points, false), frame = mesh.frame;
      if (ribbon && ribbon.axis === 'horizontal') {
        for (let row = 0; row < SKIN_ROWS; row++) {
          const uRatio = row / (SKIN_ROWS - 1);
          const artX = ribbon.bottom + (ribbon.top - ribbon.bottom) * uRatio;
          const u = frame.u0 + (frame.u1 - frame.u0) * (HUMANOID_ATLAS.originX + artX * HUMANOID_ATLAS.sample / frame.width);
          const vTop = frame.v0 + (frame.v1 - frame.v0) * (HUMANOID_ATLAS.originY + ribbon.left * HUMANOID_ATLAS.sample / frame.height);
          const vBot = frame.v0 + (frame.v1 - frame.v0) * (HUMANOID_ATLAS.originY + ribbon.right * HUMANOID_ATLAS.sample / frame.height);
          mesh.uv[row * 4] = u;
          mesh.uv[row * 4 + 1] = vTop;
          mesh.uv[row * 4 + 2] = u;
          mesh.uv[row * 4 + 3] = vBot;
        }
      } else {
        const bounds = ribbon ?? spec!;
        for (let row = 0; row < SKIN_ROWS; row++) {
          const y = bounds.top + (bounds.bottom - bounds.top) * row / (SKIN_ROWS - 1);
          const v = frame.v0 + (frame.v1 - frame.v0) * (HUMANOID_ATLAS.originY + y * HUMANOID_ATLAS.sample / frame.height);
          mesh.uv[row * 4] = frame.u0 + (frame.u1 - frame.u0) * (HUMANOID_ATLAS.originX + bounds.left * HUMANOID_ATLAS.sample / frame.width);
          mesh.uv[row * 4 + 1] = v;
          mesh.uv[row * 4 + 2] = frame.u0 + (frame.u1 - frame.u0) * (HUMANOID_ATLAS.originX + bounds.right * HUMANOID_ATLAS.sample / frame.width);
          mesh.uv[row * 4 + 3] = v;
        }
      }
      this.meshes.set(part, mesh);
    });
  }

  draw(x: number, y: number, facing: -1 | 1, scale: number, pose: HumanoidPose, alpha: number, withGun = false, hurt = false): WeaponMount {
    const sx = pose.rootScale?.x ?? 1;
    const sy = pose.rootScale?.y ?? 1;
    const baseX = x + (pose.hitShakeX ?? 0) * scale;
    for (const bone of pose.parts) {
      const isRearLimb = bone.part.endsWith('Back') && bone.part !== 'coatBack';
      const tint = hurt ? 0xffc9b2 : isRearLimb ? 0xe5edf6 : 0xffffff;
      const mesh = this.meshes.get(bone.part);
      if (mesh) {
        if (bone.part === 'torso' && pose.spine) {
          skinSpineStrip(pose.spine, mesh.vertices, pose.skinProfile);
        } else {
          const ribbonSpec = ribbonSkinSpec(this.outfit, bone.part);
          const ribbonChain = ribbonSpec ? pose.ribbons?.[bone.part as RibbonPart] : undefined;
          if (ribbonSpec && ribbonChain) {
            skinRibbonStrip(ribbonChain, ribbonSpec, mesh.vertices);
          } else {
            const spec = LIMB_SKINS[bone.part]!;
            skinStrip(pose.limbs![spec.chain], spec, mesh.vertices, pose.skinProfile);
          }
        }
        mesh.dirty = false;
        mesh.colors.fill(tint);
        mesh.setPosition(baseX, y).setScale(scale * facing * sx, scale * sy).setDepth(bone.depth).setAlpha(alpha).setVisible(true);
        continue;
      }
      const image = this.images.get(bone.part)!;
      if (bone.part === 'head') {
        const variant = hurt ? 'hurt' : resolveHeadExpressionVariant(pose.expression);
        image.setFrame(HEAD_EXPRESSION_FRAMES[variant]);
      }
      const flex = bone.part === 'boot' ? (pose.footFlex?.front ?? 0) : bone.part === 'bootBack' ? (pose.footFlex?.rear ?? 0) : 0;
      const bootScaleX = 1 + flex * 0.08;
      const bootScaleY = 1 - flex * 0.04;
      image
        .setPosition(baseX + bone.x * facing * scale * sx, y + bone.y * scale * sy)
        .setScale(scale * sx * bootScaleX / HUMANOID_ATLAS.sample, scale * bone.scaleY * sy * bootScaleY / HUMANOID_ATLAS.sample)
        .setFlipX(facing < 0).setRotation(bone.rotation * facing).setDepth(bone.depth)
        .setAlpha(alpha).setTint(tint)
        .setVisible(bone.part !== 'previewGun' || withGun);
    }
    return worldWeaponMount(pose, { x, y }, facing, scale);
  }

  setVisible(visible: boolean): void {
    for (const image of this.images.values()) image.setVisible(visible);
    for (const mesh of this.meshes.values()) mesh.setVisible(visible);
  }

  destroy(): void {
    for (const image of this.images.values()) image.destroy();
    for (const mesh of this.meshes.values()) mesh.destroy();
    this.images.clear();
    this.meshes.clear();
  }
}
