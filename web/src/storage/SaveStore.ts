import { normalizeAppearance, presetAppearance } from '../content/appearances';
import { cloneBindings, normalizeBindings } from '../content/controls';
import type { KeyBindings } from '../content/controls';
import { cloneCustomMatch, normalizeCustomMatch } from '../content/matches';
import type { CustomMatchSettings } from '../content/matches';
import { isMapId } from '../content/maps';
import { CAMPAIGN_LEVELS, campaignScore, defaultCampaignProgress, getCampaignLevel, normalizeCampaignProgress } from '../content/campaign';
import type { CampaignProgress } from '../content/campaign';
import { TRAINING_TASKS } from '../content/tutorial';
import { normalizeMusic } from '../content/music';
import type { MusicSettings } from '../content/music';
import { normalizeHexLoadout } from '../content/hexes';
import { normalizePistolId } from '../content/weapons';
import type {
  CharacterAppearance, GameMode, HexId, HumanSlot, MatchResult, PistolId, TrainingTaskId,
} from '../game/core/types';

export const SAVE_VERSION = 2;
export const RECENT_RESULT_LIMIT = 20;

export interface SaveData {
  version: typeof SAVE_VERSION;
  settings: { volume: number; reducedMotion: boolean; music: MusicSettings };
  lastMode: GameMode;
  stats: { completed: number; p1Wins: number; p2Wins: number; draws: number };
  lastResultId: string | null;
  selectedMapId: string;
  appearances: Record<HumanSlot, CharacterAppearance>;
  sidearms: Record<HumanSlot, PistolId>;
  hexes: Record<HumanSlot, HexId[]>;
  bindings: KeyBindings;
  customMatch: CustomMatchSettings;
  trainingCompleted: TrainingTaskId[];
  /** One-time training onboarding; old v2 saves without it default to false. */
  trainingIntroSeen: boolean;
  /** Campaign progress is submitted separately from casual match stats. */
  campaign: CampaignProgress;
  /** Bounded recent IDs; handles interleaved duplicates without claiming full history. */
  recentResults: string[];
}

export interface StoragePort {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}
export const SAVE_KEY = 'gun-brawl:save:v1';
const defaults = (): SaveData => ({
  version: SAVE_VERSION, settings: { volume: 0.35, reducedMotion: false, music: normalizeMusic(null) },
  lastMode: 'duel-ai', stats: { completed: 0, p1Wins: 0, p2Wins: 0, draws: 0 }, lastResultId: null,
  selectedMapId: 'sky-citadel', appearances: { 1: presetAppearance('cowboy'), 2: presetAppearance('ronin') },
  sidearms: { 1: 'pistol', 2: 'pistol' },
  hexes: { 1: [], 2: [] },
  bindings: cloneBindings(), customMatch: cloneCustomMatch(), trainingCompleted: [], trainingIntroSeen: false,
  campaign: defaultCampaignProgress(), recentResults: [],
});

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
const count = (value: unknown): number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
export const isGameMode = (value: unknown): value is GameMode =>
  value === 'duel-ai' || value === 'local-duel' || value === 'training' || value === 'custom' || value === 'campaign';

export class SaveStore {
  readonly data: SaveData;
  available = true;

  constructor(private readonly storage: StoragePort | null) {
    this.data = defaults();
    if (!storage) { this.available = false; return; }
    try {
      const raw = storage.getItem(SAVE_KEY);
      if (!raw) return;
      const parsed = record(JSON.parse(raw));
      if (parsed.version !== 1 && parsed.version !== SAVE_VERSION) return;
      this.data.version = SAVE_VERSION;
      const settings = record(parsed.settings);
      const stats = record(parsed.stats);
      if (typeof settings.volume === 'number' && Number.isFinite(settings.volume)) this.data.settings.volume = Math.max(0, Math.min(1, settings.volume));
      if (typeof settings.reducedMotion === 'boolean') this.data.settings.reducedMotion = settings.reducedMotion;
      this.data.settings.music = normalizeMusic(settings.music);
      if (isGameMode(parsed.lastMode)) this.data.lastMode = parsed.lastMode;
      this.data.stats = { completed: count(stats.completed), p1Wins: count(stats.p1Wins), p2Wins: count(stats.p2Wins), draws: count(stats.draws) };
      if (typeof parsed.lastResultId === 'string') this.data.lastResultId = parsed.lastResultId;
      if (isMapId(parsed.selectedMapId)) this.data.selectedMapId = parsed.selectedMapId;
      const appearances = record(parsed.appearances);
      this.data.appearances[1] = normalizeAppearance(appearances['1'], this.data.appearances[1]);
      this.data.appearances[2] = normalizeAppearance(appearances['2'], this.data.appearances[2]);
      const sidearms = record(parsed.sidearms);
      this.data.sidearms[1] = normalizePistolId(sidearms['1'], this.data.sidearms[1]);
      this.data.sidearms[2] = normalizePistolId(sidearms['2'], this.data.sidearms[2]);
      const hexes = record(parsed.hexes);
      this.data.hexes[1] = normalizeHexLoadout(hexes['1'], this.data.hexes[1]);
      this.data.hexes[2] = normalizeHexLoadout(hexes['2'], this.data.hexes[2]);
      this.data.bindings = normalizeBindings(parsed.bindings);
      this.data.customMatch = normalizeCustomMatch(parsed.customMatch);
      this.data.trainingIntroSeen = parsed.trainingIntroSeen === true;
      const trainingIds = new Set(TRAINING_TASKS.map((task) => task.id));
      if (Array.isArray(parsed.trainingCompleted)) {
        this.data.trainingCompleted = [
          ...new Set(parsed.trainingCompleted.filter((id): id is TrainingTaskId => typeof id === 'string' && trainingIds.has(id as TrainingTaskId))),
        ];
      }
      // v1 only kept the last result; seed the bounded history from it.
      const recent = Array.isArray(parsed.recentResults)
        ? parsed.recentResults.filter((id): id is string => typeof id === 'string')
        : typeof parsed.lastResultId === 'string' ? [parsed.lastResultId] : [];
      this.data.recentResults = [...new Set(recent)].slice(0, RECENT_RESULT_LIMIT);
      if (!this.data.lastResultId && this.data.recentResults.length) this.data.lastResultId = this.data.recentResults[0]!;
      this.data.campaign = normalizeCampaignProgress(parsed.campaign);
    } catch (error) { this.available = error instanceof SyntaxError; }
  }

  persist(): void {
    try {
      if (!this.storage) throw new Error('Storage unavailable');
      this.storage.setItem(SAVE_KEY, JSON.stringify(this.data));
      this.available = true;
    } catch { this.available = false; }
  }

  recordResult(result: MatchResult): void {
    if (result.mode === 'training' || result.mode === 'campaign' || this.data.recentResults.includes(result.id)) return;
    this.data.recentResults = [result.id, ...this.data.recentResults].slice(0, RECENT_RESULT_LIMIT);
    this.data.lastResultId = result.id;
    this.data.stats.completed++;
    if (result.winner === 'p1') this.data.stats.p1Wins++;
    else if (result.winner === 'p2') this.data.stats.p2Wins++;
    else if (result.winner === null) this.data.stats.draws++;
    this.persist();
  }

  /** A campaign win unlocks the next level; losses and draws never advance. */
  recordCampaignResult(result: MatchResult): boolean {
    if (result.mode !== 'campaign' || !result.campaignLevelId) return false;
    const level = getCampaignLevel(result.campaignLevelId);
    if (!level || result.winner !== 'p1') return false;
    if (this.data.recentResults.includes(result.id)) return false;
    this.data.recentResults = [result.id, ...this.data.recentResults].slice(0, RECENT_RESULT_LIMIT);
    this.data.lastResultId = result.id;
    const nextIndex = Math.min(CAMPAIGN_LEVELS.length, level.order + 1);
    this.data.campaign.unlocked = Math.max(this.data.campaign.unlocked, nextIndex);
    if (!this.data.campaign.completed.includes(level.id)) this.data.campaign.completed.push(level.id);
    this.data.campaign.bestScores[level.id] = Math.max(this.data.campaign.bestScores[level.id] ?? 0, campaignScore(result));
    this.persist();
    return true;
  }

  /** Clears the namespace and all in-memory fields; failure still leaves defaults usable. */
  clear(): void {
    try {
      this.storage?.removeItem?.(SAVE_KEY);
      this.available = true;
    } catch {
      this.available = false;
    }
    const fresh = defaults();
    this.data.version = fresh.version;
    this.data.settings = fresh.settings;
    this.data.lastMode = fresh.lastMode;
    this.data.stats = fresh.stats;
    this.data.lastResultId = fresh.lastResultId;
    this.data.selectedMapId = fresh.selectedMapId;
    this.data.appearances = fresh.appearances;
    this.data.sidearms = fresh.sidearms;
    this.data.hexes = fresh.hexes;
    this.data.bindings = fresh.bindings;
    this.data.customMatch = fresh.customMatch;
    this.data.trainingCompleted = fresh.trainingCompleted;
    this.data.trainingIntroSeen = fresh.trainingIntroSeen;
    this.data.campaign = fresh.campaign;
    this.data.recentResults = fresh.recentResults;
    this.persist();
  }
}

export function browserStorage(): StoragePort | null {
  try { return window.localStorage; } catch { return null; }
}
