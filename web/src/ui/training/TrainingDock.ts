import {
  ARMORY_WEAPONS, getWeapon, weaponBurstImpulse, weaponGradeLabel, weaponRole, weaponWeightPenalty,
} from '../../content/weapons';
import { TRAINING_TASKS } from '../../content/tutorial';
import { weaponMobility } from '../../game/core/types';
import type { MatchState, WeaponDefinition, WeaponId } from '../../game/core/types';
import { escapeLabel } from '../format';
import type { TrainingTelemetrySnapshot } from './TrainingTelemetry';
import './training.css';

export type TrainingDummyMode = 0 | 1 | 2 | 3;

export const DUMMY_MODE_LABELS: Record<TrainingDummyMode, { label: string; hint: string; badge: string }> = {
  0: { label: '静止靶', hint: '原地不动 · 精准测距', badge: 'static' },
  1: { label: '巡逻靶', hint: '水平往返 · 常规跟枪', badge: 'patrol' },
  2: { label: '身法靶', hint: '闪避跳台 · 练移动狙', badge: 'evade' },
  3: { label: '实战靶', hint: '主动走位反击 · 对枪练习', badge: 'combat' },
};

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

function clampPct(value: number): number {
  return Math.max(4, Math.min(100, Math.round(value)));
}

function weaponMeters(weapon: WeaponDefinition): { power: number; rate: number; range: number; mobility: number } {
  const burst = weaponBurstImpulse(weapon);
  const power = clampPct((Math.log1p(burst / 120) / Math.log1p(9200 / 120)) * 100);
  const effectiveInterval = weapon.spinUpTime ? weapon.interval : weapon.interval;
  const rps = 1 / Math.max(0.04, effectiveInterval);
  const rate = clampPct((Math.log1p(rps) / Math.log1p(26)) * 100);
  const range = clampPct((weapon.range / 1500) * 100);
  const mobility = clampPct(weaponMobility(weapon) * 100);
  return { power, rate, range, mobility };
}

function ammoText(weapon: WeaponDefinition): string {
  if (weapon.maxAmmo === null) return '无限';
  return weapon.infiniteReserve ? `${weapon.maxAmmo}/∞` : `${weapon.maxAmmo}/${weapon.reserveAmmo ?? 0}`;
}

export function renderTrainingOverlay(
  state: Readonly<MatchState>,
  showIntro: boolean,
  tasksCollapsed: boolean,
  dockCollapsed = false,
  dummyMode: TrainingDummyMode = 1,
  armoryOpen = false,
): string {
  const training = state.training;
  const done = training ? training.completedTasks.length : 0;
  const pct = Math.round((done / TRAINING_TASKS.length) * 100);
  const human = state.actors.find((actor) => actor.config.control === 'human');
  const currentId = human?.weapon.definition.id ?? 'pistol';
  const tasks = TRAINING_TASKS.map((task) => `<li class="training-task ${training?.completed[task.id] ? 'done' : ''}" data-training-task="${task.id}"><b>${task.title}</b><span>${task.hint}</span></li>`).join('');
  const intro = showIntro
    ? `<div class="training-intro" id="training-intro"><small>全息战术靶场</small><p>数字键 1—9 切九大类（连按循环下/中/上品），按 Tab 呼出 21 枪军械库。可一键切换「静止 / 巡逻 / 身法跳台 / 实战对枪」假人，并支持近/中/远一键摆距与实时推距标尺。</p><button type="button" data-action="dismiss-training-intro">开始试枪</button></div>`
    : '';

  const categoryButtons = TRAINING_CATEGORIES.map((cat) => `
    <button type="button" class="dock-cat ${cat.ultimate ? 'ultimate' : ''}" data-action="training-weapon" data-weapon="${cat.defaultWeapon}" data-family="${cat.family}">
      <kbd>${cat.slot}</kbd><span>${cat.label}</span>
    </button>`).join('');

  const modeMeta = DUMMY_MODE_LABELS[dummyMode];

  return `
    <aside class="training-panel ${tasksCollapsed ? 'collapsed' : ''}" id="training-tasks-panel" aria-label="训练任务">
      ${intro}
      <div class="training-head">
        <strong>训练任务 <span id="training-progress">${done}/${TRAINING_TASKS.length}</span></strong>
        <button type="button" class="training-collapse-btn" data-action="toggle-training-tasks" aria-expanded="${!tasksCollapsed}">${tasksCollapsed ? '展开 ▾' : '收起 ▴'}</button>
      </div>
      <div class="training-progress-bar" aria-hidden="true"><i id="training-progress-fill" style="width:${pct}%"></i></div>
      <ul class="training-tasks">${tasks}</ul>
    </aside>

    <div class="armory-drawer ${armoryOpen ? 'open' : ''}" id="training-armory-drawer" role="dialog" aria-label="21 枪军械库" ${armoryOpen ? '' : 'hidden'}>
      ${renderArmoryDrawerContent(currentId)}
    </div>

    <section class="training-dock ${dockCollapsed ? 'collapsed' : ''}" id="training-dock" aria-label="快捷试枪台">
      <div class="dock-top-row">
        <div class="dock-categories" role="group" aria-label="按武器类别切换">${categoryButtons}</div>
        <div class="dock-tools">
          <button type="button" class="dock-tool-mode mode-${modeMeta.badge}" data-action="dummy-mode-cycle" title="切换假人行为：静止 / 巡逻 / 跳台身法 / 实战对枪">
            <i class="mode-dot"></i><span id="dummy-mode-label">${modeMeta.label}</span>
          </button>
          <span class="dock-gap-group" role="group" aria-label="一键摆距">
            <button type="button" data-action="training-place" data-preset="0" title="近距 180px (0.14屏) · 适合测霰弹">近</button>
            <button type="button" data-action="training-place" data-preset="1" title="中距 420px (0.33屏) · 适合测步枪/冲锋">中</button>
            <button type="button" data-action="training-place" data-preset="2" title="远距 740px (0.58屏) · 适合测狙击/火箭">远</button>
          </span>
          <button type="button" data-action="training-drop" title="立即在场上投放一把武器空投箱">空投</button>
          <button type="button" data-action="training-refill" title="立即补满弹匣、备弹与炸弹">满弹</button>
          <button type="button" class="dock-tool-hex" data-action="hexes" title="实时选配/切换海克斯强化并在靶场立即生效">⬡ 海克斯</button>
          <button type="button" class="dock-tool-armory" data-action="toggle-armory" title="打开 21 枪可视化军械库对比切换（快捷键 Tab）">军械库 <kbd>Tab</kbd></button>
          <button type="button" data-action="reset-training" title="重置场地并重新倒计时">重置</button>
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
        <canvas class="dock-gun-icon" data-weapon-icon="${currentDef.id}" width="76" height="28"></canvas>
        <span class="weapon-grade grade-ultimate">终极</span>
        <strong>${escapeLabel(currentDef.name)}</strong>
        <small>${ULTIMATE_HINTS[currentDef.id] ?? weaponRole(currentDef.id)}</small>
      </span>`;
  }
  return category.models.map((weapon) => {
    const active = weapon.id === currentId || (currentId === category.family && weapon.id === category.defaultWeapon);
    const gradeKey = weapon.grade ?? 'mid';
    return `<button type="button" class="dock-variant ${active ? 'active' : ''}" data-action="training-weapon" data-weapon="${weapon.id}" aria-pressed="${active}">
      <canvas class="dock-gun-icon" data-weapon-icon="${weapon.id}" width="64" height="24"></canvas>
      <span class="weapon-grade grade-${gradeKey}">${weaponGradeLabel(weapon)}</span>
      <strong>${escapeLabel(weapon.name)}</strong>
      <small>${weaponRole(weapon.id)}</small>
    </button>`;
  }).join('');
}

export function renderArmoryDrawerContent(currentId: WeaponId): string {
  const current = getWeapon(currentId);
  const curMeters = weaponMeters(current);
  const curGrade = current.tier === 'ultimate' ? 'ultimate' : (current.grade ?? 'mid');

  const standardRows = STANDARD_FAMILIES.map((family) => {
    const models = ARMORY_WEAPONS.filter((weapon) => (weapon.family ?? weapon.id) === family.family);
    const cards = models.map((weapon) => renderArmoryCard(weapon, currentId, curMeters)).join('');
    return `
      <div class="armory-family-row">
        <div class="armory-family-label"><kbd>${family.slot}</kbd><span>${family.label}</span></div>
        <div class="armory-family-cards">${cards}</div>
      </div>`;
  }).join('');

  const ultimateCards = ULTIMATE_CATEGORIES.map((cat) => {
    const weapon = cat.models[0]!;
    return renderArmoryCard(weapon, currentId, curMeters, cat.slot);
  }).join('');

  return `
    <div class="armory-panel">
      <div class="armory-header">
        <div class="armory-current">
          <canvas class="armory-hero-icon" data-weapon-icon="${current.id}" width="110" height="40"></canvas>
          <div>
            <div class="armory-title-line">
              <span class="weapon-grade grade-${curGrade}">${current.tier === 'ultimate' ? '终极' : weaponGradeLabel(current)}</span>
              <h3>${escapeLabel(current.name)}</h3>
              <small>弹量 ${ammoText(current)} · 射程 ${Math.round(current.range)}px (${(current.range / 1280).toFixed(2)}屏) · 机动 ${Math.round(weaponMobility(current) * 100)}%</small>
            </div>
            <p>${escapeLabel(ULTIMATE_HINTS[current.id] ?? weaponRole(current.id))}</p>
          </div>
        </div>
        <div class="armory-head-actions">
          <span class="armory-tip">点击任意武器立即装备 · <kbd>Tab</kbd> 收起</span>
          <button type="button" class="armory-close" data-action="close-armory" aria-label="关闭军械库">✕</button>
        </div>
      </div>
      <div class="armory-grid">
        <div class="armory-standard">${standardRows}</div>
        <div class="armory-ultimates">
          <div class="armory-ult-head">终极武器 · 特殊机制</div>
          <div class="armory-ult-cards">${ultimateCards}</div>
        </div>
      </div>
    </div>`;
}

function renderArmoryCard(
  weapon: WeaponDefinition,
  currentId: WeaponId,
  baseline: { power: number; rate: number; range: number; mobility: number },
  slotHint?: number,
): string {
  const active = weapon.id === currentId;
  const meters = weaponMeters(weapon);
  const gradeKey = weapon.tier === 'ultimate' ? 'ultimate' : (weapon.grade ?? 'mid');
  const diffClass = (val: number, base: number): string => (val > base + 4 ? 'up' : val < base - 4 ? 'down' : '');
  const bar = (label: string, val: number, base: number): string => `
    <div class="armory-bar ${diffClass(val, base)}">
      <span>${label}</span>
      <div><i style="width:${val}%"></i></div>
    </div>`;

  return `
    <button type="button" class="armory-card ${active ? 'active' : ''} ${weapon.tier === 'ultimate' ? 'ultimate' : ''}" data-action="armory-pick" data-weapon="${weapon.id}">
      <div class="armory-card-top">
        <span class="weapon-grade grade-${gradeKey}">${weapon.tier === 'ultimate' ? (slotHint ? `${slotHint} 终极` : '终极') : weaponGradeLabel(weapon)}</span>
        <strong>${escapeLabel(weapon.name)}</strong>
        <span class="armory-ammo">${ammoText(weapon)}</span>
      </div>
      <canvas class="armory-card-icon" data-weapon-icon="${weapon.id}" width="96" height="34"></canvas>
      <div class="armory-bars">
        ${bar('威力', meters.power, baseline.power)}
        ${bar('射速', meters.rate, baseline.rate)}
        ${bar('射程', meters.range, baseline.range)}
        ${bar('机动', meters.mobility, baseline.mobility)}
      </div>
    </button>`;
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
    <span>命中 <b>${telemetry.hits}</b></span>
    <span>击出 <b>${telemetry.ringouts}</b></span>`;
}
