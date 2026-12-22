import { describe, expect, it } from 'vitest';
import { parseByteRange } from '../../src/main/byte-range';

describe('parseByteRange (videos over app://, ADR 0030)', () => {
  const size = 1000;

  it('serves the whole file without a Range header', () => {
    expect(parseByteRange(null, size)).toEqual({ kind: 'whole' });
  });

  it('reads the forms Chromium sends: from-to, from- (to the end) and the last n bytes', () => {
    expect(parseByteRange('bytes=0-99', size)).toEqual({ kind: 'part', start: 0, end: 99 });
    expect(parseByteRange('bytes=500-', size)).toEqual({ kind: 'part', start: 500, end: 999 });
    expect(parseByteRange('bytes=-100', size)).toEqual({ kind: 'part', start: 900, end: 999 });
    expect(parseByteRange('Bytes = 10 - 20', size)).toEqual({ kind: 'part', start: 10, end: 20 });
  });

  it('clips an end past the file, and the last n bytes of a smaller file', () => {
    expect(parseByteRange('bytes=900-5000', size)).toEqual({ kind: 'part', start: 900, end: 999 });
    expect(parseByteRange('bytes=-5000', size)).toEqual({ kind: 'part', start: 0, end: 999 });
  });

  it('refuses a range outside the file (416)', () => {
    expect(parseByteRange('bytes=1000-', size)).toEqual({ kind: 'unsatisfiable' });
    expect(parseByteRange('bytes=50-10', size)).toEqual({ kind: 'unsatisfiable' });
    expect(parseByteRange('bytes=-0', size)).toEqual({ kind: 'unsatisfiable' });
  });

  it('answers several ranges, other units or nonsense with the whole file', () => {
    expect(parseByteRange('bytes=0-1,5-6', size)).toEqual({ kind: 'whole' });
    expect(parseByteRange('items=0-1', size)).toEqual({ kind: 'whole' });
    expect(parseByteRange('bytes=-', size)).toEqual({ kind: 'whole' });
  });
});
