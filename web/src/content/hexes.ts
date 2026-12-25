import type { HexDefinition, HexId, HexTier } from '../game/core/types';

export const MAX_HEX_SLOTS = 3;
export const MAX_PRISMATIC_HEXES = 1;

/** Stable protocol/storage order (index 0..11 matches Rust `HexId::from_index`). */
export const HEX_IDS: readonly HexId[] = [
  'arsenal-drop',
  'triple-jump',
  'glass-cannon',
  'martyrdom-nova',
  'last-mag-surge',
  'longshot-grow',
  'bounty-rampage',
  'clutch-anchor',
  'sleight-of-hand',
  'steady-stance',
  'bomb-belt',
  'rapid-trigger',
];

export const HEX_TIER_LABELS: Readonly<Record<HexTier, string>> = {
  prismatic: '棱彩',
  gold: '黄金',
  silver: '白银',
};

export const HEX_CATALOG: readonly HexDefinition[] = [
  // ---- 棱彩（规则颠覆，限携 1 个） ----
  {
    id: 'arsenal-drop',
    name: '天降军火',
    tier: 'prismatic',
    tag: '军火保底',
    summary: '每 12 秒自动获赠随机武器，第 3 把必为终极武器',
    detail: '每 12 秒自动装备一把满弹随机标准武器；累计每获得第 3 把时，必定升级为加特林 / 重炮狙击枪 / 地狱火箭筒之一。',
    accent: '#e879f9',
  },
  {
    id: 'triple-jump',
    name: '御风三段',
    tier: 'prismatic',
    tag: '空中霸权',
    summary: '解锁三段跳，跳跃高度 +10%、移速 +8%',
    detail: '空中最大跳跃次数从 2 次提升至 3 次，同时获得 +10% 跳跃力与 +8% 移动速度，被打飞边缘也能极限杀回。',
    accent: '#67e8f9',
  },
  {
    id: 'glass-cannon',
    name: '玻璃大炮',
    tier: 'prismatic',
    tag: '极限爆发',
    summary: '全武器击退 +35%、弹速 +15%，自身受击退 +28%',
    detail: '大幅放大你造成的所有子弹与爆炸击退并加快弹速，但自己挨打时也会飞得更远——高风险高回报。',
    accent: '#fb7185',
  },
  {
    id: 'martyrdom-nova',
    name: '绝境核爆',
    tier: 'prismatic',
    tag: '震荡反杀',
    summary: '换弹完成震飞近敌，出界瞬间引爆强力冲击波',
    detail: '每次换弹完成释放 165 px 震荡波（950 冲量）弹开贴身对手；出界瞬间释放 240 px 核爆（1600 冲量）拉追击者垫背，自身免疫。',
    accent: '#f472b6',
  },

  // ---- 黄金（流派核心） ----
  {
    id: 'last-mag-surge',
    name: '决胜末弹',
    tier: 'gold',
    tag: '尾弹终结',
    summary: '弹匣最后 25%（至少 2 发）化为金色过载弹，击退 +45%',
    detail: '弹匣进入尾段时子弹获得 +45% 击退加成（单发火箭/双管霰弹为最后 1 发），把每梭子的收尾变成处决技。',
    accent: '#facc15',
  },
  {
    id: 'longshot-grow',
    name: '越飞越狠',
    tier: 'gold',
    tag: '远距蓄能',
    summary: '子弹飞行越远击退越重，最远可叠加至 +42%',
    detail: '子弹飞行超过 200 px 后持续蓄能，在 750 px 处达到 +42% 击退加成，跨平台对枪与远程抽射收益拉满。',
    accent: '#f59e0b',
  },
  {
    id: 'bounty-rampage',
    name: '越战越勇',
    tier: 'gold',
    tag: '击出滚雪球',
    summary: '击出对手立刻满弹、+1 炸弹，并获 6 秒狂热（射速 +22% / 移速 +10%）',
    detail: '每次完成击出（KO）瞬间补满当前武器弹匣、额外获得 1 颗炸弹，进入 6 秒狂热状态持续追击。',
    accent: '#fb923c',
  },
  {
    id: 'clutch-anchor',
    name: '背水一战',
    tier: 'gold',
    tag: '边缘反杀',
    summary: '靠近边界或受重击时，受击退 -28% 且反击击退 +25%',
    detail: '处于左右危险边缘（x < 220 或 x > 1060）或承受高冲量（≥ 500）时激活磐石反击，绝境越硬越猛。',
    accent: '#eab308',
  },

  // ---- 白银（稳健机制） ----
  {
    id: 'sleight-of-hand',
    name: '快手装填',
    tier: 'silver',
    tag: '高速换弹',
    summary: '换弹时间 -35%，换弹完成瞬间削减自身 35% 水平击退',
    detail: '大幅缩短火力真空期，换弹完成的一瞬间立刻卸掉 35% 当前水平击退冲量，迅速稳住站位。',
    accent: '#cbd5e1',
  },
  {
    id: 'steady-stance',
    name: '重装下盘',
    tier: 'silver',
    tag: '稳枪抗推',
    summary: '全武器自身后坐力 -45%，站立地面时受击退 -14%',
    detail: '大幅抑制 AKM、重狙与加特林的自推后坐力，且双脚踩地时额外减免 14% 受到的击退。',
    accent: '#94a3b8',
  },
  {
    id: 'bomb-belt',
    name: '爆破腰带',
    tier: 'silver',
    tag: '手雷大师',
    summary: '每命 +3 炸弹、冷却 -30%、爆炸半径 +18%、自伤击退减半',
    detail: '将投弹变成主力控场手段，更快频率、更大爆破覆盖，且己方炸弹对自己的冲击再降 50%。',
    accent: '#a7f3d0',
  },
  {
    id: 'rapid-trigger',
    name: '超频扳机',
    tier: 'silver',
    tag: '极速弹幕',
    summary: '全武器射击间隔 -14%、子弹初速 +12%',
    detail: '全面加快所有武器的开火节奏与子弹飞行速度，移动交火更易命中、压制更密。',
    accent: '#bae6fd',
  },
];

export interface HexPreset {
  id: string;
  name: string;
  tagline: string;
  hexes: readonly HexId[];
}

export const HEX_PRESETS: readonly HexPreset[] = [
  {
    id: 'arsenal-rush',
    name: '军火狂潮',
    tagline: '定时刷枪 + 终极保底 + 快换压制',
    hexes: ['arsenal-drop', 'bounty-rampage', 'sleight-of-hand'],
  },
  {
    id: 'sky-assassin',
    name: '御风刺客',
    tagline: '三段跳机动 + 尾弹收割 + 超频弹幕',
    hexes: ['triple-jump', 'last-mag-surge', 'rapid-trigger'],
  },
  {
    id: 'rail-sniper',
    name: '玻璃重炮',
    tagline: '极高击退 + 越飞越狠 + 稳枪后坐',
    hexes: ['glass-cannon', 'longshot-grow', 'steady-stance'],
  },
  {
    id: 'blast-maniac',
    name: '爆破狂徒',
    tagline: '换弹震荡 + 绝境核爆 + 炸弹腰带',
    hexes: ['martyrdom-nova', 'clutch-anchor', 'bomb-belt'],
  },
];

const HEX_BY_ID: Readonly<Record<HexId, HexDefinition>> = Object.fromEntries(
  HEX_CATALOG.map((hex) => [hex.id, hex]),
) as Record<HexId, HexDefinition>;

export function isHexId(value: unknown): value is HexId {
  return typeof value === 'string' && value in HEX_BY_ID;
}

export function getHex(id: HexId): HexDefinition {
  return HEX_BY_ID[id];
}

export function hexIndex(id: HexId): number {
  return HEX_IDS.indexOf(id);
}

export function hexFromIndex(index: number): HexId | null {
  return HEX_IDS[index] ?? null;
}

/** Deduplicates, filters invalid ids, enforces max 3 slots and max 1 prismatic augment. */
export function normalizeHexLoadout(value: unknown, fallback: readonly HexId[] = []): HexId[] {
  const source = Array.isArray(value) ? value : fallback;
  const result: HexId[] = [];
  let prismatics = 0;
  for (const entry of source) {
    if (!isHexId(entry) || result.includes(entry)) continue;
    const def = HEX_BY_ID[entry];
    if (def.tier === 'prismatic') {
      if (prismatics >= MAX_PRISMATIC_HEXES) continue;
      prismatics += 1;
    }
    result.push(entry);
    if (result.length >= MAX_HEX_SLOTS) break;
  }
  return result;
}

export function hasHex(hexes: readonly HexId[] | undefined, id: HexId): boolean {
  return Boolean(hexes && hexes.includes(id));
}
