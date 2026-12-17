import raw from '../config/game.config.json';
import type { Category, Round } from './types';

export interface GameConfig {
  rounds: Record<string, { name: string; label: string; subtitle: string }>;
  composition: Record<Category, number>;
  passThreshold: number;
  targetMinutes: Record<Category, [number, number, number, number]>;
  penalties: {
    timeMax: number;
    timeFullAtFactor: number;
    hintLevels: [number, number, number];
    hintCap: number;
    wrong: number;
    wrongCap: number;
  };
  gradeCutoffs: { S: number; A: number; B: number };
  sudokuVariantChance: number;
}

export const config = raw as unknown as GameConfig;

export function roundInfo(r: Round) {
  return config.rounds[String(r)];
}

export function targetMs(category: Category, round: Round): number {
  return config.targetMinutes[category][round - 1] * 60_000;
}
