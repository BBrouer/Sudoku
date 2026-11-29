import type { Level } from '@/engine';

export const LEVEL_INFO: Record<Level, { label: string; blurb: string; text: string; bg: string }> = {
  novice: { label: 'Novice', blurb: 'Singles only', text: 'text-level-novice', bg: 'bg-level-novice' },
  normal: { label: 'Normal', blurb: 'Pairs and pointing', text: 'text-level-normal', bg: 'bg-level-normal' },
  experienced: {
    label: 'Experienced',
    blurb: 'Triples and X-Wing',
    text: 'text-level-experienced',
    bg: 'bg-level-experienced',
  },
  hard: { label: 'Hard', blurb: 'Swordfish, XY-Wing, colouring', text: 'text-level-hard', bg: 'bg-level-hard' },
};
