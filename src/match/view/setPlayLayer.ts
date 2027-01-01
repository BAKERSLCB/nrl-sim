import type Phaser from 'phaser';
import type { ContactPlayer, Snapshot } from '../core/snapshot';
import type { Vec } from '../core/vec';
import { flightPlayer } from './handling';

/** Above the pitch shadows and below the players. */
const DEPTH = -79_995;
const BALL_RUNNER = 0xffdf83;
const SUPPORT = 0xffeed0;
const DECOY = 0xd7edff;
const OUTLINE = 0x141e24;

/** Paint the current script from the same picture as the players, including on seek and replay. */
export class SetPlayLayer {
  private readonly g: Phaser.GameObjects.Graphics;
  private painted = false;

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(DEPTH);
  }

  update(snap: Snapshot, zoom: number, feet: (side: ContactPlayer['side'], slot: number) => Vec | null): void {
    if (this.painted) this.g.clear();
    this.painted = false;
    const play = snap.setPlay;
    if (!play) return;
    const at = (ref: ContactPlayer) => flightPlayer(snap, ref) && feet(ref.side, ref.slot);
    const runner = at(play.runner);
    if (!runner) return;
    const px = 1 / Math.max(0.25, zoom);
    this.painted = true;
    for (const ref of play.decoys) {
      const decoy = at(ref);
      if (!decoy) continue;
      // Outside the kit ring and shoes, so the two marks stay visible in a close-up.
      for (const side of [-1, 1]) {
        const x = decoy.x + side * 16 * px, y = decoy.y + 4 * px;
        this.g.lineStyle(3 * px, OUTLINE, 0.8).lineBetween(x - 3 * px, y, x + 3 * px, y);
        this.g.lineStyle(1.5 * px, DECOY, 0.95).lineBetween(x - 3 * px, y, x + 3 * px, y);
      }
    }
    const next = play.next && at(play.next);
    if (next) this.ring(next, px, 33, SUPPORT, 0.82);
    this.ring(runner, px, 38, BALL_RUNNER, 1);
  }

  private ring(at: Vec, px: number, width: number, color: number, alpha: number): void {
    const y = at.y + 4 * px;
    this.g.lineStyle(3.5 * px, OUTLINE, 0.8 * alpha).strokeEllipse(at.x, y, width * px, 12 * px);
    this.g.lineStyle(1.7 * px, color, alpha).strokeEllipse(at.x, y, width * px, 12 * px);
  }

  destroy(): void {
    this.g.destroy();
  }
}
