import { PROTECTION_TIME } from '../../../src/game/core/constants';
import type { MatchState } from '../../../src/game/core/types';

/**
 * 测试专用辅助函数：将开局处于空降缓降状态的角色直接落到地图预设地面出生点，
 * 供专注测试地面碰撞、武器击退或平台导航的单元测试使用。
 */
export function groundActors(state: MatchState): void {
  const { map } = state.config;
  const centerX = map.width / 2;
  state.actors.forEach((actor, index) => {
    const spawn = map.spawns[index] ?? map.spawns[0] ?? { x: centerX, y: map.height - 100 };
    const support = map.platforms.find(
      (platform) => Math.abs(platform.y - spawn.y) <= 1 && spawn.x >= platform.x && spawn.x <= platform.x + platform.width,
    );
    actor.position = { ...spawn };
    actor.previous = { ...spawn };
    actor.moveVelocity = 0;
    actor.verticalVelocity = 0;
    actor.impulse = { x: 0, y: 0 };
    actor.facing = spawn.x < centerX ? 1 : -1;
    actor.groundedOn = support?.id ?? null;
    actor.airdropping = false;
    actor.protectionRemaining = PROTECTION_TIME;
    actor.jumpsRemaining = 2;
  });
}
