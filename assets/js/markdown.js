/**
 * markdown.js — lightweight, zero-dependency Markdown-to-DOM renderer.
 * Builds real DOM nodes with textContent (never innerHTML), so untrusted or
 * edited Markdown strings cannot inject raw HTML or scripts.
 *
 * Supported syntax:
 * - Headings (#, ##, ### — mapped to h3/h4/h5 inside cards/dialogs)
 * - Unordered (- / *) and ordered (1.) lists
 * - Code blocks (```)
 * - Paragraphs
 * - Inline: **bold**, *italic*, `code`, [label](https://...)
 */
import { el, safeUrl, externalProps } from './utils.js';

/**
 * Render Markdown string into a DocumentFragment.
 * @param {string} source
 * @returns {DocumentFragment}
 */
export function renderMarkdown(source) {
  const frag = document.createDocumentFragment();
  if (!source || typeof source !== 'string') return frag;

  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      frag.append(el('pre', { class: 'md-pre' }, el('code', { text: codeLines.join('\n') })));
      continue;
    }

    // Heading (# -> h3, ## -> h4, ###+ -> h5 to preserve page heading hierarchy)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(5, headingMatch[1].length + 2);
      frag.append(el(`h${level}`, { class: 'md-heading' }, parseInline(headingMatch[2])));
      i += 1;
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^[-*]\s+/, '');
        items.push(el('li', {}, parseInline(itemText)));
        i += 1;
      }
      frag.append(el('ul', { class: 'md-list' }, items));
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^\d+\.\s+/, '');
        items.push(el('li', {}, parseInline(itemText)));
        i += 1;
      }
      frag.append(el('ol', { class: 'md-list md-list--ordered' }, items));
      continue;
    }

    // Paragraph (join consecutive plain lines)
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,4}|\d+\.|[-*])\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    frag.append(el('p', { class: 'md-p' }, parseInline(paraLines.join(' '))));
  }

  return frag;
}

const INLINE_TOKEN = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\[[^\]]+\]\([^)\s]+\))/g;

/** Parse inline formatting into an array of strings and DOM nodes. */
export function parseInline(text) {
  const out = [];
  let lastIndex = 0;

  for (const match of text.matchAll(INLINE_TOKEN)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) out.push(text.slice(lastIndex, idx));
    const token = match[0];

    if (token.startsWith('**') && token.endsWith('**')) {
      out.push(el('strong', {}, parseInline(token.slice(2, -2))));
    } else if (token.startsWith('*') && token.endsWith('*')) {
      out.push(el('em', {}, parseInline(token.slice(1, -1))));
    } else if (token.startsWith('`') && token.endsWith('`')) {
      out.push(el('code', { class: 'md-code', text: token.slice(1, -1) }));
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      const href = linkMatch ? safeUrl(linkMatch[2]) : null;
      if (linkMatch && href) {
        out.push(el('a', { href, ...externalProps(href), text: linkMatch[1] }));
      } else {
        out.push(token);
      }
    } else {
      out.push(token);
    }
    lastIndex = idx + token.length;
  }

  if (lastIndex < text.length) out.push(text.slice(lastIndex));
  return out;
}
