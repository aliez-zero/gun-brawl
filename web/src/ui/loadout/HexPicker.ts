import {
  getHex, HEX_CATALOG, HEX_PRESETS, HEX_TIER_LABELS, MAX_HEX_SLOTS, MAX_PRISMATIC_HEXES,
} from '../../content/hexes';
import type { HexDefinition, HexId, HexTier, HumanSlot } from '../../game/core/types';
import { escapeLabel } from '../format';
import './hex.css';

const TIER_ORDER: readonly HexTier[] = ['prismatic', 'gold', 'silver'];

const TIER_HINTS: Record<HexTier, string> = {
  prismatic: `规则颠覆级强化 · 每名玩家最多携带 ${MAX_PRISMATIC_HEXES} 个（点击新棱彩自动替换）`,
  gold: '核心流派引擎 · 自由搭配触发循环与高额收益',
  silver: '稳健手感与经济强化 · 全面补足基础短板',
};

const HEX_GLYPHS: Record<HexId, string> = {
  'arsenal-drop': 'M12 3L19 7V15L12 19L5 15V7L12 3ZM12 7V15M8 11H16',
  'triple-jump': 'M6 16L12 11L18 16M6 11L12 6L18 11M6 21L12 16L18 21',
  'glass-cannon': 'M4 12H16M13 7L19 12L13 17M4 8L8 12L4 16',
  'martyrdom-nova': 'M12 3V7M12 17V21M3 12H7M17 12H21M5.6 5.6L8.5 8.5M15.5 15.5L18.4 18.4M18.4 5.6L15.5 8.5M8.5 15.5L5.6 18.4',
  'last-mag-surge': 'M7 5H17V15L12 20L7 15V5ZM10 9H14M10 13H14',
  'longshot-grow': 'M4 12H20M15 7L20 12L15 17M9 9V15',
  'bounty-rampage': 'M12 3L14.5 9L21 9.5L16 14L17.5 20.5L12 17L6.5 20.5L8 14L3 9.5L9.5 9L12 3Z',
  'clutch-anchor': 'M12 3L19 6V12C19 16.5 15.8 19.6 12 21C8.2 19.6 5 16.5 5 12V6L12 3Z',
  'sleight-of-hand': 'M17 7A7 7 0 1 0 19 12M17 3V7H13',
  'steady-stance': 'M4 18H20M7 18L9 9H15L17 18M12 4V9',
  'bomb-belt': 'M12 9A5.5 5.5 0 1 0 12 20A5.5 5.5 0 1 0 12 9ZM14 7L16.5 4.5M18 3L19.5 4.5',
  'rapid-trigger': 'M13 2L5 14H12L11 22L19 10H12L13 2Z',
};

function hexIconSvg(hex: HexDefinition): string {
  const path = HEX_GLYPHS[hex.id];
  return `<svg class="hex-svg" viewBox="0 0 24 24" aria-hidden="true">
    <polygon class="hex-frame" points="12,1.5 21,6.7 21,17.3 12,22.5 3,17.3 3,6.7" />
    <path class="hex-glyph" d="${path}" />
  </svg>`;
}

export function toggleHexInLoadout(current: readonly HexId[], target: HexId): HexId[] {
  if (current.includes(target)) {
    return current.filter((id) => id !== target);
  }
  const def = getHex(target);
  let next = [...current];
  if (def.tier === 'prismatic') {
    next = next.filter((id) => getHex(id).tier !== 'prismatic');
  }
  if (next.length >= MAX_HEX_SLOTS) {
    next = next.slice(0, MAX_HEX_SLOTS - 1);
  }
  return [...next, target];
}

export function hexPicker(slot: HumanSlot, selected: readonly HexId[], nextRound: boolean, inTraining = false): string {
  const slotsHtml = Array.from({ length: MAX_HEX_SLOTS }, (_, index) => {
    const id = selected[index];
    if (!id) {
      return `<div class="hex-slot empty"><span>槽位 ${index + 1}</span><small>点击下方卡片装备</small></div>`;
    }
    const hex = getHex(id);
    return `
      <button type="button" class="hex-slot filled tier-${hex.tier}" data-action="toggle-hex" data-hex="${hex.id}" title="点击卸下 ${escapeLabel(hex.name)}">
        <span class="hex-slot-tier">${HEX_TIER_LABELS[hex.tier]}</span>
        <strong>${escapeLabel(hex.name)}</strong>
        <small>${escapeLabel(hex.tag)} · 卸下 ×</small>
      </button>`;
  }).join('');

  const presetsHtml = HEX_PRESETS.map((preset) => {
    const active = preset.hexes.length === selected.length && preset.hexes.every((id) => selected.includes(id));
    return `
      <button type="button" class="hex-preset-btn ${active ? 'active' : ''}" data-action="apply-hex-preset" data-preset="${preset.id}">
        <strong>${escapeLabel(preset.name)}</strong>
        <small>${escapeLabel(preset.tagline)}</small>
      </button>`;
  }).join('');

  const sectionsHtml = TIER_ORDER.map((tier) => {
    const items = HEX_CATALOG.filter((hex) => hex.tier === tier);
    const cards = items.map((hex) => {
      const active = selected.includes(hex.id);
      return `
        <button type="button" class="hex-card tier-${hex.tier} ${active ? 'active' : ''}" data-action="toggle-hex" data-hex="${hex.id}" aria-pressed="${active}" style="--hex-accent:${hex.accent}">
          <div class="hex-card-head">
            ${hexIconSvg(hex)}
            <div class="hex-card-title">
              <div class="hex-title-line">
                <strong>${escapeLabel(hex.name)}</strong>
                <span class="hex-tier-pill tier-${hex.tier}">${HEX_TIER_LABELS[hex.tier]}</span>
              </div>
              <small>${escapeLabel(hex.tag)}</small>
            </div>
            <span class="hex-pick-state">${active ? '✓ 已带' : '+ 携带'}</span>
          </div>
          <p class="hex-summary">${escapeLabel(hex.summary)}</p>
          <p class="hex-detail">${escapeLabel(hex.detail)}</p>
        </button>`;
    }).join('');
    return `
      <section class="hex-tier-section">
        <div class="hex-tier-head tier-${tier}">
          <span>${HEX_TIER_LABELS[tier]}海克斯</span>
          <small>${TIER_HINTS[tier]}</small>
        </div>
        <div class="hex-grid">${cards}</div>
      </section>`;
  }).join('');

  return `
    <div class="studio-toolbar">
      <div class="player-tabs" role="group" aria-label="选择配置海克斯的玩家">
        ${([1, 2] as const).map((id) => `<button type="button" data-action="hex-slot" data-slot="${id}" aria-pressed="${slot === id}" class="${slot === id ? 'active' : ''}">P${id} <span>玩家 ${id}</span></button>`).join('')}
      </div>
      <div class="hex-toolbar-right">
        <button type="button" class="link-button" data-action="clear-hexes">清空槽位</button>
        <span class="saved-note"><i></i> ${inTraining ? '实时生效' : `自动保存${nextRound ? ' · 下局生效' : ''}`}</span>
      </div>
    </div>
    <div class="hex-equipped-bar" aria-label="已装备海克斯槽位">${slotsHtml}</div>
    <div class="hex-presets-row" role="group" aria-label="推荐流派预设">
      <span class="hex-presets-label">推荐流派</span>
      ${presetsHtml}
    </div>
    <div class="hex-catalog">${sectionsHtml}</div>
    <div class="studio-footer">
      <p>最多携带 ${MAX_HEX_SLOTS} 个海克斯（棱彩限 ${MAX_PRISMATIC_HEXES} 个），支持人机、同屏双人、战役、训练场与联机对战全部生效。</p>
      <button type="button" class="start-button" data-action="close"><span>确认携带（${selected.length}/${MAX_HEX_SLOTS}）</span><span>✓</span></button>
    </div>`;
}
