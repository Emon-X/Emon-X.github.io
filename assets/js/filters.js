/**
 * filters.js — accessible category filter chip bar for the Projects section.
 */
import { el, hasValue } from './utils.js';

/**
 * Derive unique categories with counts from a list of project items.
 * @param {Array} items
 * @returns {Array<{ label: string, value: string, count: number }>}
 */
export function buildCategoryList(items) {
  const counts = new Map();
  for (const item of items) {
    const cat = hasValue(item.category) ? item.category.trim() : '';
    if (!cat) continue;
    counts.set(cat, (counts.get(cat) || 0) + 1);
  }
  return [
    { label: 'All', value: 'all', count: items.length },
    ...[...counts.entries()].map(([cat, count]) => ({ label: cat, value: cat, count })),
  ];
}

/**
 * Create a filter chip bar wrapped in a semantic <search> landmark.
 * @param {Array<{ label: string, value: string, count: number }>} categories
 * @param {(selectedValue: string) => void} onSelect
 * @returns {HTMLElement|null}
 */
export function createFilterBar(categories, onSelect) {
  if (categories.length <= 2) {
    // Only "All" and a single category: still useful if >= 2 distinct categories exist;
    // when all items share one category (length <= 2), hide redundant filter chips.
    if (categories.length < 2) return null;
  }

  let active = 'all';
  const buttons = categories.map((cat) => {
    const btn = el(
      'button',
      {
        type: 'button',
        class: 'chip',
        'aria-pressed': String(cat.value === active),
        dataset: { filter: cat.value },
        onClick: () => {
          if (active === cat.value) return;
          active = cat.value;
          for (const b of buttons) {
            b.setAttribute('aria-pressed', String(b.dataset.filter === active));
          }
          onSelect(active);
        },
      },
      [
        el('span', { text: cat.label }),
        el('span', { class: 'chip__count', 'aria-hidden': 'true', text: String(cat.count) }),
      ],
    );
    return btn;
  });

  return el('search', { 'aria-label': 'Filter projects by category' }, [
    el('div', { class: 'projects-toolbar' }, buttons),
  ]);
}
