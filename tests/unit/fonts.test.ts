import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUNDLED_FONTS } from '@core/themes/fonts';

const FONTS = resolve(__dirname, '../../resources/fonts');

describe('bundled fonts', () => {
  it.each(BUNDLED_FONTS.map((f) => [f.family, f] as const))(
    '%s ships 4 TrueType styles and its OFL license',
    (_name, font) => {
      for (const file of Object.values(font.files)) {
        const bytes = readFileSync(join(FONTS, file));
        // TrueType signature 0x00010000
        expect([...bytes.subarray(0, 4)]).toEqual([0, 1, 0, 0]);
      }
      const licensePath = join(FONTS, dirname(font.files.regular), 'OFL.txt');
      expect(existsSync(licensePath)).toBe(true);
      expect(readFileSync(licensePath, 'utf8')).toContain('SIL Open Font License, Version 1.1');
      expect(font.license).toContain('SIL Open Font License 1.1');
    },
  );
});
