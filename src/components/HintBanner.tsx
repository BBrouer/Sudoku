import { X } from 'lucide-react';
import { type Hint, cellName } from '@/engine';
import { Button } from '@/components/ui/button';
import { TECHNIQUE_NAME } from '@/lib/techniques';

export function hintCells(hint: Hint | null): number[] {
  if (!hint) return [];
  switch (hint.kind) {
    case 'solved':
      return [];
    case 'mistake':
    case 'reveal':
      return [hint.cell];
    case 'step':
      return [...new Set([...hint.step.cells, ...hint.step.placements.map((p) => p.cell)])];
  }
}

interface HintBannerProps {
  hint: Hint;
  onApply: () => void;
  onDismiss: () => void;
}

export function HintBanner({ hint, onApply, onDismiss }: HintBannerProps) {
  let title = 'Hint';
  let text = '';
  let action = 'Apply';
  switch (hint.kind) {
    case 'solved':
      return null;
    case 'mistake':
      title = 'Mistake';
      text = `The number in ${cellName(hint.cell)} is wrong.`;
      action = 'Clear it';
      break;
    case 'reveal':
      text = `No logical step found. Reveal ${cellName(hint.cell)}?`;
      action = 'Reveal';
      break;
    case 'step':
      title = TECHNIQUE_NAME[hint.step.technique];
      text = hint.step.description;
      action = hint.step.placements.length ? `Fill in ${hint.step.placements[0].digit}` : 'Update notes';
      break;
  }

  return (
    <div role="status" className="flex items-start gap-3 rounded-lg border bg-card p-3 text-sm shadow-xs">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="text-muted-foreground">{text}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button size="sm" onClick={onApply}>
          {action}
        </Button>
        <Button size="sm" variant="ghost" aria-label="Dismiss hint" onClick={onDismiss}>
          <X />
        </Button>
      </div>
    </div>
  );
}
