import { isAttackPreset, isDefencePreset, PRESET_LABEL } from '../league/presets';

/** The readable names of a recorded plan, for the coach's result card. */
export function planLabels(attack: string, defence: string): { attack: string; defence: string } | undefined {
  if (!isAttackPreset(attack) || !isDefencePreset(defence)) return undefined;
  return { attack: PRESET_LABEL[attack], defence: PRESET_LABEL[defence] };
}
