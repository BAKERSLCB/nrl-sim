import type Phaser from 'phaser';
import { CENTRE, FOOT } from '../../../art/prototype/player';
import type { CarryPose } from '../chibi/carry';

/** Follow the painted soles, including the leg tucked up on the way down.
 * The jets splay away from the jumper. Their last puffs stay on the turf. */
export function drawRockets(g: Phaser.GameObjects.Graphics, x: number, y: number, age: number,
  lift: number, pose: CarryPose, left: boolean) {
  if (age <= -4 || age >= 5) return;
  const dir = left ? -1 : 1;
  const power = Math.min(1, (age + 4) / 2, Math.max(0, (3 - age) / 2));
  const patch = (u: number, v: number, size: number, h: number, c: number, opacity = 1) =>
    g.fillStyle(c, opacity).fillRect(Math.round(u - size / 2), Math.round(v), size, h);
  const nearSide = pose.near.ankle[0] < pose.far.ankle[0] ? -dir : dir;
  for (const leg of [pose.near, pose.far]) {
    const side = leg === pose.near ? nearSide : -nearSide;
    const bootX = x + dir * (leg.ankle[0] / 4 - CENTRE + 1);
    const bootY = y - lift + leg.ankle[1] / 4 - FOOT + 2;
    if (power > 0) {
      const length = Math.round(Math.min(22, y + 3 - bootY) * power);
      // A red cuff, chrome lip, and one hot white core in each orange plume.
      patch(bootX, bootY - 2, 9, 4, 0x34213c, power);
      patch(bootX, bootY - 2, 7, 2, 0xf24d32, power);
      patch(bootX, bootY, 7, 1, 0xc0eeff, power);
      for (let j = 1; j <= length; j++) {
        const t = j / length;
        const u = bootX + side * j * (.28 + .42 * t);
        const w = Math.ceil(4 * (1 - t));
        patch(u, bootY + j, 2 * w + 2, 1, 0xee5227, power);
        if (w > 0) patch(u, bootY + j, 2 * w, 1, 0xffb325, power);
        if (w > 1) patch(u, bootY + j, w, 1, 0xfffee2, power);
      }
    }
    const spread = (age + 3) / 8;
    if (spread <= 0) continue;
    const fade = 4 * spread * (1 - spread);
    for (let i = 0; i < 3; i++) {
      const dx = side * (7 + (17 + 6 * i) * spread);
      const dy = 1 - (i === 1 ? 6 : 3) * fade;
      patch(x + dx, y + dy, 8, 3, 0x7793a1, .76 * fade);
      patch(x + dx, y + dy - 1, 6, 3, 0xdde8dd, fade);
      patch(x + dx + side, y + dy - 2, 3, 1, 0xfff8db, fade);
    }
  }
}
