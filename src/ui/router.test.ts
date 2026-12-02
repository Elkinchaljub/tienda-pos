import { describe, expect, it } from 'vitest';
import { formatRoute, parseRoute } from './router';

describe('hash routes', () => {
  it('round-trips the main screens', () => {
    const samples = [
      { name: 'pos' as const },
      { name: 'pay' as const },
      { name: 'product-form' as const },
      { name: 'product-form' as const, id: 'abc-def' },
      { name: 'stock' as const, id: 'abc-def' },
      { name: 'customer' as const, id: 'cliente-1' },
    ];
    for (const route of samples) {
      expect(parseRoute(`#${formatRoute(route)}`)).toEqual(route);
    }
  });

  it('falls back to the register', () => {
    expect(parseRoute('')).toEqual({ name: 'pos' });
    expect(parseRoute('#/no-existe')).toEqual({ name: 'pos' });
  });
});
