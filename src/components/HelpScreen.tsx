import { ChevronDown } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { LEVELS, type Level, TECHNIQUE_LEVEL, type Technique } from '@/engine';
import { Screen } from '@/components/Screen';
import { LEVEL_INFO } from '@/lib/levels';
import { TECHNIQUE_NAME } from '@/lib/techniques';
import { cn } from '@/lib/utils';

const TECHNIQUE_HELP: Record<Technique, string> = {
  nakedSingle: 'A cell has only one possible number left.',
  hiddenSingle: 'A number fits in only one cell of a row, column or box.',
  pointing:
    'Inside a box, a number can only go in one row (or column). It can then be removed from the rest of that row outside the box.',
  boxLine:
    'In a row (or column), a number can only go inside one box. It can then be removed from the rest of that box.',
  nakedPair:
    'Two cells in a unit both hold only the same two numbers. Those numbers can be removed from the other cells in the unit.',
  hiddenPair:
    'Two numbers can only go in the same two cells of a unit. Any other notes in those two cells can be removed.',
  nakedTriple: 'Like a naked pair, but three cells sharing three numbers between them.',
  hiddenTriple: 'Like a hidden pair, but three numbers confined to the same three cells.',
  xWing:
    'In two rows, a number can only go in the same two columns. It must take one of each column, so it can be removed from those columns everywhere else (and the same with rows and columns swapped).',
  swordfish:
    'The X-Wing pattern across three rows and three columns: the number is confined to three columns in three rows, so it can be removed from those columns elsewhere.',
  xyWing:
    'A pivot cell with two options {X,Y} sees two wing cells {X,Z} and {Y,Z}. Whatever the pivot is, one wing must be Z, so Z can be removed from cells that see both wings.',
  simpleColouring:
    'Follow chains of cells where a number has exactly two places in a unit, colouring them alternately. One colour must be true: a cell seeing both colours can’t hold the number, and if two cells of one colour see each other, that colour is false.',
};

const byLevel = (level: Level) =>
  (Object.keys(TECHNIQUE_LEVEL) as Technique[]).filter((t) => TECHNIQUE_LEVEL[t] === level);

export function HelpScreen({ onBack, focus }: { onBack: () => void; focus?: Technique | null }) {
  // Opened from Statistics' "Practise these": show that technique.
  const focused = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    // Block body on purpose: newer browsers return a value from scrollIntoView,
    // which React would mistake for a cleanup function.
    focused.current?.scrollIntoView({ block: 'center' });
  }, []);
  return (
    <Screen title="How to play" onBack={onBack}>
      <Card title="The rules">
        <p>Fill the grid so every row, every column and every 3×3 box contains the numbers 1 to 9 exactly once.</p>
        <p>Each puzzle has exactly one solution, and you never need to guess: it can always be solved by logic.</p>
      </Card>

      <Card title="Controls">
        <ul className="list-disc space-y-1 pl-5">
          <li>Tap a cell, then a number. Tap the same number again to clear it.</li>
          <li>
            <strong>Notes</strong> switches the number pad to pencil marks for keeping track of options.
          </li>
          <li>
            <strong>Hint</strong> explains the next logical step; tap its button to apply it. Novice and Normal have
            unlimited hints, Experienced and Hard have three per game.
          </li>
          <li>The small number under each digit shows how many are left to place.</li>
        </ul>
        <p className="text-muted-foreground">
          Keyboard: arrows move, 1–9 enter, Shift+number adds a note, N toggles notes, Backspace erases, H shows a
          hint, Ctrl/⌘+Z undoes, P pauses.
        </p>
      </Card>

      <Card title="Time and score">
        <p>
          Your <strong>total time</strong> is the solve time plus <strong>30 seconds for each hint</strong> and{' '}
          <strong>10 seconds for each mistake</strong>. Best times and the daily ranking use the total time.
        </p>
        <p>
          <strong>Score</strong> = base points for the level (Novice 100, Normal 250, Experienced 500, Hard 1000) × speed.
          Speed is the level’s par time (6, 12, 20 or 30 minutes) divided by your total time, between 0.5 and 2.
        </p>
      </Card>

      <section className="flex flex-col gap-2">
        <h2 className="px-1 text-sm font-medium text-muted-foreground">Techniques by level</h2>
        <p className="px-1 text-sm text-muted-foreground">
          Each level needs the techniques listed for it, plus everything from easier levels.
        </p>
        {LEVELS.map((level) => (
          <div key={level} className="flex flex-col gap-2">
            <h3 className={cn('px-1 pt-2 text-sm font-semibold', LEVEL_INFO[level].text)}>{LEVEL_INFO[level].label}</h3>
            {byLevel(level).map((t) => (
              <details
                key={t}
                ref={t === focus ? focused : undefined}
                open={t === focus || undefined}
                className={cn('group rounded-xl border bg-card', t === focus && 'ring-2 ring-entry')}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between p-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
                  {TECHNIQUE_NAME[t]}
                  <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <p className="px-4 pb-4 text-sm text-muted-foreground">{TECHNIQUE_HELP[t]}</p>
              </details>
            ))}
          </div>
        ))}
      </section>
    </Screen>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border bg-card p-4 text-sm">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}
