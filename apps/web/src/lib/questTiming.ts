import { formatDurationSeconds } from './duration';

/** How often a repeatable quest can be redone; 0 means no wait. */
export function formatRepeatWait(seconds: number): string {
  return seconds > 0 ? `every ${formatDurationSeconds(seconds)}` : 'no wait';
}

/**
 * Render a stored `YYYY-MM-DDTHH:mm` quest date in the reader's locale. The
 * game files carry no time zone, so the wall-clock value is shown as written.
 */
export function formatQuestDate(value: string): string {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return value;
  const [, y, mo, d, h, mi] = m.map(Number) as [number, number, number, number, number, number];
  return new Date(y, mo - 1, d, h, mi).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

/** Now, in the same `YYYY-MM-DDTHH:mm` wall-clock form as stored quest dates. */
export function questDateNow(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
