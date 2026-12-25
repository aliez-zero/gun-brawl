import { getHex } from '../content/hexes';
import { MODE_LABELS } from '../content/matches';
import { TRAINING_TASKS } from '../content/tutorial';
import type { BattleEvent, MatchState, WeaponId } from '../game/core/types';
import { createWeaponIconCanvas } from '../presentation/WeaponArt';
import { escapeLabel, formatTime } from './format';
import {
  DUMMY_MODE_LABELS, formatTelemetryHtml, renderArmoryDrawerContent, renderTrainingOverlay,
  renderVariantButtons, resolveTrainingCategory, type TrainingDummyMode,
} from './training/TrainingDock';
import { TrainingTelemetry } from './training/TrainingTelemetry';

export function matchLabel(state: Readonly<MatchState>): string {
  return state.actors.some(({ config }) => config.control === 'external') ? 'DeepSeek 对战' : MODE_LABELS[state.config.mode];
}

export class MatchHUD {
  trainingWeapon: WeaponId = 'pistol';
  private lastPhase = '';
  private readonly weaponIcons = new Map<string, WeaponId>();
  private trainingDummyMoving = true;
  private requestedDummyMoving: boolean | null = null;
  private dummyMode: TrainingDummyMode = 1;
  private tasksCollapsed: boolean | null = null;
  private dockCollapsed = false;
  private armoryOpen = false;
  private lastMatchId: string | undefined;
  private lastDockWeapon: WeaponId | null = null;
  private lastTelemetryHtml = '';
  private readonly lastHexHtml = new Map<string, string>();
  private readonly telemetry = new TrainingTelemetry();
  private readonly hitFlashUntil = new Map<string, number>();

  constructor(private readonly overlay: HTMLElement) {}

  render(state: Readonly<MatchState>, showIntro: boolean, publicRoom: boolean): void {
    const label = matchLabel(state);
    this.lastPhase = '';
    this.lastDockWeapon = null;
    this.lastTelemetryHtml = '';
    this.lastHexHtml.clear();
    this.weaponIcons.clear();
    if (this.lastMatchId !== state.config.matchId) {
      this.lastMatchId = state.config.matchId;
      this.tasksCollapsed = null;
      this.armoryOpen = false;
      this.dummyMode = state.training?.dummyMoving === false ? 0 : 1;
      this.telemetry.resetAll();
    }
    if (state.config.mode === 'training' && state.training) {
      if (this.tasksCollapsed === null) {
        this.tasksCollapsed = state.training.completedTasks.length >= TRAINING_TASKS.length;
      }
    }
    this.overlay.className = 'match-overlay';
    this.overlay.innerHTML = `
      <div class="hud-top">
        <div class="actor-cards ${state.actors.length > 2 ? 'many' : ''}">${state.actors.map((actor) => `<div class="actor-card" id="card-${actor.config.id}" style="--player-color:#${actor.config.color.toString(16).padStart(6, '0')}"><div class="actor-name"><i></i><span>${escapeLabel(actor.config.name)}</span><canvas class="weapon-icon" id="weapon-icon-${actor.config.id}" width="120" height="48" aria-label="当前武器"></canvas></div><div class="stocks" id="stocks-${actor.config.id}"></div><small id="actor-status-${actor.config.id}"></small><div class="actor-hexes" id="hexes-${actor.config.id}"></div><div class="impulse-meter" aria-hidden="true"><i id="impulse-fill-${actor.config.id}"></i></div></div>`).join('')}</div>
        <div class="timer-block"><span id="round-label">${label}</span><strong id="round-time">03:00</strong></div>
        <div class="hud-controls">
          <button class="pause-button" data-action="pause" aria-label="${publicRoom ? '离开房间' : '暂停对战'}">${publicRoom ? '离开' : 'Ⅱ'} <kbd>ESC</kbd></button>
          <div class="net-status" id="net-status"></div>
        </div>
      </div>
      <div class="countdown" aria-live="polite" hidden><small>准备就绪</small><strong></strong><span>保持移动，远离边缘。</span></div>
      <div class="spectator-banner" id="spectator-banner" hidden><small>SPECTATING</small><strong>本地玩家已出局 · 观战中</strong><span>本局结束后可重赛或返回菜单</span></div>
      ${state.config.mode === 'training' && state.training ? renderTrainingOverlay(state, showIntro, this.tasksCollapsed ?? false, this.dockCollapsed, this.dummyMode, this.armoryOpen) : ''}`;
    this.trainingDummyMoving = state.training?.dummyMoving ?? true;
    this.requestedDummyMoving = null;
    this.paintEmbeddedWeaponIcons(this.overlay);
    this.update(state);
  }

  handleEvents(events: readonly BattleEvent[], state: Readonly<MatchState> | null): void {
    const now = performance.now();
    for (const event of events) {
      if (event.type === 'hit') this.hitFlashUntil.set(event.actorId, now + 180);
    }
    if (state?.training) {
      this.telemetry.observeEvents(events, state);
    }
  }

  update(state: Readonly<MatchState>): void {
    const timer = this.overlay.querySelector('#round-time');
    const label = this.overlay.querySelector('#round-label');
    if (timer) timer.textContent = state.config.mode === 'training' ? '∞' : formatTime(state.remaining);
    if (label) label.textContent = state.overtime ? '决胜加时' : matchLabel(state);
    const spectator = this.overlay.querySelector<HTMLElement>('#spectator-banner');
    if (spectator) {
      const humans = state.actors.filter((actor) => actor.config.control === 'human');
      spectator.hidden = !(state.phase === 'playing' && humans.length > 0 && humans.every((actor) => actor.status === 'eliminated'));
    }
    const now = performance.now();
    for (const actor of state.actors) {
      const stocks = this.overlay.querySelector(`#stocks-${actor.config.id}`);
      const status = this.overlay.querySelector(`#actor-status-${actor.config.id}`);
      const card = this.overlay.querySelector(`#card-${actor.config.id}`);
      const stockText = state.config.mode === 'training' ? '∞ 无限生命' : `${'● '.repeat(actor.stocks)}${'○ '.repeat(Math.max(0, state.config.stocks - actor.stocks))}`;
      if (stocks && stocks.textContent !== stockText) stocks.textContent = stockText;
      const ammo = actor.weapon.ammoRemaining === null
        ? '∞'
        : actor.weapon.definition.infiniteReserve
          ? `${actor.weapon.ammoRemaining}/∞`
          : `${actor.weapon.ammoRemaining}/${actor.weapon.reserveRemaining}`;
      const reload = actor.reloadRemaining > 0 ? ` · 换弹 ${actor.reloadRemaining.toFixed(1)}s` : '';
      const tier = actor.weapon.definition.tier === 'ultimate' ? '终极 · ' : '';
      if (status) status.textContent = actor.status === 'eliminated' ? '已淘汰 · 观战中' : actor.status === 'respawning' ? '正在返回战场' : `${tier}${actor.weapon.definition.name} · ${ammo}${reload} · 炸弹 ${actor.bombsRemaining}`;
      const impulseMag = actor.status === 'alive' ? Math.hypot(actor.impulse.x, actor.impulse.y) : 0;
      const dangerRatio = Math.min(1, impulseMag / 1400);
      const fill = this.overlay.querySelector<HTMLElement>(`#impulse-fill-${actor.config.id}`);
      if (fill) fill.style.width = `${Math.round(dangerRatio * 100)}%`;
      card?.classList.toggle('eliminated', actor.status === 'eliminated');
      card?.classList.toggle('is-hit', (this.hitFlashUntil.get(actor.config.id) ?? 0) > now);
      card?.classList.toggle('in-danger', impulseMag >= 700);
      const hexBox = this.overlay.querySelector<HTMLElement>(`#hexes-${actor.config.id}`);
      const activeHexes = actor.hexes ?? actor.config.hexes ?? [];
      if (hexBox) {
        const hexHtml = activeHexes.map((id) => {
          const def = getHex(id);
          let extra = '';
          let lit = false;
          if (id === 'arsenal-drop') {
            const countMod = actor.arsenalCount ?? 0;
            const secs = Math.max(0, Math.ceil(actor.arsenalTimer ?? 0));
            const nextUlt = countMod === 2;
            lit = nextUlt || secs <= 2;
            extra = ` <b>${secs}s${nextUlt ? ' ★终极' : ` ${countMod}/3`}</b>`;
          } else if (id === 'bounty-rampage' && (actor.frenzyRemaining ?? 0) > 0) {
            lit = true;
            extra = ` <b>${(actor.frenzyRemaining ?? 0).toFixed(1)}s</b>`;
          } else if (id === 'clutch-anchor' && actor.clutchActive) {
            lit = true;
            extra = ' <b>激活</b>';
          }
          return `<span class="hud-hex-chip tier-${def.tier} ${lit ? 'lit' : ''}" title="${escapeLabel(def.summary)}">${escapeLabel(def.name)}${extra}</span>`;
        }).join('');
        if (this.lastHexHtml.get(actor.config.id) !== hexHtml) {
          hexBox.innerHTML = hexHtml;
          hexBox.hidden = activeHexes.length === 0;
          this.lastHexHtml.set(actor.config.id, hexHtml);
        }
      }
      this.drawWeaponIcon(actor.config.id, actor.weapon.definition.id);
    }
    this.overlay.classList.toggle('has-hexes', state.actors.some((actor) => (actor.hexes ?? actor.config.hexes ?? []).length > 0));
    if (state.training) {
      const human = state.actors.find((actor) => actor.config.control === 'human');
      if (human) {
        this.trainingWeapon = human.weapon.definition.id;
        this.syncTrainingDock(human.weapon.definition.id);
        const tele = this.telemetry.observe(state);
        const teleEl = this.overlay.querySelector<HTMLElement>('#training-telemetry');
        if (teleEl) {
          const html = formatTelemetryHtml(human.weapon.definition, tele);
          if (html !== this.lastTelemetryHtml) {
            teleEl.innerHTML = html;
            this.lastTelemetryHtml = html;
          }
        }
      }
      const done = state.training.completedTasks.length;
      const progress = this.overlay.querySelector<HTMLElement>('#training-progress');
      if (progress) progress.textContent = `${done}/${TRAINING_TASKS.length}`;
      const fill = this.overlay.querySelector<HTMLElement>('#training-progress-fill');
      if (fill) fill.style.width = `${Math.round((done / TRAINING_TASKS.length) * 100)}%`;
      for (const task of TRAINING_TASKS) {
        this.overlay.querySelector(`[data-training-task="${task.id}"]`)?.classList.toggle('done', state.training.completed[task.id]);
      }
      this.trainingDummyMoving = state.training.dummyMoving;
      if (this.trainingDummyMoving === this.requestedDummyMoving) this.requestedDummyMoving = null;
      if (!this.trainingDummyMoving && this.requestedDummyMoving === null && this.dummyMode !== 0) {
        this.dummyMode = 0;
      } else if (this.trainingDummyMoving && this.requestedDummyMoving === null && this.dummyMode === 0) {
        this.dummyMode = 1;
      }
      this.updateDummyButton();
    }
    const countdown = this.overlay.querySelector<HTMLElement>('.countdown');
    if (countdown) {
      countdown.hidden = state.phase !== 'countdown';
      const number = countdown.querySelector('strong');
      if (number) number.textContent = String(Math.max(1, Math.ceil(state.countdownRemaining)));
    }
    if (this.lastPhase !== state.phase) {
      this.lastPhase = state.phase;
      this.overlay.classList.toggle('is-countdown', state.phase === 'countdown');
    }
  }

  toggleDummy(): boolean {
    const moving = !(this.requestedDummyMoving ?? this.trainingDummyMoving);
    this.requestedDummyMoving = moving;
    this.dummyMode = moving ? 1 : 0;
    this.updateDummyButton();
    return moving;
  }

  cycleDummyMode(): TrainingDummyMode {
    this.dummyMode = ((this.dummyMode + 1) % 4) as TrainingDummyMode;
    this.requestedDummyMoving = this.dummyMode !== 0;
    this.updateDummyButton();
    return this.dummyMode;
  }

  toggleArmory(force?: boolean): boolean {
    const drawer = this.overlay.querySelector<HTMLElement>('#training-armory-drawer');
    if (!drawer) return false;
    this.armoryOpen = force ?? !this.armoryOpen;
    drawer.hidden = !this.armoryOpen;
    drawer.classList.toggle('open', this.armoryOpen);
    if (this.armoryOpen) {
      drawer.innerHTML = renderArmoryDrawerContent(this.trainingWeapon);
      this.paintEmbeddedWeaponIcons(drawer);
    }
    return this.armoryOpen;
  }

  isArmoryOpen(): boolean {
    return this.armoryOpen && Boolean(this.overlay.querySelector('#training-armory-drawer:not([hidden])'));
  }

  toggleTrainingTasks(): void {
    this.tasksCollapsed = !(this.tasksCollapsed ?? false);
    const panel = this.overlay.querySelector<HTMLElement>('#training-tasks-panel');
    const button = this.overlay.querySelector<HTMLElement>('[data-action="toggle-training-tasks"]');
    panel?.classList.toggle('collapsed', this.tasksCollapsed);
    if (button) {
      button.textContent = this.tasksCollapsed ? '展开 ▾' : '收起 ▴';
      button.setAttribute('aria-expanded', String(!this.tasksCollapsed));
    }
  }

  toggleTrainingDock(): void {
    this.dockCollapsed = !this.dockCollapsed;
    const dock = this.overlay.querySelector<HTMLElement>('#training-dock');
    const button = this.overlay.querySelector<HTMLElement>('[data-action="toggle-training-dock"]');
    dock?.classList.toggle('collapsed', this.dockCollapsed);
    if (button) {
      button.textContent = this.dockCollapsed ? '展开 ▴' : '收起 ▾';
      button.setAttribute('aria-expanded', String(!this.dockCollapsed));
    }
  }

  resetTelemetry(): void {
    this.telemetry.resetAll(this.trainingWeapon);
    this.lastTelemetryHtml = '';
  }

  private syncTrainingDock(weaponId: WeaponId): void {
    if (this.lastDockWeapon === weaponId) return;
    this.lastDockWeapon = weaponId;
    const category = resolveTrainingCategory(weaponId);
    for (const button of this.overlay.querySelectorAll<HTMLElement>('.dock-cat')) {
      button.classList.toggle('active', button.dataset.family === category.family);
    }
    const variants = this.overlay.querySelector<HTMLElement>('#training-variants');
    if (variants) {
      variants.innerHTML = renderVariantButtons(weaponId);
      this.paintEmbeddedWeaponIcons(variants);
    }
    if (this.armoryOpen) {
      const drawer = this.overlay.querySelector<HTMLElement>('#training-armory-drawer');
      if (drawer && !drawer.hidden) {
        drawer.innerHTML = renderArmoryDrawerContent(weaponId);
        this.paintEmbeddedWeaponIcons(drawer);
      }
    }
  }

  private updateDummyButton(): void {
    const button = this.overlay.querySelector<HTMLElement>('[data-action="dummy-mode-cycle"]');
    const labelEl = this.overlay.querySelector<HTMLElement>('#dummy-mode-label');
    const meta = DUMMY_MODE_LABELS[this.dummyMode];
    if (labelEl && labelEl.textContent !== meta.label) labelEl.textContent = meta.label;
    if (button) {
      button.className = `dock-tool-mode mode-${meta.badge}`;
      button.title = `${meta.label}：${meta.hint}（点击切换下一种假人行为）`;
    }
  }

  private paintEmbeddedWeaponIcons(container: ParentNode): void {
    for (const canvas of container.querySelectorAll<HTMLCanvasElement>('canvas[data-weapon-icon]')) {
      const id = canvas.dataset.weaponIcon as WeaponId | undefined;
      if (!id) continue;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(createWeaponIconCanvas(id), 0, 0, canvas.width, canvas.height);
    }
  }

  private drawWeaponIcon(actorId: string, weaponId: WeaponId): void {
    if (this.weaponIcons.get(actorId) === weaponId) return;
    const canvas = this.overlay.querySelector<HTMLCanvasElement>(`#weapon-icon-${actorId}`);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(createWeaponIconCanvas(weaponId), 0, 0, canvas.width, canvas.height);
    this.weaponIcons.set(actorId, weaponId);
  }
}
