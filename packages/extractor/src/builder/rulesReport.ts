import type { ApplyReport } from '@scrolled/game-db/db/content';

export function printRulesReport(report: ApplyReport, write: (line: string) => void): void {
  const hidden = Object.entries(report.hidden)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${n} ${k}`)
    .join(', ');
  write(`    hidden: ${hidden || 'nothing'}\n`);
  for (const c of report.corrections) {
    if (c.status === 'changed') {
      write(
        `    correction ${c.id}: the game files now say ${String(c.current)}; the author's value still applies\n`,
      );
    } else if (c.status === 'missing') {
      write(
        `    correction ${c.id}: its entry is no longer in the game files, so it does nothing\n`,
      );
    }
  }
}
