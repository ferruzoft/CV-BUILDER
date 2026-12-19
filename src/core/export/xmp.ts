/**
 * XMP metadata packet for PDFs (pdf-lib does not generate XMP outside PDF/A mode).
 * Mirrors the Info dictionary: dc:title, dc:creator, dc:description (= Subject), dc:subject
 * (keywords bag), dc:language, pdf:Keywords/Producer, xmp:CreatorTool and dates. Custom
 * properties go into a private namespace as name/value pairs (arbitrary key names are allowed).
 */

export interface XmpInput {
  title: string;
  author: string;
  subject: string;
  keywords: string[];
  language: string;
  producer: string;
  creatorTool: string;
  createDate: Date;
  modifyDate: Date;
  customProperties: { key: string; value: string }[];
}

export const CVB_NAMESPACE = 'http://ns.cv-builder.app/1.0/';

function x(text: string): string {
  return (
    text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      // Characters not allowed in XML 1.0
      // eslint-disable-next-line no-control-regex -- intentionally matching control characters
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  );
}

function iso(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function alt(value: string, lang: string): string {
  return (
    `<rdf:Alt><rdf:li xml:lang="x-default">${x(value)}</rdf:li>` +
    (lang ? `<rdf:li xml:lang="${x(lang)}">${x(value)}</rdf:li>` : '') +
    `</rdf:Alt>`
  );
}

export function buildXmp(m: XmpInput): string {
  const custom =
    m.customProperties.length === 0
      ? ''
      : `<cvb:properties><rdf:Bag>${m.customProperties
          .map(
            (p) =>
              `<rdf:li rdf:parseType="Resource"><cvb:name>${x(p.key)}</cvb:name><cvb:value>${x(p.value)}</cvb:value></rdf:li>`,
          )
          .join('')}</rdf:Bag></cvb:properties>`;
  return (
    `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>\n` +
    `<x:xmpmeta xmlns:x="adobe:ns:meta/">` +
    `<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">` +
    `<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" ` +
    `xmlns:pdf="http://ns.adobe.com/pdf/1.3/" xmlns:cvb="${CVB_NAMESPACE}">` +
    `<dc:format>application/pdf</dc:format>` +
    `<dc:title>${alt(m.title, m.language)}</dc:title>` +
    (m.author ? `<dc:creator><rdf:Seq><rdf:li>${x(m.author)}</rdf:li></rdf:Seq></dc:creator>` : '') +
    (m.subject ? `<dc:description>${alt(m.subject, m.language)}</dc:description>` : '') +
    (m.keywords.length
      ? `<dc:subject><rdf:Bag>${m.keywords.map((k) => `<rdf:li>${x(k)}</rdf:li>`).join('')}</rdf:Bag></dc:subject>`
      : '') +
    (m.language ? `<dc:language><rdf:Bag><rdf:li>${x(m.language)}</rdf:li></rdf:Bag></dc:language>` : '') +
    (m.keywords.length ? `<pdf:Keywords>${x(m.keywords.join(', '))}</pdf:Keywords>` : '') +
    (m.producer ? `<pdf:Producer>${x(m.producer)}</pdf:Producer>` : '') +
    (m.creatorTool ? `<xmp:CreatorTool>${x(m.creatorTool)}</xmp:CreatorTool>` : '') +
    `<xmp:CreateDate>${iso(m.createDate)}</xmp:CreateDate>` +
    `<xmp:ModifyDate>${iso(m.modifyDate)}</xmp:ModifyDate>` +
    `<xmp:MetadataDate>${iso(m.modifyDate)}</xmp:MetadataDate>` +
    custom +
    `</rdf:Description></rdf:RDF></x:xmpmeta>\n` +
    // Padding allows in-place edits by other tools, as recommended by the XMP spec.
    `${' '.repeat(2000)}\n<?xpacket end="w"?>`
  );
}
