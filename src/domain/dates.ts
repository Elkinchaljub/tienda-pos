const TZ = 'America/Bogota';

export type ReportPreset = 'day' | 'week' | 'month';

export interface ZonedDate {
  year: number;
  month: number;
  day: number;
  /** 1 = Monday … 7 = Sunday */
  weekday: number;
}

export function bogotaParts(date: Date): ZonedDate {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((part) => [part.type, part.value]));
  const weekdayMap: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    weekday: weekdayMap[parts.weekday] ?? 1,
  };
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function bogotaStartOfDay(year: number, month: number, day: number): Date {
  return new Date(`${year}-${pad(month)}-${pad(day)}T00:00:00-05:00`);
}

export function rangeFor(preset: ReportPreset, now: Date): { start: Date; end: Date } {
  const { year, month, day, weekday } = bogotaParts(now);
  const startOfDay = bogotaStartOfDay(year, month, day);
  if (preset === 'day') {
    return { start: startOfDay, end: new Date(startOfDay.getTime() + 86_400_000) };
  }
  if (preset === 'week') {
    const start = new Date(startOfDay.getTime() - (weekday - 1) * 86_400_000);
    return { start, end: new Date(start.getTime() + 7 * 86_400_000) };
  }
  const start = bogotaStartOfDay(year, month, 1);
  const end = month === 12 ? bogotaStartOfDay(year + 1, 1, 1) : bogotaStartOfDay(year, month + 1, 1);
  return { start, end };
}

export function inRange(iso: string, start: Date, end: Date): boolean {
  const time = new Date(iso).getTime();
  return time >= start.getTime() && time < end.getTime();
}

export function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: TZ,
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}
