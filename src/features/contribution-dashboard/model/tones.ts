// Words for the colour bands, so the meaning is not carried by colour alone (WCAG 1.4.1).
import type { HeatTone } from './table';

export const TONES: readonly { tone: HeatTone; label: string }[] = [
  { tone: 'up-4', label: 'at least double the Grand Total' },
  { tone: 'up-3', label: '50% or more above the Grand Total' },
  { tone: 'up-2', label: '30% or more above the Grand Total' },
  { tone: 'up-1', label: '10% or more above the Grand Total' },
  { tone: 'down-1', label: '10% or more below the Grand Total' },
  { tone: 'down-2', label: '30% or more below the Grand Total' },
  { tone: 'down-3', label: '50% or more below the Grand Total' },
  { tone: 'down-4', label: 'zero or less' },
];

export const toneLabel = (tone: HeatTone): string => TONES.find((t) => t.tone === tone)?.label ?? '';
