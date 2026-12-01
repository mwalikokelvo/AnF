import { parseCalcRequest, calculate } from '../kevo-calc';

describe('Kevo Calculator', () => {
  it('parses calc requests', () => {
    expect(parseCalcRequest('what is 2 plus 2')).toBe('2 plus 2');
    expect(parseCalcRequest('calculate 15 percent of 200')).toBe('15 percent of 200');
  });

  it('calculates basic expressions', () => {
    expect(calculate('2 plus 2')).toContain('4');
    expect(calculate('15 percent of 200')).toContain('30');
    expect(calculate('10 times 5')).toContain('50');
  });
});
