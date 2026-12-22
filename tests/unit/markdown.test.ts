import { describe, expect, it } from 'vitest';
import { inlineText, parseInline, parseMarkdown } from '@shared/markdown';

describe('the manual’s Markdown subset', () => {
  it('reads headings, paragraphs, lists, notes and images', () => {
    const blocks = parseMarkdown(
      [
        '# Title',
        '',
        'A paragraph',
        'on two lines.',
        '',
        '1. First step',
        '   continued.',
        '2. Second',
        '- a bullet right after',
        '',
        '> A note',
        '> on two lines.',
        '',
        '![The editor](../images/en/editor.webp)',
        '## Sub',
        '### Subsub',
      ].join('\n'),
    );
    expect(blocks.map((b) => b.type)).toEqual([
      'heading',
      'paragraph',
      'list',
      'list',
      'note',
      'image',
      'heading',
      'heading',
    ]);
    expect(blocks[1]).toEqual({
      type: 'paragraph',
      children: [{ type: 'text', text: 'A paragraph on two lines.' }],
    });
    expect(blocks[2]).toMatchObject({
      ordered: true,
      items: [[{ text: 'First step continued.' }], [{ text: 'Second' }]],
    });
    expect(blocks[3]).toMatchObject({ ordered: false });
    expect(blocks[5]).toEqual({ type: 'image', alt: 'The editor', src: '../images/en/editor.webp' });
    expect(blocks[7]).toMatchObject({ type: 'heading', level: 3 });
  });

  it('reads a paragraph that is only a link to a manual video as a video; other links stay links', () => {
    const blocks = parseMarkdown(
      [
        '[Video: exporting a PDF](../videos/en-export-pdf.mp4)',
        '',
        'See [the video](../videos/en-export-pdf.mp4) too.',
        '',
        '[A clip elsewhere](https://example.com/clip.mp4)',
        '',
        '[Not a video](../videos/en-export-pdf.webm)',
      ].join('\n'),
    );
    expect(blocks[0]).toEqual({
      type: 'video',
      caption: 'Video: exporting a PDF',
      src: '../videos/en-export-pdf.mp4',
    });
    expect(blocks.slice(1).map((b) => b.type)).toEqual(['paragraph', 'paragraph', 'paragraph']);
  });

  it('reads strong, emphasis, code and links, nested where it makes sense', () => {
    const inlines = parseInline(
      'Press **Export → _now_**, see `{nombre}` and [the guide](02-editor.md); snake_case_word.',
    );
    expect(inlines.map((i) => i.type)).toEqual(['text', 'strong', 'text', 'code', 'text', 'link', 'text']);
    expect(inlines[1]).toMatchObject({ children: [{ type: 'text' }, { type: 'em' }] });
    expect(inlines[5]).toMatchObject({ href: '02-editor.md', children: [{ text: 'the guide' }] });
    expect(inlineText(inlines)).toBe('Press Export → now, see {nombre} and the guide; snake_case_word.');
  });

  it('keeps markup as text: nothing becomes HTML', () => {
    const blocks = parseMarkdown('<img src=x onerror=alert(1)> **<b>bold</b>**');
    expect(blocks).toEqual([
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: '<img src=x onerror=alert(1)> ' },
          { type: 'strong', children: [{ type: 'text', text: '<b>bold</b>' }] },
        ],
      },
    ]);
  });
});
