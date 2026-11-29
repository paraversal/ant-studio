// kit:motion@1.0.1 — library file, do not edit. Update with: kit update motion
import type { Strength } from './define.ts';

export type Level = Exclude<Strength, 'skip'> | 'off';

export const isPlayful = (value: Level): boolean => value === 'playful' || value === 'big';
