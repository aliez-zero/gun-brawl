import { getWeapon } from '../../../src/content/weapons';
import { airdropSpawnSeed, createActor, pickAirdropSpawn } from '../../../src/game/core/actors';
import type { ActorState, MatchState } from '../../../src/game/core/types';

export function respawnActor(actor: ActorState, state: MatchState): void {
  const index = Math.max(0, state.actors.indexOf(actor));
  const others = state.actors
    .filter((other) => other !== actor && other.status === 'alive')
    .map((other) => other.position);
  const nonce = (1 + actor.stats.falls + Math.round(state.elapsed * 60)) >>> 0;
  const seed = airdropSpawnSeed(state.config.seed, index, nonce);
  const spawn = pickAirdropSpawn(state.config.map, seed, others);
  const stats = actor.stats;
  const fresh = createActor(
    actor.config, spawn, actor.stocks, state.config.map.width / 2,
    actor.config.sidearm ? getWeapon(actor.config.sidearm) : state.config.startingWeapon,
  );
  fresh.airdropping = true;
  fresh.protectionRemaining = 0;
  Object.assign(actor, fresh);
  actor.stats = stats;
}
