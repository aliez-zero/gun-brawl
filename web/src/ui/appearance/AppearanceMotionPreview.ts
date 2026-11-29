import { MOVEMENT } from '../../game/core/constants';
import type { CharacterAppearance } from '../../game/core/types';
import { getWeapon } from '../../content/weapons';
import { paintHumanoid } from '../../presentation/characters/HumanoidArt';
import { sampleHumanoid } from '../../presentation/characters/HumanoidRig';
import { LocomotionBlend } from '../../presentation/characters/HumanoidLocomotion';
import { ClothSimulation } from '../../presentation/characters/ClothDynamics';

const previews = new WeakMap<HTMLElement, () => void>();
export const PREVIEW_WEAPONS = ['pistol', 'm416', 's1897', 'awm', 'rpg7', 'gatling'] as const;
type PreviewAction = 'idle' | 'run' | 'jump' | 'doubleJump' | 'shoot' | 'reload' | 'hurt';
type PreviewWeapon = typeof PREVIEW_WEAPONS[number];
const SECOND_JUMP_AT = 0.36;

export function stopAppearancePreview(root: HTMLElement): void {
  previews.get(root)?.(); previews.delete(root);
}

/** One RAF per open studio. A mutation observer releases it immediately on close. */
export function startAppearancePreview(root: HTMLElement, look: CharacterAppearance): void {
  stopAppearancePreview(root);
  const canvas = root.querySelector<HTMLCanvasElement>('.character-preview');
  const controls = root.querySelector<HTMLElement>('.motion-preview-controls');
  if (!canvas || !controls) return;
  const ctx = canvas.getContext('2d')!;
  const small = root.querySelector<HTMLCanvasElement>('.character-game-scale')!;
  const smallCtx = small.getContext('2d')!;
  const weapon = root.querySelector<HTMLSelectElement>('[data-preview-weapon]')!;
  const locomotion = new LocomotionBlend();
  const cloth = new ClothSimulation();
  let action: PreviewAction = 'idle', facing: -1 | 1 = 1, slow = false, frame = 0, actionTime = 0, previous = 0, stopped = false;
  const listeners = new AbortController();
  controls.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button) return;
    event.stopPropagation();
    if (button.dataset.previewFacing) {
      facing = facing < 0 ? 1 : -1; button.textContent = facing < 0 ? '朝向 ←' : '朝向 →';
      button.setAttribute('aria-label', facing < 0 ? '当前朝左，切换朝向' : '当前朝右，切换朝向');
    } else if (button.dataset.previewSlow) {
      slow = !slow;
      button.setAttribute('aria-pressed', String(slow));
    } else if (button.dataset.previewMotion) {
      action = button.dataset.previewMotion as PreviewAction;
      actionTime = 0;
      controls.querySelectorAll('[data-preview-motion]').forEach((entry) => entry.setAttribute('aria-pressed', String(entry === button)));
    }
  }, { signal: listeners.signal });
  const sample = (delta: number, weaponId: PreviewWeapon) => {
    const jumpAge = actionTime % 1.9 - 0.12;
    const jumping = action === 'jump' || action === 'doubleJump';
    const secondJump = action === 'doubleJump' && jumpAge >= SECOND_JUMP_AT;
    const segmentAge = secondJump ? jumpAge - SECOND_JUMP_AT : jumpAge;
    const startVelocity = secondJump ? MOVEMENT.airJump : MOVEMENT.jump;
    const jumpHeight = (velocity: number, age: number): number => (velocity - MOVEMENT.gravity * age / 2) * age;
    const firstHeight = secondJump ? jumpHeight(MOVEMENT.jump, SECOND_JUMP_AT) : 0;
    const height = jumping && jumpAge >= 0 ? Math.max(0, firstHeight + jumpHeight(startVelocity, segmentAge)) : 0;
    const airborne = height > 0;
    const doubleJump = airborne && secondJump;
    const verticalVelocity = airborne ? -startVelocity + segmentAge * MOVEMENT.gravity : 0;
    const moveVelocity = action === 'run' ? facing * MOVEMENT.speed * 0.88 : 0;
    const definition = getWeapon(weaponId);
    const reloadDuration = definition.reloadTime ?? 1.6;
    const reload = action === 'reload' ? Math.min(1, actionTime % (reloadDuration + 0.55) / reloadDuration) : 0;
    const recoil = action === 'shoot' ? Math.max(0, 1 - actionTime % Math.max(0.22, definition.interval) / 0.11) : 0;
    const hitCycle = actionTime % 0.95;
    const hurt = action === 'hurt' && hitCycle < 0.24 ? Math.max(0, 1 - hitCycle / 0.24) : 0;
    const weights = locomotion.advance({
      delta, grounded: !airborne, verticalVelocity, facing,
      outfit: look.outfit, recoil, hurt,
      moveVelocity,
      jumpsRemaining: airborne ? doubleJump ? 0 : 1 : 2,
    });
    const pose = sampleHumanoid({
      ...weights, outfit: look.outfit, airborne, falling: verticalVelocity > 0, doubleJump,
      reload, hurt, recoil, weaponId,
      cloth,
      clothStep: { dt: delta, facing, moveVelocity, verticalVelocity },
    });
    return { pose, height };
  };
  const draw = (target: CanvasRenderingContext2D, pose: ReturnType<typeof sampleHumanoid>, x: number, y: number, scale: number, weaponId: PreviewWeapon): void => {
    target.save(); target.translate(x, y); target.scale(scale * facing, scale);
    paintHumanoid(target, look, pose, true, weaponId);
    target.restore();
  };
  const tick = (now: number): void => {
    if (stopped) return;
    if (!canvas.isConnected || !root.contains(canvas)) { stopAppearancePreview(root); return; }
    // Hidden tabs do not advance or render the preview animation.
    if (!document.hidden) {
      const rawDelta = previous ? Math.min((now - previous) / 1000, 0.05) : 0;
      const delta = slow ? rawDelta * 0.35 : rawDelta;
      actionTime += delta;
      // Advance once, then render the same pose at editor and game sizes.
      const weaponId = PREVIEW_WEAPONS[weapon.selectedIndex] ?? 'pistol';
      const { pose, height } = sample(delta, weaponId);
      const longGun = weaponId !== 'pistol';
      const jumps = action === 'jump' || action === 'doubleJump';
      const x = 280 - facing * (longGun ? 74 : 16);
      const y = jumps ? 540 : 512;
      const scale = jumps ? 4.3 : longGun ? 4.9 : 5.4;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#17232c24'; ctx.beginPath(); ctx.ellipse(x + facing * 16, y + 5, 132 - height * 0.2, 20, 0, 0, Math.PI * 2); ctx.fill();
      draw(ctx, pose, x, y - height * 0.43, scale, weaponId);
      smallCtx.clearRect(0, 0, small.width, small.height);
      smallCtx.strokeStyle = '#53685b55'; smallCtx.beginPath(); smallCtx.moveTo(8, 94); smallCtx.lineTo(132, 94); smallCtx.stroke();
      draw(smallCtx, pose, 70 - facing * (longGun ? 24 : 6), 92, 1, weaponId);
    }
    previous = now;
    frame = requestAnimationFrame(tick);
  };
  const observer = new MutationObserver(() => {
    if (!root.contains(canvas)) stopAppearancePreview(root);
  });
  observer.observe(root, { childList: true, subtree: true });
  previews.set(root, () => { stopped = true; cancelAnimationFrame(frame); listeners.abort(); observer.disconnect(); });
  tick(performance.now());
}
