import {
  ARMORY_WEAPONS, getWeapon, weaponBurstImpulse, weaponGradeLabel, weaponRole, weaponWeightPenalty,
} from '../../content/weapons';
import { TRAINING_TASKS } from '../../content/tutorial';
import { weaponMobility } from '../../game/core/types';
import type { MatchState, WeaponDefinition, WeaponId } from '../../game/core/types';
import { escapeLabel } from '../format';
import type { TrainingTelemetrySnapshot } from './TrainingTelemetry';
import './training.css';

interface TrainingCategory {
  slot: number;
  family: WeaponId;
  label: string;
  defaultWeapon: WeaponId;
  ultimate?: boolean;
  models: readonly WeaponDefinition[];
}

const STANDARD_FAMILIES: readonly { slot: number; family: WeaponId; label: string; defaultWeapon: WeaponId }[] = [
  { slot: 1, family: 'pistol', label: '手枪', defaultWeapon: 'pistol' },
  { slot: 2, family: 'smg', label: '冲锋', defaultWeapon: 'ump45' },
  { slot: 3, family: 'rifle', label: '步枪', defaultWeapon: 'scar-l' },
  { slot: 4, family: 'shotgun', label: '霰弹', defaultWeapon: 's686' },
  { slot: 5, family: 'sniper', label: '狙击', defaultWeapon: 'm24' },
  { slot: 6, family: 'rocket', label: '火箭', defaultWeapon: 'rpg7' },
];

const ULTIMATE_CATEGORIES: readonly TrainingCategory[] = [
  { slot: 7, family: 'gatling', label: '加特林', defaultWeapon: 'gatling', ultimate: true, models: [getWeapon('gatling')] },
  { slot: 8, family: 'cannon', label: '重炮狙', defaultWeapon: 'cannon', ultimate: true, models: [getWeapon('cannon')] },
  { slot: 9, family: 'hellfire', label: '地狱火箭', defaultWeapon: 'hellfire', ultimate: true, models: [getWeapon('hellfire')] },
];

export const TRAINING_CATEGORIES: readonly TrainingCategory[] = [
  ...STANDARD_FAMILIES.map((entry) => ({
    ...entry,
    models: ARMORY_WEAPONS.filter((weapon) => (weapon.family ?? weapon.id) === entry.family),
  })),
  ...ULTIMATE_CATEGORIES,
];

const ULTIMATE_HINTS: Partial<Record<WeaponId, string>> = {
  gatling: '0.5s 预热后 1.5× 最快冲锋射速 · 300/900 弹链 · 持续后坐后推',
  cannon: '1.5× 轻狙射速 · 3× 重狙威力 · 贯穿级超远击飞',
  hellfire: '1.2× 火箭射速 · 自动追踪最近敌人（无目标直线） · 近炸高爆',
};

export function resolveTrainingCategory(weaponId: WeaponId): TrainingCategory {
  const def = getWeapon(weaponId);
  const family = def.family ?? def.id;
  return TRAINING_CATEGORIES.find((cat) => cat.family === family) ?? TRAINING_CATEGORIES[0]!;
}

/**
 * 数字键 1-9 快捷切枪：
 * - 切到新大类时直接装备该类的具体中品代表（与底部试枪坞完全一致）；
 * - 再次按下当前大类数字键时，在该类的「下品 -> 中品 -> 上品」之间循环切换。
 */
export function nextTrainingWeaponForSlot(slot: number, currentId: WeaponId): WeaponId | null {
  const category = TRAINING_CATEGORIES[slot - 1];
  if (!category) return null;
  if (category.ultimate || category.models.length <= 1) return category.defaultWeapon;
  const currentCategory = resolveTrainingCategory(currentId);
  if (currentCategory.family !== category.family) return category.defaultWeapon;
  const idx = category.models.findIndex((weapon) => weapon.id === currentId);
  if (idx < 0) return category.defaultWeapon;
  return category.models[(idx + 1) % category.models.length]!.id;
}

export function renderTrainingOverlay(
  state: Readonly<MatchState>,
  showIntro: boolean,
  tasksCollapsed: boolean,
  dockCollapsed = false,
): string {
  const training = state.training;
  const done = training ? training.completedTasks.length : 0;
  const human = state.actors.find((actor) => actor.config.control === 'human');
  const currentId = human?.weapon.definition.id ?? 'pistol';
  const tasks = TRAINING_TASKS.map((task) => `<li class="training-task ${training?.completed[task.id] ? 'done' : ''}" data-training-task="${task.id}"><b>${task.title}</b><span>${task.hint}</span></li>`).join('');
  const intro = showIntro
    ? `<div class="training-intro" id="training-intro"><small>训练台快速上手</small><p>按 A / D 移动、空格二段跳、J 开火。数字键 1—9 切九大类（连按同键循环切换下 / 中 / 上品），下方试枪坞可秒切全部 21 把武器并实时测距。</p><button type="button" data-action="dismiss-training-intro">知道了</button></div>`
    : '';

  const categoryButtons = TRAINING_CATEGORIES.map((cat) => `
    <button type="button" class="dock-cat ${cat.ultimate ? 'ultimate' : ''}" data-action="training-weapon" data-weapon="${cat.defaultWeapon}" data-family="${cat.family}">
      <kbd>${cat.slot}</kbd><span>${cat.label}</span>
    </button>`).join('');

  return `
    <aside class="training-panel ${tasksCollapsed ? 'collapsed' : ''}" id="training-tasks-panel" aria-label="训练任务">
      ${intro}
      <div class="training-head">
        <strong>训练任务 <span id="training-progress">${done}/6</span></strong>
        <button type="button" class="training-collapse-btn" data-action="toggle-training-tasks" aria-expanded="${!tasksCollapsed}">${tasksCollapsed ? '展开 ▾' : '收起 ▴'}</button>
      </div>
      <ul class="training-tasks">${tasks}</ul>
    </aside>
    <section class="training-dock ${dockCollapsed ? 'collapsed' : ''}" id="training-dock" aria-label="快捷试枪台">
      <div class="dock-top-row">
        <div class="dock-categories" role="group" aria-label="按武器类别切换">${categoryButtons}</div>
        <div class="dock-tools">
          <button type="button" data-action="training-refill" title="立即补满弹匣、备弹与炸弹">满弹</button>
          <button type="button" data-action="dummy-toggle">${training?.dummyMoving ? '假人：移动中' : '假人：静止'}</button>
          <button type="button" data-action="reset-training">重置</button>
          <button type="button" data-action="encyclopedia">图鉴</button>
          <button type="button" class="dock-collapse-btn" data-action="toggle-training-dock" aria-expanded="${!dockCollapsed}">${dockCollapsed ? '展开 ▴' : '收起 ▾'}</button>
        </div>
      </div>
      <div class="dock-bottom-row">
        <div class="dock-variants" id="training-variants" role="group" aria-label="同品类下中上品切换">${renderVariantButtons(currentId)}</div>
        <div class="dock-telemetry" id="training-telemetry" aria-live="off"></div>
      </div>
    </section>`;
}

export function renderVariantButtons(currentId: WeaponId): string {
  const category = resolveTrainingCategory(currentId);
  const currentDef = getWeapon(currentId);
  if (category.ultimate) {
    return `
      <span class="dock-ultimate-tag">
        <span class="weapon-grade grade-ultimate">终极</span>
        <strong>${escapeLabel(currentDef.name)}</strong>
        <small>${ULTIMATE_HINTS[currentDef.id] ?? weaponRole(currentDef.id)}</small>
      </span>`;
  }
  return category.models.map((weapon) => {
    const active = weapon.id === currentId || (currentId === category.family && weapon.id === category.defaultWeapon);
    const gradeKey = weapon.grade ?? 'mid';
    return `<button type="button" class="dock-variant ${active ? 'active' : ''}" data-action="training-weapon" data-weapon="${weapon.id}" aria-pressed="${active}">
      <span class="weapon-grade grade-${gradeKey}">${weaponGradeLabel(weapon)}</span>
      <strong>${escapeLabel(weapon.name)}</strong>
      <small>${weaponRole(weapon.id)}</small>
    </button>`;
  }).join('');
}

export function formatTelemetryHtml(weapon: WeaponDefinition, telemetry: TrainingTelemetrySnapshot): string {
  const mobility = Math.round(weaponMobility(weapon) * 100);
  const penalty = weaponWeightPenalty(weapon);
  const burst = weaponBurstImpulse(weapon);
  const pushPx = telemetry.activePushPx > telemetry.lastPushPx ? telemetry.activePushPx : telemetry.lastPushPx;
  const pushScreens = (pushPx / 1280).toFixed(2);
  const bestScreens = (telemetry.bestPushPx / 1280).toFixed(2);
  return `
    <span>机动 <b>${mobility}%</b>${penalty > 0 ? `(-${penalty}%)` : ''}</span>
    <span>间隔 <b>${Math.round(weapon.interval * 1000)}ms</b></span>
    <span>冲击 <b>${burst}</b></span>
    <span class="tele-push">推距 <b>${pushPx}px</b><small>(${pushScreens}屏)</small></span>
    <span class="tele-best">峰值 <b>${telemetry.bestPushPx}px</b><small>(${bestScreens}屏)</small></span>
    <span>击出 <b>${telemetry.ringouts}</b></span>`;
}
