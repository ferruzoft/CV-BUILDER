/** SA-20261223-06: "Inspect a file" reads any DOCX someone sends; it must stay fast and bounded. */
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { MAX_DOCX_PART_BYTES, readDocxMetadata } from '@core/export/docx-metadata';

async function docx(parts: Record<string, string>): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const [name, text] of Object.entries(parts)) zip.file(name, text);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

describe('readDocxMetadata on hostile files', () => {
  it('reads tens of thousands of unclosed tags in linear time', async () => {
    const bytes = await docx({
      'word/fontTable.xml': '<w:font w:name="a">'.repeat(50_000),
      'docProps/core.xml': '<dc:title>'.repeat(50_000),
      'docProps/custom.xml': '<property name="x">'.repeat(50_000),
      'word/document.xml': '<wp:docPr id="1"'.repeat(50_000),
    });
    const started = performance.now();
    const read = await readDocxMetadata(bytes);
    expect(performance.now() - started).toBeLessThan(1000);
    expect(read).toMatchObject({ title: '', embeddedFonts: [], customProperties: [], pictures: 0 });
  });

  it('refuses a part that unpacks past the limit instead of holding it in memory', async () => {
    const bytes = await docx({ 'word/document.xml': ' '.repeat(MAX_DOCX_PART_BYTES + 1) });
    expect(bytes.length).toBeLessThan(100_000);
    await expect(readDocxMetadata(bytes)).rejects.toThrow(/too large/);
  });

  it('still reads well-formed parts', async () => {
    const bytes = await docx({
      'docProps/core.xml':
        '<cp:coreProperties><dc:title>Jane &amp; Example</dc:title><dc:creator>Jane</dc:creator></cp:coreProperties>',
      'docProps/custom.xml':
        '<Properties><property fmtid="x" pid="2" name="Role"><vt:lpwstr>QA</vt:lpwstr></property></Properties>',
      'word/fontTable.xml':
        '<w:fonts><w:font w:name="Arimo"><w:embedRegular r:id="r1"/></w:font><w:font w:name="X"></w:font></w:fonts>',
      'word/document.xml':
        '<w:body><wp:docPr id="1" name="p" descr="Stars"/><wp:docPr id="2" name="q"/></w:body>',
    });
    expect(await readDocxMetadata(bytes)).toMatchObject({
      title: 'Jane & Example',
      author: 'Jane',
      customProperties: [{ key: 'Role', value: 'QA' }],
      embeddedFonts: ['Arimo'],
      pictures: 2,
      picturesWithAltText: 1,
    });
  });
});
