import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

/** Layout for secondary screens: back button, title, scrollable content. */
export function Screen({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <header className="relative flex h-14 items-center justify-center">
        <Button variant="ghost" size="icon" aria-label="Back" className="absolute left-0" onClick={onBack}>
          <ChevronLeft className="size-6" />
        </Button>
        <h1 className="text-lg font-semibold">{title}</h1>
      </header>
      <div className="flex flex-col gap-6 pt-2">{children}</div>
    </main>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 text-sm font-medium text-muted-foreground">{title}</h2>
      <div className="flex flex-col divide-y rounded-xl border bg-card">{children}</div>
    </section>
  );
}
