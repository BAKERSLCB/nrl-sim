// Labs: match controls (Leon, 30 Oct), the pop-ups from before big words (#1574) and the card week (#846). Every experiment starts off.
// `smallPrint` says when a switch takes effect; absent, it is the next match.
export const EXPERIMENTS = [{
  id: 'match-controls',
  label: 'Match controls',
  note: 'Retro Bowl style: swipe to pass, step and kick on your own sets. Results count.',
}, {
  id: 'old-pop-ups',
  label: 'Old match pop-ups',
  note: 'The small pop-ups from before big words, to compare. No name on the ball runner.',
}, {
  id: 'card-week',
  label: 'Card week',
  note: 'Adds Card week (test) to new League careers and the Silver City presets to Roguelite starts.',
  smallPrint: 'Existing careers keep their cards when you switch this off.',
}] as const;
