/**
 * utils.js — small DOM and data helpers shared by every module.
 * All text is inserted with textContent, never innerHTML, so JSON content
 * cannot inject markup.
 */

/** Fetch and parse a JSON file. Cache is bypassed so admin edits show up after redeploy. */
export async function fetchJSON(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Could not load ${path} (HTTP ${res.status})`);
  return res.json();
}

/**
 * Create an element.
 * @param {string} tag
 * @param {Object} [props]  class, text, html-free attributes, dataset, on* handlers
 * @param {Array|Node|string} [children]
 */
export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  append(node, children);
  return node;
}

/** Append children (nodes, strings, arrays, null-safe). */
export function append(parent, children) {
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) append(parent, child);
    else parent.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return parent;
}

export const qs = (selector, root = document) => root.querySelector(selector);
export const qsa = (selector, root = document) => [...root.querySelectorAll(selector)];

/** True when a value is a non-empty string, non-empty array, or a number. */
export function hasValue(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

/** Only allow http(s), mailto, tel and relative URLs in rendered links. */
export function safeUrl(url) {
  if (!hasValue(url)) return null;
  const trimmed = String(url).trim();
  if (/^(https?:|mailto:|tel:)/i.test(trimmed)) return trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null; // block javascript:, data:, etc.
  return trimmed;
}

/** Attributes for links that open in a new tab. */
export function externalProps(url) {
  return /^https?:/i.test(url || '') ? { target: '_blank', rel: 'noopener noreferrer' } : {};
}

/** Build a two-tone heading: ["About", "me"] -> About <span class="accent">me</span> */
export function twoTone(parts, tag = 'h2', props = {}) {
  const [first = '', second = ''] = Array.isArray(parts) ? parts : [String(parts)];
  return el(tag, props, [first, second ? ' ' : '', second ? el('span', { class: 'accent', text: second }) : null]);
}

/** Split a full name so the highlighted part is wrapped in an accent span. */
export function highlightText(text, highlight) {
  if (!hasValue(highlight) || !text.includes(highlight)) return [text];
  const index = text.lastIndexOf(highlight);
  return [text.slice(0, index), el('span', { class: 'accent', text: highlight }), text.slice(index + highlight.length)];
}
