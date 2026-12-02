import { describe, expect, it } from 'vitest';
import { bogotaParts, inRange, rangeFor } from './dates';

describe('America/Bogota ranges', () => {
  const wednesday = new Date('2026-12-02T15:00:00-05:00');

  it('knows 2 Dec 2026 is a Wednesday', () => {
    expect(bogotaParts(wednesday)).toMatchObject({ year: 2026, month: 12, day: 2, weekday: 3 });
  });

  it('uses calendar days, Monday weeks and calendar months in Colombia', () => {
    const day = rangeFor('day', wednesday);
    expect(day.start.toISOString()).toBe('2026-12-02T05:00:00.000Z');
    expect(day.end.toISOString()).toBe('2026-12-03T05:00:00.000Z');

    const week = rangeFor('week', wednesday);
    expect(week.start.toISOString()).toBe('2026-11-30T05:00:00.000Z');
    expect(week.end.toISOString()).toBe('2026-12-07T05:00:00.000Z');

    const month = rangeFor('month', wednesday);
    expect(month.start.toISOString()).toBe('2026-12-01T05:00:00.000Z');
    expect(month.end.toISOString()).toBe('2027-01-01T05:00:00.000Z');
  });

  it('keeps late evening in the same Bogota day', () => {
    const day = rangeFor('day', wednesday);
    expect(inRange('2026-12-03T04:30:00.000Z', day.start, day.end)).toBe(true);
    expect(inRange('2026-12-03T05:30:00.000Z', day.start, day.end)).toBe(false);
  });
});
