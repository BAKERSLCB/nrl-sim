import type Phaser from 'phaser';
import { expect, it, vi } from 'vitest';
import type { Snapshot } from '../../../src/match/core/snapshot';
import { DuelLayer } from '../../../src/match/view/duelLayer';

it('rings both players in a repeat duel without connecting them', () => {
  const g = { setDepth: vi.fn().mockReturnThis(), lineStyle: vi.fn().mockReturnThis(),
    lineBetween: vi.fn(), strokeEllipse: vi.fn(), clear: vi.fn() };
  const scene = { add: { graphics: () => g } } as unknown as Phaser.Scene;
  const layer = new DuelLayer(scene, 1);
  const winner = { side: 'home', slot: 3, who: 'runner', name: 'Alex' } as const;
  const loser = { side: 'away', slot: 3, who: 'chaser', name: 'Sam' } as const;
  const snap: Snapshot = {
    tick: 10, label: '', events: [], ball: { x: 30, y: 20, lift: 0.8, holder: winner },
    players: [winner, loser].map(p => ({ ...p, x: 30, y: 20, pose: 'run' as const, headX: 1, speed: 5 })),
  };
  layer.note({ winner, loser, wins: 2, text: 'Alex steps Sam again!' });
  layer.update(16, 1, snap, side => ({ x: side === 'home' ? 100 : 150, y: 60 }));
  expect(g.strokeEllipse).toHaveBeenCalledWith(100, 60, 23, 10);
  expect(g.strokeEllipse).toHaveBeenCalledWith(150, 60, 23, 10);
  expect(g.lineBetween).not.toHaveBeenCalled();
});
