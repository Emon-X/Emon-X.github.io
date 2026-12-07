/**
 * sections/skills.js — grouped technical skills rendered from data/skills.json.
 */
import { el, hasValue } from '../utils.js';
import { icon } from '../icons.js';

export function renderSkills(container, { skills }) {
  const groups = (skills?.groups || []).filter((g) => hasValue(g.title) && hasValue(g.items));
  if (!groups.length) return false;

  container.replaceChildren(
    el(
      'div',
      { class: 'grid grid--3' },
      groups.map((group) =>
        el('article', { class: 'card card--lift skill-card' }, [
          el('div', { class: 'skill-card__head' }, [
            el('span', { class: 'skill-card__icon', 'aria-hidden': 'true' }, icon(group.icon || 'code')),
            el('h3', { class: 'skill-card__title', text: group.title }),
          ]),
          el(
            'ul',
            { class: 'tag-list', role: 'list' },
            group.items.filter(hasValue).map((skill) => el('li', { class: 'tag', text: skill })),
          ),
        ]),
      ),
    ),
  );

  return true;
}
