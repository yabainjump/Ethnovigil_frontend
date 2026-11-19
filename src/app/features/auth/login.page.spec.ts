import { normalizeIdentifier } from './login.page';

describe('normalizeIdentifier', () => {
  it('keeps the dots and hyphens of an e-mail address', () => {
    expect(normalizeIdentifier('  Admin@EthnoVigil.local ')).toBe('admin@ethnovigil.local');
    expect(normalizeIdentifier('jean-paul.ndongo@uni-montagnes.cm')).toBe('jean-paul.ndongo@uni-montagnes.cm');
  });

  it('normalizes international and local phone numbers to E.164', () => {
    expect(normalizeIdentifier('+237 6 90-12.34 (56)')).toBe('+237690123456');
    expect(normalizeIdentifier('690 12 34 56')).toBe('+237690123456');
  });
});
