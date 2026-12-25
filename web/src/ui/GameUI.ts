import { BINDING_ACTIONS, cloneBindings, keyLabel, rebind } from '../content/controls';
import type { ControlAction, KeyBindings } from '../content/controls';
import { MatchHUD, matchLabel } from './MatchHUD';
import {
  ARMORY_WEAPONS, ULTIMATE_WEAPONS, getWeapon, isPistolId, weaponBurstImpulse, weaponGradeLabel, weaponRole,
  weaponSustainedImpulse, weaponWeightPenalty,
} from '../content/weapons';
import { createWeaponIconCanvas } from '../presentation/WeaponArt';
import { DIFFICULTY_LABELS, MODE_LABELS } from '../content/matches';
import type { CustomMatchSettings } from '../content/matches';
import { customMatchForm, readCustomSettings, refreshCustomValidation } from './CustomMatchForm';
import { escapeLabel, formatTime } from './format';
import { APPEARANCE_PRESETS, isCharacterStyle, normalizeAppearance, presetAppearance } from '../content/appearances';
import { CAMPAIGN_LEVELS, getCampaignLevel } from '../content/campaign';
import type { CampaignProgress } from '../content/campaign';
import { getArena, isMapId } from '../content/maps';
import { getHex, HEX_PRESETS, isHexId, MAX_HEX_SLOTS } from '../content/hexes';
import { weaponMobility } from '../game/core/types';
import type { BattleEvent, CharacterAppearance, GameMode, HexId, HumanSlot, MatchResult, MatchState, PistolId, WeaponId } from '../game/core/types';
import { isGameMode } from '../storage/SaveStore';
import type { SaveData } from '../storage/SaveStore';
import { appearanceEditor, drawAppearancePreviews } from './appearance/AppearanceEditor';
import { stopAppearancePreview } from './appearance/AppearanceMotionPreview';
import { drawSidearmPreviews, sidearmPicker } from './loadout/SidearmPicker';
import { hexPicker, toggleHexInLoadout } from './loadout/HexPicker';
import { drawMapPreviews, mapPicker } from './maps/MapPicker';
import type { DeepSeekInfo, DeepSeekStatus } from '../adapters/ai/DeepSeekClient';
import { deepSeekSetup } from './DeepSeekSetup';
import { isMusicTrack } from '../content/music';
import type { MusicSettings } from '../content/music';
import type { MusicStatus } from '../presentation/music/MusicPlayer';
import { musicSettings, musicStatusText } from './audio/MusicSettings';
import { onlineLobbyHtml } from './OnlineLobby';
import type { RoomView } from '../net/protocol';
import './deepseek.css';
import './audio/music.css';
import './online.css';

export interface UIActions {
  deepseek: () => void;
  startDeepSeek: () => void;
  start: (mode: GameMode) => void;
  pause: () => void;
  resume: () => void;
  restart: () => void;
  menu: () => void;
  settings: () => void;
  help: () => void;
  appearance: () => void;
  sidearms: () => void;
  hexes: () => void;
  maps: () => void;
  close: () => void;
  setAppearance: (slot: HumanSlot, look: CharacterAppearance) => void;
  setSidearm: (slot: HumanSlot, id: PistolId) => void;
  setHexes: (slot: HumanSlot, hexes: HexId[]) => void;
  setMap: (id: string) => void;
  setVolume: (volume: number) => void;
  setMusic: (settings: Partial<MusicSettings>) => void;
  toggleMusic: () => void;
  setReducedMotion: (value: boolean) => void;
  setBindings: (bindings: KeyBindings) => void;
  startCustom: (settings: CustomMatchSettings) => void;
  resetTraining: () => void;
  setDummyMoving: (value: boolean) => void;
  setTrainingDummyMode: (mode: number) => void;
  placeTrainingDummy: (preset: number) => void;
  spawnTrainingDrop: () => void;
  selectTrainingWeapon: (weaponId: WeaponId) => void;
  refillTraining: () => void;
  startTrainingWeapon: (weaponId: WeaponId) => void;
  dismissTrainingIntro: () => void;
  encyclopedia: () => void;
  clearSave: () => void;
  selectCampaign: (levelId: string) => void;
  nextCampaign: () => void;
  campaignSelect: () => void;
  online: () => void;
  onlineCreate: (name: string, map: string, stocks: number, duration: number) => void;
  onlineJoin: (name: string, code: string) => void;
  onlineReady: (ready: boolean) => void;
  onlineStart: () => void;
  onlineLeave: () => void;
  onlineRematch: () => void;
  onlineBot: (slot: number) => void;
}

export class GameUI {
  private readonly overlay: HTMLElement;
  private readonly footer: HTMLElement;
  private readonly status: HTMLElement;
  private readonly toast: HTMLElement;
  private selected: GameMode;
  private readonly hud: MatchHUD;
  private ready = false;
  private editingSlot: HumanSlot = 1;
  private editNextRound = false;
  private editInTraining = false;
  private readonly mapLabel: HTMLElement;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingBinding: { slot: HumanSlot; action: ControlAction } | null = null;
  private readonly listeners = new AbortController();
  private musicState: MusicStatus = { track: 'menu', state: 'waiting' };

  constructor(private readonly root: HTMLElement, private readonly actions: UIActions, private readonly save: SaveData) {
    this.selected = save.lastMode;
    root.innerHTML = `
      <div class="app-shell">
        <header class="site-header">
          <a class="brand" href="#" aria-label="混枪大乱战，返回主菜单" data-action="menu">
            <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
            <span>混枪大乱战<small>GUN BRAWL / LOCAL ARENA</small></span>
          </a>
          <nav aria-label="游戏导航">
            <span class="build-tag"><i></i> READY TO RUMBLE</span>
            <button type="button" class="text-button music-toggle" data-action="toggleMusic" aria-pressed="${save.settings.music.enabled}" aria-label="${save.settings.music.enabled ? '关闭' : '开启'}背景音乐"><span class="music-icon" aria-hidden="true">♫</span><span class="music-toggle-label">音乐</span></button>
            <button type="button" class="text-button" data-action="appearance">角色外观 <span aria-hidden="true">✦</span></button>
            <button type="button" class="text-button" data-action="sidearms">随身手枪 <span aria-hidden="true">⌖</span></button>
            <button type="button" class="text-button" data-action="hexes">海克斯 <span aria-hidden="true">⬡</span></button>
            <button type="button" class="text-button" data-action="help">操作说明 <span aria-hidden="true">↗</span></button>
            <button class="text-button" data-action="settings">设置 <span aria-hidden="true">⚙</span></button>
          </nav>
        </header>
        <main>
          <div class="stage-topline"><span id="stage-mode-crumb"><i></i> 平台乱斗 / 本地同屏</span><span id="current-map-label"></span></div>
          <section class="arena-shell" aria-label="游戏区域">
            <div id="game-canvas"></div>
            <div id="game-overlay"></div>
            <div class="toast" role="status" aria-live="polite" hidden></div>
          </section>
          <div class="control-strip"><div><div id="match-status"></div><div class="deepseek-status" id="deepseek-status" role="status" hidden></div></div><div id="control-guide"></div></div>
          <div class="mobile-note">建议使用电脑和键盘体验。两位玩家可以在同一台电脑上对战。</div>
        </main>
        <footer class="site-footer"><span>高台有优势，边缘有代价。</span><span>跳跃 · 开火 · 把对手送出场外 <b>↗</b></span></footer>
      </div>`;
    this.overlay = root.querySelector('#game-overlay')!;
    this.hud = new MatchHUD(this.overlay);
    this.footer = root.querySelector('#control-guide')!;
    this.status = root.querySelector('#match-status')!;
    this.toast = root.querySelector('.toast')!;
    this.mapLabel = root.querySelector('#current-map-label')!;
    root.addEventListener('click', (event) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest<HTMLElement>('[data-action]');
      if (!button || button.hasAttribute('disabled')) return;
      event.preventDefault();
      const action = button.dataset.action;
      const mode = button.dataset.mode;
      if (action === 'mode' && isGameMode(mode)) { this.selected = mode; this.showMenu(); return; }
      if (action === 'start') { this.actions.start(this.selected); return; }
      if (action === 'deepseek') { this.actions.deepseek(); return; }
      if (action === 'start-deepseek') { this.actions.startDeepSeek(); return; }
      if (action === 'online') { this.actions.online(); return; }
      if (action === 'online-create') {
        this.actions.onlineCreate(
          this.field('online-name'),
          this.field('online-map'),
          Number(this.field('online-stocks')) || 3,
          Number(this.field('online-duration')) || 180,
        );
        return;
      }
      if (action === 'online-join') { this.actions.onlineJoin(this.field('online-name'), this.field('online-code')); return; }
      if (action === 'online-ready') { this.actions.onlineReady(button.dataset.ready !== 'true'); return; }
      if (action === 'online-start') { this.actions.onlineStart(); return; }
      if (action === 'online-leave') { this.actions.onlineLeave(); return; }
      if (action === 'online-rematch') { this.actions.onlineRematch(); return; }
      if (action === 'online-bot') { this.actions.onlineBot(Number(button.dataset.slot)); return; }
      if (action === 'toggleMusic') { this.actions.toggleMusic(); return; }
      if (action === 'rebind') {
        const slot = Number(button.dataset.slot) as HumanSlot;
        const control = button.dataset.control as ControlAction;
        if ((slot === 1 || slot === 2) && BINDING_ACTIONS.some((entry) => entry.action === control)) {
          this.pendingBinding = { slot, action: control };
          this.overlay.querySelectorAll('.binding-key.listening').forEach((key) => key.classList.remove('listening'));
          button.classList.add('listening');
          button.textContent = '按下新键…';
          const hint = this.overlay.querySelector<HTMLElement>('#binding-status');
          if (hint) hint.textContent = '按下新键；Esc 取消。冲突键不会保存。';
        }
        return;
      }
      if (action === 'reset-bindings') {
        this.pendingBinding = null;
        this.actions.setBindings(cloneBindings());
        const crumb = this.root.querySelector<HTMLElement>('#stage-mode-crumb');
    if (crumb) crumb.innerHTML = '<i></i> 平台乱斗 / 本地同屏';
    this.setGuide(this.selected);
        this.showSettings();
        return;
      }
      if (action !== 'rebind') this.pendingBinding = null;
      if (action === 'start-custom') {
        const settings = readCustomSettings(this.overlay);
        if (refreshCustomValidation(this.overlay, settings)) this.actions.startCustom(settings);
        return;
      }
      if (action === 'reset-training') { this.hud.resetTelemetry(); this.actions.resetTraining(); button.blur(); return; }
      if (action === 'dummy-toggle') {
        this.actions.setDummyMoving(this.hud.toggleDummy());
        button.blur();
        return;
      }
      if (action === 'dummy-mode-cycle') {
        this.actions.setTrainingDummyMode(this.hud.cycleDummyMode());
        button.blur();
        return;
      }
      if (action === 'training-place') {
        const preset = Number(button.dataset.preset ?? '1');
        this.hud.resetTelemetry();
        this.actions.placeTrainingDummy(Number.isFinite(preset) ? preset : 1);
        button.blur();
        return;
      }
      if (action === 'training-drop') {
        this.actions.spawnTrainingDrop();
        button.blur();
        return;
      }
      if (action === 'toggle-armory') {
        this.hud.toggleArmory();
        button.blur();
        return;
      }
      if (action === 'close-armory') {
        this.hud.toggleArmory(false);
        button.blur();
        return;
      }
      if (action === 'armory-pick') {
        const weaponId = button.dataset.weapon as WeaponId;
        if (weaponId) {
          this.hud.trainingWeapon = weaponId;
          this.actions.selectTrainingWeapon(weaponId);
          this.hud.toggleArmory(false);
        }
        button.blur();
        return;
      }
      if (action === 'toggle-training-tasks') {
        this.hud.toggleTrainingTasks();
        button.blur();
        return;
      }
      if (action === 'toggle-training-dock') {
        this.hud.toggleTrainingDock();
        button.blur();
        return;
      }
      if (action === 'training-weapon') {
        const weaponId = button.dataset.weapon as WeaponId;
        if (weaponId) {
          this.hud.trainingWeapon = weaponId;
          this.actions.selectTrainingWeapon(weaponId);
        }
        button.blur();
        return;
      }
      if (action === 'training-refill') {
        this.actions.refillTraining();
        button.blur();
        return;
      }
      if (action === 'dismiss-training-intro') {
        this.actions.dismissTrainingIntro();
        this.overlay.querySelector('#training-intro')?.remove();
        button.blur();
        return;
      }
      if (action === 'encyclopedia') { this.actions.encyclopedia(); return; }
      if (action === 'next-campaign') { this.actions.nextCampaign(); return; }
      if (action === 'campaign-select') { this.actions.campaignSelect(); return; }
      if (action === 'campaign-level') {
        const id = button.dataset.level;
        if (id) this.actions.selectCampaign(id);
        return;
      }
      if (action === 'clear-save') {
        if (window.confirm('清除本地存档？音量、键位、外观、自定义配置、训练进度和战绩都会恢复默认。')) this.actions.clearSave();
        return;
      }
      if (action === 'train-weapon') {
        const weaponId = button.dataset.weapon as WeaponId;
        if ([...ARMORY_WEAPONS, ...ULTIMATE_WEAPONS].some((weapon) => weapon.id === weaponId)) {
          this.hud.trainingWeapon = weaponId;
          this.actions.startTrainingWeapon(weaponId);
        }
        return;
      }
      if (action === 'appearance-slot') {
        if (button.dataset.slot === '1' || button.dataset.slot === '2') this.editingSlot = Number(button.dataset.slot) as HumanSlot;
        this.showAppearance(this.editNextRound); return;
      }
      if (action === 'sidearm-slot') {
        if (button.dataset.slot === '1' || button.dataset.slot === '2') this.editingSlot = Number(button.dataset.slot) as HumanSlot;
        this.showSidearms(this.editNextRound); return;
      }
      if (action === 'select-sidearm' && isPistolId(button.dataset.sidearm)) {
        this.actions.setSidearm(this.editingSlot, button.dataset.sidearm);
        this.showSidearms(this.editNextRound);
        this.overlay.querySelector<HTMLButtonElement>(`[data-action="select-sidearm"][data-sidearm="${button.dataset.sidearm}"]`)?.focus({ preventScroll: true });
        return;
      }
      if (action === 'hex-slot') {
        if (button.dataset.slot === '1' || button.dataset.slot === '2') this.editingSlot = Number(button.dataset.slot) as HumanSlot;
        this.showHexes(this.editNextRound, this.editInTraining);
        return;
      }
      if (action === 'toggle-hex' && isHexId(button.dataset.hex)) {
        const next = toggleHexInLoadout(this.save.hexes[this.editingSlot], button.dataset.hex);
        this.actions.setHexes(this.editingSlot, next);
        this.showHexes(this.editNextRound, this.editInTraining);
        this.overlay.querySelector<HTMLButtonElement>(`.hex-card[data-hex="${button.dataset.hex}"]`)?.focus({ preventScroll: true });
        return;
      }
      if (action === 'apply-hex-preset') {
        const preset = HEX_PRESETS.find((entry) => entry.id === button.dataset.preset);
        if (preset) {
          this.actions.setHexes(this.editingSlot, [...preset.hexes]);
          this.showHexes(this.editNextRound, this.editInTraining);
        }
        return;
      }
      if (action === 'clear-hexes') {
        this.actions.setHexes(this.editingSlot, []);
        this.showHexes(this.editNextRound, this.editInTraining);
        return;
      }
      if (action === 'look-preset' && isCharacterStyle(button.dataset.value)) {
        this.actions.setAppearance(this.editingSlot, presetAppearance(button.dataset.value));
        this.refreshAppearance(button); return;
      }
      if (action === 'look-field') {
        const field = button.dataset.field;
        if (field === 'hat' || field === 'outfit' || field === 'color' || field === 'skin') {
          const current = this.save.appearances[this.editingSlot];
          const value = field === 'color' || field === 'skin' ? Number(button.dataset.value) : button.dataset.value;
          this.actions.setAppearance(this.editingSlot, normalizeAppearance({ ...current, [field]: value }, current));
          this.refreshAppearance(button);
        }
        return;
      }
      if (action === 'select-map' && isMapId(button.dataset.map)) {
        this.actions.setMap(button.dataset.map);
        this.showMaps(this.editNextRound);
        this.overlay.querySelector<HTMLButtonElement>(`[data-map="${button.dataset.map}"]`)?.focus({ preventScroll: true });
        return;
      }
      if (action && action in this.actions) {
        const callback = this.actions[action as keyof UIActions];
        if (typeof callback === 'function' && callback.length === 0) (callback as () => void)();
      }
    }, { signal: this.listeners.signal });
    root.addEventListener('input', (event) => {
      this.pendingBinding = null;
      if (!(event.target instanceof HTMLInputElement)) return;
      if (event.target.id === 'volume') {
        const volume = Number(event.target.value) / 100;
        this.actions.setVolume(volume);
        const output = this.overlay.querySelector('output[for="volume"]');
        if (output) output.textContent = `${Math.round(volume * 100)}%`;
      }
      if (event.target.id === 'music-enabled') this.actions.setMusic({ enabled: event.target.checked });
      if (event.target.id === 'music-volume') {
        const volume = Number(event.target.value) / 100;
        this.actions.setMusic({ volume });
        const output = this.overlay.querySelector('output[for="music-volume"]');
        if (output) output.textContent = `${Math.round(volume * 100)}%`;
      }
      if (event.target.id === 'reduced-motion') this.actions.setReducedMotion(event.target.checked);
    }, { signal: this.listeners.signal });
    root.addEventListener('change', (event) => {
      if (event.target instanceof HTMLSelectElement && event.target.id === 'music-track') {
        const track = event.target.value;
        if (track === 'auto' || isMusicTrack(track)) this.actions.setMusic({ track });
      }
      if (event.target instanceof Element && event.target.closest('#custom-form')) refreshCustomValidation(this.overlay);
    }, { signal: this.listeners.signal });
    window.addEventListener('keydown', this.captureBinding, { capture: true, signal: this.listeners.signal });
    window.addEventListener('keydown', (event) => {
      if (this.pendingBinding || event.repeat) return;
      if (event.code === 'Tab' && this.overlay.querySelector('#training-armory-drawer') && !this.overlay.querySelector('.dialog')) {
        event.preventDefault();
        this.hud.toggleArmory();
      } else if (event.code === 'Escape' && this.hud.isArmoryOpen()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.hud.toggleArmory(false);
      }
    }, { capture: true, signal: this.listeners.signal });
    root.addEventListener('keydown', (event) => {
      const dialog = this.overlay.querySelector<HTMLElement>('.dialog[role="dialog"]');
      if (!dialog || event.key !== 'Tab') return;
      const controls = [...dialog.querySelectorAll<HTMLElement>('button:not([disabled]), input, select, [tabindex="0"]')];
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }, { signal: this.listeners.signal });
    this.showMenu();
  }

  private readonly captureBinding = (event: KeyboardEvent): void => {
    if (!this.pendingBinding) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat || !event.code) return;
    if (event.code === 'Escape') {
      this.pendingBinding = null;
      this.showSettings();
      return;
    }
    const { slot, action } = this.pendingBinding;
    const result = rebind(this.save.bindings, slot, action, event.code);
    if (result.error) {
      const hint = this.overlay.querySelector<HTMLElement>('#binding-status');
      if (hint) hint.textContent = result.error;
      return;
    }
    this.actions.setBindings(result.bindings);
    this.pendingBinding = null;
    const crumb = this.root.querySelector<HTMLElement>('#stage-mode-crumb');
    if (crumb) crumb.innerHTML = '<i></i> 平台乱斗 / 本地同屏';
    this.setGuide(this.selected);
    this.showSettings();
    const hint = this.overlay.querySelector<HTMLElement>('#binding-status');
    if (hint) hint.textContent = `已保存：玩家 ${slot} ${BINDING_ACTIONS.find((entry) => entry.action === action)?.label ?? action} → ${keyLabel(event.code)}`;
  };

  destroy(): void {
    stopAppearancePreview(this.overlay);
    this.listeners.abort();
    if (this.toastTimer) clearTimeout(this.toastTimer);
  }

  setReady(): void { this.ready = true; this.showMenu(); }

  showMenu(): void {
    this.overlay.className = 'menu-overlay';
    const map = getArena(this.save.selectedMapId);
    const look = APPEARANCE_PRESETS.find((entry) => entry.id === this.save.appearances[1].style)!;
    const sidearm = getWeapon(this.save.sidearms[1]);
    const equippedHexes = this.save.hexes[1];
    const hexSummary = equippedHexes.length === 0
      ? `未装备 (0/${MAX_HEX_SLOTS})`
      : equippedHexes.length === 1
        ? `${getHex(equippedHexes[0]!).name} (1/${MAX_HEX_SLOTS})`
        : `${getHex(equippedHexes[0]!).name} 等 ${equippedHexes.length}/${MAX_HEX_SLOTS}`;
    this.mapLabel.textContent = map.name + ' / ' + map.subtitle;
    const descriptions: Record<GameMode, string> = {
      'duel-ai': '和 AI 过过招，练一手漂亮的击退。',
      'local-duel': '叫上身边的朋友，一块键盘决胜负。',
      training: '全息战术靶场：4 种假人模式、一键摆距、21 枪军械库与实时推距测算。',
      custom: '自选地图、人数、AI 难度、生命、时限与武器池。',
      campaign: '六关连续挑战；通关解锁下一关并记录最佳成绩。',
    };
    this.overlay.innerHTML = `
      <div class="hero-panel">
        <div class="eyebrow"><span class="slash">//</span> SMALL ARENA. BIG MAYHEM.</div>
        <h1>枪响，<br>就该<span>飞出去。</span></h1>
        <p class="hero-copy">平台之间，谁能站到最后？<br>跳跃、开火，把对手送出场外。</p>
        <div class="mode-picker" role="group" aria-label="选择游戏模式">
          ${(['duel-ai', 'local-duel', 'campaign', 'training', 'custom'] as const).map((mode, index) => `<button class="mode-option ${this.selected === mode ? 'selected' : ''}" data-action="mode" data-mode="${mode}" aria-pressed="${this.selected === mode}"><small>0${index + 1}</small><span>${MODE_LABELS[mode]}</span><i>${mode === 'duel-ai' ? '◈' : mode === 'local-duel' ? '▦' : mode === 'campaign' ? '♛' : mode === 'training' ? '◎' : '⚙'}</i></button>`).join('')}
        </div>
        <p class="mode-description">${descriptions[this.selected]}</p>
        <div class="loadout-actions"><button data-action="appearance"><span>✦ 角色外观</span><small>${look.name} ↗</small></button><button data-action="sidearms"><span>⌖ 随身手枪</span><small>${escapeLabel(sidearm.name)} ↗</small></button><button class="loadout-hex-btn" data-action="hexes"><span>⬡ 海克斯强化</span><small>${escapeLabel(hexSummary)} ↗</small></button><button data-action="maps"><span>▧ 更换地图</span><small>${map.name} ↗</small></button></div>
        <div class="menu-tools"><button class="encyclopedia-entry" data-action="encyclopedia"><span>▤ 武器图鉴</span><small>21 把武器 / 直接试枪 ↗</small></button><button class="encyclopedia-entry online-entry" data-action="online"><span>◉ 联机对战</span><small>创建房间 / 房间码加入 ↗</small></button><button class="encyclopedia-entry deepseek-entry" data-action="deepseek" ${this.ready ? '' : 'disabled'}><span>◈ DeepSeek 对战</span><small>外部 AI 直接操作 ↗</small></button></div>
        <button class="start-button" data-action="start" ${this.ready ? '' : 'disabled'}><span>${!this.ready ? '正在准备战场' : this.selected === 'custom' ? '配置对局' : this.selected === 'campaign' ? '选择关卡' : '进入战场'}</span><span>↗</span></button>
        <div class="match-rules"><span>${this.selected === 'training' ? '无限练习' : this.selected === 'custom' ? '2—4 人自由配置' : this.selected === 'campaign' ? '六关战役' : '每人 3 条命'}</span><i></i><span>${this.selected === 'training' ? '随时重新开始' : this.selected === 'custom' ? '可关闭特殊投放' : this.selected === 'campaign' ? '胜利解锁下一关' : '最后存活者获胜'}</span></div>
      </div>
      <div class="arena-caption"><span class="caption-line"></span><small>${map.subtitle}</small><strong>${map.name}</strong><span>挑个新造型，换座新战场。</span></div>`;
    const crumb = this.root.querySelector<HTMLElement>('#stage-mode-crumb');
    if (crumb) crumb.innerHTML = '<i></i> 平台乱斗 / 本地同屏';
    this.setGuide(this.selected);
    this.status.innerHTML = '<span class="status-dot"></span> 战场就绪';
  }

  showConnecting(): void {
    this.dialog('GUN BRAWL', '正在连接游戏服务器…', '<button class="secondary-button" data-action="menu">取消并返回主菜单</button>');
  }

  showMatch(state: Readonly<MatchState>, publicRoom = false): void {
    this.hud.render(state, !this.save.trainingIntroSeen, publicRoom);
    const hasSecondKeyboard = !publicRoom && state.actors.some(({ config }) => config.control === 'human' && config.inputSlot === 2);
    this.setGuide(hasSecondKeyboard ? 'local-duel' : state.config.mode);
    const crumb = this.root.querySelector<HTMLElement>('#stage-mode-crumb');
    if (crumb) crumb.innerHTML = publicRoom ? '<i></i> 平台乱斗 / 联机对战' : '<i></i> 平台乱斗 / 本地同屏';
    this.mapLabel.textContent = state.config.map.name + ' / ' + state.config.map.subtitle;
    this.status.innerHTML = `<span class="status-dot"></span> ${publicRoom ? '联机对战' : matchLabel(state)} <span class="status-divider">/</span> ${escapeLabel(state.config.map.name)}`;
  }

  updateHUD(state: Readonly<MatchState>): void { this.hud.update(state); }

  handleMatchEvents(events: readonly BattleEvent[], state: Readonly<MatchState> | null): void {
    this.hud.handleEvents(events, state);
  }

  showDeepSeekSetup(info: DeepSeekInfo | null, error: string | null = null, starting = false): void {
    this.dialog('DEEPSEEK / DIRECT CONTROL', '挑战 DeepSeek。', deepSeekSetup(info, getArena(this.save.selectedMapId).name, error, starting));
  }

  /** Online lobby; re-rendered on every room update. */
  showOnline(room: RoomView | null, playerId: number, status: string): void {
    this.dialog('ONLINE / ROOM CODE', '联机对战', onlineLobbyHtml(room, playerId, status), 'online-panel');
  }

  /**
   * Status-only update for the lobby. Re-rendering the dialog while the player is
   * typing a room code wipes the fields, which is fatal on a high-latency link where
   * the "connected" update lands right between typing and clicking join.
   */
  updateOnlineStatus(text: string): void {
    const element = document.querySelector<HTMLElement>('#online-status');
    if (element) element.textContent = text;
  }

  updateNetStatus(text: string): void {
    const element = this.overlay.querySelector<HTMLElement>('#net-status, #online-latency');
    if (element && element.textContent !== text) element.textContent = text;
  }

  private field(id: string): string {
    return this.overlay.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)?.value.trim() ?? '';
  }

  updateExternalAI(value: DeepSeekStatus | null): void {
    const element = document.querySelector<HTMLElement>('#deepseek-status');
    if (!element) return;
    element.hidden = value === null;
    if (!value) { element.textContent = ''; return; }
    element.dataset.phase = value.phase;
    element.textContent = `DeepSeek · ${value.message} · 已接收 ${value.decisions} 次操作${value.latencyMs === null ? '' : ` · ${value.latencyMs} ms`} · 请求 ${value.requests} · ${value.tokens} token`;
  }

  showPause(): void {
    this.dialog('TIME OUT', '喘口气，再上场。', '<p class="dialog-copy">战场已经暂停，返回后会有 3 秒准备时间。</p><button class="start-button" data-action="resume"><span>继续对战</span><span>↗</span></button><div class="dialog-actions"><button data-action="restart">重新开始</button><button data-action="appearance">角色外观</button><button data-action="sidearms">随身手枪</button><button data-action="hexes">海克斯强化</button><button data-action="maps">更换地图</button><button data-action="settings">设置</button><button data-action="menu">返回主菜单</button></div>');
  }

  showSidearms(nextRound = false): void {
    this.editNextRound = nextRound;
    const selected = this.save.sidearms[this.editingSlot];
    this.dialog('SIDEARM LOADOUT', '选择你的随身手枪。', sidearmPicker(this.editingSlot, selected, nextRound), 'sidearm-panel');
    drawSidearmPreviews(this.overlay);
  }

  showHexes(nextRound = false, inTraining = false): void {
    this.editNextRound = nextRound;
    this.editInTraining = inTraining;
    const selected = this.save.hexes[this.editingSlot];
    this.dialog('HEX AUGMENTS', '武装你的海克斯流派。', hexPicker(this.editingSlot, selected, nextRound, inTraining), 'hex-panel');
  }

  showAppearance(nextRound = false): void {
    this.editNextRound = nextRound;
    const look = this.save.appearances[this.editingSlot];
    this.dialog('THE DRESSING ROOM', '你的角色，你的风格。', appearanceEditor(this.editingSlot, look, nextRound), 'studio-panel');
    drawAppearancePreviews(this.overlay, look);
  }

  private refreshAppearance(button: HTMLElement): void {
    const { action, field, value } = button.dataset;
    this.showAppearance(this.editNextRound);
    this.overlay.querySelector<HTMLButtonElement>(`[data-action="${action}"]${field ? `[data-field="${field}"]` : ''}[data-value="${value}"]`)?.focus({ preventScroll: true });
  }

  showMaps(nextRound = false): void {
    this.editNextRound = nextRound;
    this.dialog('PICK YOUR BATTLEGROUND', '下一站，哪里开打？', mapPicker(this.save.selectedMapId, nextRound), 'map-picker-panel');
    drawMapPreviews(this.overlay);
  }

  showCampaign(progress: CampaignProgress): void {
    const cards = CAMPAIGN_LEVELS.map((level) => {
      const locked = level.order > progress.unlocked;
      const done = progress.completed.includes(level.id);
      const best = progress.bestScores[level.id];
      return `<button class="campaign-level ${locked ? 'locked' : ''} ${done ? 'done' : ''}" data-action="campaign-level" data-level="${level.id}" ${locked ? 'disabled' : ''}>
        <span class="campaign-order">${locked ? '锁' : `0${level.order}`}</span>
        <span class="campaign-copy"><strong>${escapeLabel(level.name)}</strong><small>${escapeLabel(level.brief)}</small></span>
        <span class="campaign-meta">${locked ? '完成上一关' : done ? `最佳 ${best ?? 0}` : `${DIFFICULTY_LABELS[level.difficulty]} · ${level.stocks} 命`}</span>
      </button>`;
    }).join('');
    this.dialog('CAMPAIGN', '六关，一条命一条命打上去。', `<p class="dialog-copy">胜利解锁下一关并记录最佳成绩；失败或平局不解锁。当前已解锁 ${progress.unlocked}/6。</p><div class="campaign-list">${cards}</div><div class="dialog-actions"><button data-action="close">返回</button></div>`);
  }

  showResult(result: MatchResult, publicRoom = false): void {
    const level = result.campaignLevelId ? getCampaignLevel(result.campaignLevelId) : undefined;
    const heading = level
      ? result.winner === 'p1' ? `${level.name} · 通关` : result.winner === null ? `${level.name} · 平局` : `${level.name} · 失败`
      : winnerHeading(result);
    this.dialog('ROUND COMPLETE', heading, `
      <p class="dialog-copy">${level ? `战役第 ${level.order} 关` : MODE_LABELS[result.mode]} · 用时 ${formatTime(result.duration)}${result.overtime ? ' · 决胜加时' : ''}${level && result.winner === 'p1' ? ' · 下一关已解锁' : ''}</p>
      <div class="result-table"><div class="result-row table-label"><span>参战者</span><span>剩余生命</span><span>击出</span><span>出界</span></div>${result.actors.map((actor) => `<div class="result-row ${actor.id === result.winner ? 'winner-row' : ''}"><strong>${escapeLabel(actor.name)}</strong><span>${actor.stocks}</span><span>${actor.knockouts}</span><span>${actor.falls}</span></div>`).join('')}</div>
      ${level && result.winner === 'p1' ? '<button class="start-button" data-action="next-campaign"><span>下一关</span><span>↗</span></button>' : ''}
      <button class="${level && result.winner === 'p1' ? 'secondary-button' : 'start-button'}" data-action="restart"><span>${publicRoom ? '返回联机房间' : level ? '重试本关' : '再来一局'}</span><span>↗</span></button>
      <div class="dialog-actions">${level ? '<button data-action="campaign-select">选择关卡</button>' : ''}<button data-action="menu">返回主菜单</button></div>`);
  }

  showEncyclopedia(): void {
    const roster = [...ARMORY_WEAPONS, ...ULTIMATE_WEAPONS];
    const cards = roster.map((weapon) => {
      const id = weapon.id;
      const magazine = weapon.maxAmmo === null
        ? '∞'
        : weapon.infiniteReserve
          ? `${weapon.maxAmmo}/∞`
          : `${weapon.maxAmmo}/${weapon.reserveAmmo ?? 0}`;
      const spread = weapon.pellets > 1
        ? `${weapon.pellets} 丸 · ±${Math.round(weapon.spreadRadians * 180 / Math.PI)}°`
        : weapon.homing
          ? '追踪导弹 · 无目标直线'
          : '单发直线';
      const blast = weapon.explosion
        ? ` · 爆炸 ${weapon.explosion.radius}px${weapon.explosion.proximityRadius ? ` · 近炸 ${weapon.explosion.proximityRadius * 2}px` : ''}`
        : '';
      const spinUp = weapon.spinUpTime ? ` · 预热 ${weapon.spinUpTime}s` : '';
      const falloff = weapon.rangeFalloffMin ? ' · 距离浮动' : '';
      const penalty = weaponWeightPenalty(weapon);
      const weightNote = penalty > 0 ? ` · 机动 ${Math.round(weaponMobility(weapon) * 100)}% (-${penalty}%)` : '';
      const selected = id === this.hud.trainingWeapon;
      const gradeKey = weapon.tier === 'ultimate' ? 'ultimate' : (weapon.grade ?? 'mid');
      const burst = weaponBurstImpulse(weapon);
      const sustained = weaponSustainedImpulse(weapon);
      const burstWidth = Math.max(3, Math.min(100, Math.round(burst / 35)));
      const sustainedWidth = Math.max(3, Math.min(100, Math.round(sustained / 35)));
      return `<article class="weapon-card ${weapon.tier === 'ultimate' ? 'ultimate' : ''} ${selected ? 'selected' : ''}" ${selected ? 'aria-current="true"' : ''}>
        <canvas class="weapon-card-art" data-weapon-art="${id}" width="120" height="48" aria-label="${escapeLabel(weapon.name)} 轮廓"></canvas>
        <div class="weapon-card-head"><span class="weapon-title-group"><strong>${escapeLabel(weapon.name)}</strong><span class="weapon-grade grade-${gradeKey}">${weaponGradeLabel(weapon)}</span></span><small>${selected ? '当前试枪' : weaponRole(id)}</small></div>
        <p>${magazine} 弹匣 · 换弹 ${weapon.reloadTime ?? '—'}s${weightNote}</p>
        <p>${Math.round(weapon.interval * 1000)}ms / 发${spinUp} · ${weapon.range}px · 击退 ${weapon.knockback}${falloff}</p>
        <p>${spread}${blast}</p>
        <div class="weapon-power"><span>单发 ${burst}</span><i><b style="width:${burstWidth}%"></b></i></div>
        <div class="weapon-power sustained"><span>持续 ${sustained}/s</span><i><b style="width:${sustainedWidth}%"></b></i></div>
        <button data-action="train-weapon" data-weapon="${id}">用此枪训练 ↗</button>
      </article>`;
    }).join('');
    this.dialog('ARMORY', '二十一把武器，真实参数。', `<p class="dialog-copy">六类标准枪 18 个具体型号（每类均有下 / 中 / 上三品）+ 3 把终极武器（加特林 / 重炮狙击枪 / 地狱火箭筒），点任意武器可直接进入训练场试枪。训练中 1—9 为类别代表。</p><div class="encyclopedia-grid">${cards}</div><div class="dialog-actions"><button data-action="close">返回</button></div>`);
    for (const canvas of this.overlay.querySelectorAll<HTMLCanvasElement>('[data-weapon-art]')) {
      const id = canvas.dataset.weaponArt as WeaponId | undefined;
      if (!id) continue;
      const icon = createWeaponIconCanvas(id);
      canvas.getContext('2d')?.drawImage(icon, 0, 0);
    }
  }

  showCustomSetup(settings: CustomMatchSettings): void {
    this.dialog('CUSTOM MATCH', '这一局，你说了算。', customMatchForm(settings));
    refreshCustomValidation(this.overlay);
  }

  updateMusic(status: MusicStatus): void {
    this.musicState = status;
    const button = this.root.querySelector<HTMLButtonElement>('.music-toggle');
    if (button) {
      button.setAttribute('aria-pressed', String(this.save.settings.music.enabled));
      button.setAttribute('aria-label', `${this.save.settings.music.enabled ? '关闭' : '开启'}背景音乐`);
    }
    const current = this.overlay.querySelector<HTMLElement>('#music-status');
    if (current) { current.textContent = musicStatusText(status); current.dataset.state = status.state; current.dataset.track = status.track; }
    const enabled = this.overlay.querySelector<HTMLInputElement>('#music-enabled');
    if (enabled) enabled.checked = this.save.settings.music.enabled;
  }

  showSettings(): void {
    this.pendingBinding = null;
    const bindingRows = ([1, 2] as const).map((slot) => `<div class="binding-player"><strong>玩家 ${slot}</strong>${BINDING_ACTIONS.map(({ action, label }) => {
      const binding = this.save.bindings[slot][action];
      return `<div class="binding-row"><span>${label}</span><button class="binding-key" data-action="rebind" data-slot="${slot}" data-control="${action}" aria-label="玩家 ${slot} ${label}，当前 ${escapeLabel(binding.label)}">${escapeLabel(binding.label)}</button></div>`;
    }).join('')}</div>`).join('');
    this.dialog('MAKE IT YOURS', '按你的节奏。', `
      <div class="setting-row"><label for="volume">音效音量</label><output for="volume">${Math.round(this.save.settings.volume * 100)}%</output><input id="volume" type="range" min="0" max="100" value="${Math.round(this.save.settings.volume * 100)}" /></div>
      ${musicSettings(this.save.settings.music, this.musicState)}
      <label class="toggle-row" for="reduced-motion"><span>减少画面震动<small>保留命中反馈，关闭镜头震动。</small></span><input id="reduced-motion" type="checkbox" ${this.save.settings.reducedMotion ? 'checked' : ''} /></label>
      <div class="binding-section"><div class="binding-heading"><span>键位</span><button class="link-button" data-action="reset-bindings">恢复默认</button></div>
        <p class="setting-note" id="binding-status">点击按键后按新键；Esc 取消；冲突键不会保存。系统键与训练 1—9 保留。</p>
        <div class="binding-grid">${bindingRows}</div>
      </div>
      <button class="danger-button" data-action="clear-save">清除本地存档</button>
      <button class="start-button" data-action="close"><span>完成</span><span>✓</span></button>`);
  }

  showHelp(): void {
    this.dialog('KNOW THE RULES', '把对手打出去。', `
      <p class="dialog-copy">子弹会把对手击退。越过场地边界会失去一条生命；最后仍有生命的人获胜。试着在空中再跳一次，返回平台。</p>
      <div class="help-grid">${([1, 2] as const).map((slot) => {
        const keys = this.save.bindings[slot];
        return `<div><strong>玩家 ${slot}</strong><p><kbd>${escapeLabel(keys.left.label)}</kbd> <kbd>${escapeLabel(keys.right.label)}</kbd> 移动</p><p><kbd>${escapeLabel(keys.jump.label)}</kbd> 跳跃 / 二段跳</p><p><kbd>${escapeLabel(keys.drop.label)}</kbd> 向下穿台</p><p><kbd>${escapeLabel(keys.shoot.label)}</kbd> 持续开火</p><p><kbd>${escapeLabel(keys.reload.label)}</kbd> 换弹 <kbd>${escapeLabel(keys.bomb.label)}</kbd> 投弹</p></div>`;
      }).join('')}</div>
      <p class="help-note"><kbd>Esc</kbd> 暂停 · 切换窗口会自动暂停 · 自由练习不限时间与生命，按 <kbd>1—9</kbd> 直接试九类武器（7—9 为终极武器）。</p>
      <button class="start-button" data-action="close"><span>明白了</span><span>↗</span></button>`);
  }

  notify(message: string): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toast.textContent = message;
    this.toast.hidden = false;
    this.toastTimer = setTimeout(() => { this.toast.hidden = true; }, 3500);
  }

  private dialog(eyebrow: string, title: string, body: string, panelClass = ''): void {
    this.pendingBinding = null;
    this.overlay.className = 'dialog-overlay';
    this.overlay.innerHTML = `<section class="dialog-panel ${panelClass}" role="dialog" aria-modal="true" aria-label="${escapeLabel(title)}"><div class="eyebrow"><span class="slash">//</span> ${eyebrow}</div><h2>${escapeLabel(title)}</h2>${body}</section>`;
    this.overlay.querySelector<HTMLButtonElement>('.start-button')?.focus({ preventScroll: true });
  }

  private setGuide(mode: GameMode): void {
    const p1 = this.save.bindings[1];
    const p2 = this.save.bindings[2];
    const trainingHint = mode === 'training' ? '<span><kbd>1—9</kbd> 试枪</span>' : '';
    this.footer.innerHTML = mode === 'local-duel'
      ? `<span>P1 <kbd>${escapeLabel(p1.left.label)} ${escapeLabel(p1.right.label)}</kbd> 移动 <kbd>${escapeLabel(p1.jump.label)}</kbd> 跳 <kbd>${escapeLabel(p1.drop.label)}</kbd> 穿台 <kbd>${escapeLabel(p1.shoot.label)}</kbd> 开火 <kbd>${escapeLabel(p1.reload.label)}</kbd> 换弹 <kbd>${escapeLabel(p1.bomb.label)}</kbd> 投弹</span><span>P2 <kbd>${escapeLabel(p2.left.label)} ${escapeLabel(p2.right.label)}</kbd> 移动 <kbd>${escapeLabel(p2.jump.label)}</kbd> 跳 <kbd>${escapeLabel(p2.drop.label)}</kbd> 穿台 <kbd>${escapeLabel(p2.shoot.label)}</kbd> 开火 <kbd>${escapeLabel(p2.reload.label)}</kbd> 换弹 <kbd>${escapeLabel(p2.bomb.label)}</kbd> 投弹</span><span><kbd>Esc</kbd> 暂停</span>`
      : `<span><kbd>${escapeLabel(p1.left.label)}</kbd> <kbd>${escapeLabel(p1.right.label)}</kbd> 移动</span><span><kbd>${escapeLabel(p1.jump.label)}</kbd> 二段跳</span><span><kbd>${escapeLabel(p1.drop.label)}</kbd> 穿台</span><span><kbd>${escapeLabel(p1.shoot.label)}</kbd> 开火</span><span><kbd>${escapeLabel(p1.reload.label)}</kbd> 换弹</span><span><kbd>${escapeLabel(p1.bomb.label)}</kbd> 投弹</span>${trainingHint}<span><kbd>Esc</kbd> 暂停</span>`;
  }
}

function winnerHeading(result: MatchResult): string {
  const winner = result.actors.find((actor) => actor.id === result.winner);
  return winner ? `${winner.name}，站到了最后。` : '势均力敌，平局。';
}
