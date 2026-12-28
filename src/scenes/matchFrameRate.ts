import type Phaser from 'phaser';

type FrameClock = {
  loop: Pick<Phaser.Core.TimeStep, 'callback'>;
  scale: { on(event: string, fn: () => void): void; off(event: string, fn: () => void): void };
  canvas: EventTarget;
};

/** The DOM owns Pause and its Settings. The match is already held. Give its
 * backdrop the same two draws a second as a covered club, and never charge
 * time behind that sheet to the next live step. */
export function matchFrameRate(game: FrameClock, paused: () => boolean): () => void {
  const { loop, scale, canvas } = game;
  const original = loop.callback;
  let due = -Infinity;
  const reset = (): void => { due = -Infinity; };
  const draw: typeof original = (time, delta) => {
    if (paused()) {
      if (time < due) return;
      due = time + 500;
    } else reset();
    original.call(loop, time, delta);
  };
  loop.callback = draw;
  scale.on('resize', reset);
  canvas.addEventListener('webglcontextrestored', reset);
  return () => {
    if (loop.callback === draw) loop.callback = original;
    scale.off('resize', reset);
    canvas.removeEventListener('webglcontextrestored', reset);
  };
}
