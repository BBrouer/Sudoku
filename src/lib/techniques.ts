import type { Technique } from '@/engine';

export const TECHNIQUE_NAME: Record<Technique, string> = {
  nakedSingle: 'Naked single',
  hiddenSingle: 'Hidden single',
  pointing: 'Pointing pair',
  boxLine: 'Box/line reduction',
  nakedPair: 'Naked pair',
  hiddenPair: 'Hidden pair',
  nakedTriple: 'Naked triple',
  hiddenTriple: 'Hidden triple',
  xWing: 'X-Wing',
  swordfish: 'Swordfish',
  xyWing: 'XY-Wing',
  simpleColouring: 'Simple colouring',
};
