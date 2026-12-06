import {
  PISTOL_WEAPONS, weaponBurstImpulse, weaponGradeLabel, weaponRole, weaponSustainedImpulse, weaponWeightPenalty,
} from '../../content/weapons';
import { weaponMobility } from '../../game/core/types';
import type { HumanSlot, PistolId, WeaponDefinition } from '../../game/core/types';
import { createWeaponIconCanvas } from '../../presentation/WeaponArt';
import { escapeLabel } from '../format';
import './sidearm.css';

const PISTOL_NOTES: Record<PistolId, string> = {
  pistol: '最稳健的默认副武器，12 发弹匣与均衡移速适合各种地图。',
  p1911: '最轻便的随身手枪，仅 -2% 负重影响，适合高频走位与快节奏点射。',
  deagle: '重型手炮，单发击退高达 620，代价是较慢射速与 -7% 动作负重。',
};

function weightLabel(weapon: WeaponDefinition): string {
  const penalty = weaponWeightPenalty(weapon);
  const mobility = Math.round(weaponMobility(weapon) * 100);
  return penalty > 0 ? `机动 ${mobility}%（负重 -${penalty}%）` : '机动 100%（无负重）';
}

export function sidearmPicker(slot: HumanSlot, selected: PistolId, nextRound: boolean): string {
  const cards = PISTOL_WEAPONS.map((weapon) => {
    const id = weapon.id as PistolId;
    const active = id === selected;
    const burst = weaponBurstImpulse(weapon);
    const sustained = weaponSustainedImpulse(weapon);
    const burstWidth = Math.max(8, Math.min(100, Math.round(burst / 7)));
    const sustainedWidth = Math.max(8, Math.min(100, Math.round(sustained / 18)));
    const mobilityPct = Math.round(weaponMobility(weapon) * 100);
    const magazine = weapon.maxAmmo === null ? '∞' : `${weapon.maxAmmo} / ∞`;
    const gradeKey = weapon.grade ?? 'mid';
    return `
      <article class="sidearm-card ${active ? 'active' : ''}" data-sidearm-card="${id}">
        <button type="button" class="sidearm-select" data-action="select-sidearm" data-sidearm="${id}" aria-pressed="${active}">
          <div class="sidearm-head">
            <div>
              <div class="sidearm-title-row"><strong>${escapeLabel(weapon.name)}</strong><span class="weapon-grade grade-${gradeKey}">${weaponGradeLabel(weapon)}</span></div>
              <small>${weaponRole(id)}</small>
            </div>
            <span class="sidearm-badge">${active ? '✓ 已携带' : '选择携带'}</span>
          </div>
          <canvas class="sidearm-art" data-sidearm-art="${id}" width="160" height="64" aria-label="${escapeLabel(weapon.name)} 轮廓"></canvas>
          <p class="sidearm-note">${PISTOL_NOTES[id]}</p>
          <div class="sidearm-stats">
            <span>弹匣 <b>${magazine}</b></span>
            <span>换弹 <b>${weapon.reloadTime ?? '—'}s</b></span>
            <span>射速 <b>${Math.round(weapon.interval * 1000)}ms</b></span>
            <span>射程 <b>${weapon.range}px</b></span>
            <span>击退 <b>${weapon.knockback}</b></span>
            <span>后坐 <b>${weapon.recoil}${weapon.recoilY ? ` / ${weapon.recoilY}` : ''}</b></span>
          </div>
          <div class="sidearm-bars">
            <div class="sidearm-bar mobility"><span>${weightLabel(weapon)}</span><i><b style="width:${mobilityPct}%"></b></i></div>
            <div class="sidearm-bar"><span>单发击退 ${burst}</span><i><b style="width:${burstWidth}%"></b></i></div>
            <div class="sidearm-bar sustained"><span>持续压制 ${sustained}/s</span><i><b style="width:${sustainedWidth}%"></b></i></div>
          </div>
        </button>
        <div class="sidearm-card-footer">
          <button type="button" class="sidearm-try" data-action="train-weapon" data-weapon="${id}">去训练场试枪 ↗</button>
        </div>
      </article>`;
  }).join('');

  return `
    <div class="studio-toolbar">
      <div class="player-tabs" role="group" aria-label="选择配置随身手枪的玩家">
        ${([1, 2] as const).map((id) => `<button type="button" data-action="sidearm-slot" data-slot="${id}" aria-pressed="${slot === id}" class="${slot === id ? 'active' : ''}">P${id} <span>玩家 ${id}</span></button>`).join('')}
      </div>
      <span class="saved-note"><i></i> 自动保存${nextRound ? ' · 下局生效' : ''}</span>
    </div>
    <p class="dialog-copy sidearm-intro">所有手枪均为初始可携带的随身副武器：<b>保留弹匣与换弹，备弹无限</b>。枪械重量会轻微降低移动与跳跃起落速度，但<b>跳跃高度严格不变</b>。</p>
    <div class="sidearm-grid" role="group" aria-label="选择随身手枪">${cards}</div>
    <div class="studio-footer">
      <p>开局、复活以及空投主武器打空后，都会自动切回你携带的随身手枪。</p>
      <button type="button" class="start-button" data-action="close"><span>确认携带</span><span>✓</span></button>
    </div>`;
}

export function drawSidearmPreviews(root: HTMLElement): void {
  for (const canvas of root.querySelectorAll<HTMLCanvasElement>('[data-sidearm-art]')) {
    const id = canvas.dataset.sidearmArt as PistolId | undefined;
    if (!id) continue;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const icon = createWeaponIconCanvas(id);
    ctx.drawImage(icon, 0, 0, canvas.width, canvas.height);
  }
}
