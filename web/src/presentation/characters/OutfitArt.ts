import type { CharacterAppearance } from '../../game/core/types';
import type { HumanoidPart } from './HumanoidRig';
import { artBrush } from './ArtBrush';
import { paintAstronaut } from './AstronautArt';
import { paintCowboyPart } from './CowboyArt';
import { paintKnight } from './KnightArt';
import { paintOperative } from './OperativeArt';
import { paintRonin } from './RoninArt';

/** All five outfit painters draw natively 1:1 in heroic human bone space. */
export function paintOutfitPart(ctx: CanvasRenderingContext2D, look: CharacterAppearance, part: HumanoidPart): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (look.outfit === 'cowboy') {
    paintCowboyPart(ctx, look, part);
  } else {
    const brush = artBrush(ctx, look);
    switch (look.outfit) {
      case 'ronin': paintRonin(part, brush); break;
      case 'operative': paintOperative(part, brush); break;
      case 'astronaut': paintAstronaut(part, brush); break;
      case 'knight': paintKnight(part, brush); break;
    }
  }
  ctx.restore();
}
