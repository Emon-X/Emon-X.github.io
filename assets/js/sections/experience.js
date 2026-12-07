/**
 * sections/experience.js — chronological work and mentorship experience.
 * Missing dates or organizations are omitted cleanly without placeholder text.
 */
import { el, hasValue } from '../utils.js';
import { icon } from '../icons.js';

export function renderExperience(container, { experience }) {
  const items = (experience?.items || []).filter((item) => hasValue(item.role));
  if (!items.length) return false;

  container.replaceChildren(
    el(
      'ol',
      { class: 'timeline', role: 'list' },
      items.map((item) => {
        const period = formatPeriod(item);
        const orgParts = [item.organization, item.type, item.location].filter(hasValue);

        return el('li', { class: 'timeline__item' }, [
          el('article', { class: 'card exp-card' }, [
            el('div', { class: 'exp-card__header' }, [
              el('div', {}, [
                el('h3', { class: 'exp-card__role', text: item.role }),
                orgParts.length
                  ? el('p', { class: 'exp-card__org', text: orgParts.join(' · ') })
                  : null,
              ]),
              period
                ? el('span', { class: 'exp-card__date' }, [icon('calendar'), el('span', { text: period })])
                : null,
            ]),
            hasValue(item.summary) ? el('p', { class: 'exp-card__summary', text: item.summary }) : null,
            hasValue(item.points)
              ? el(
                  'ul',
                  { class: 'exp-card__points' },
                  item.points.filter(hasValue).map((pt) => el('li', { text: pt })),
                )
              : null,
            hasValue(item.tech)
              ? el(
                  'ul',
                  { class: 'tag-list exp-card__tech', role: 'list', 'aria-label': 'Technologies used' },
                  item.tech.filter(hasValue).map((t) => el('li', { class: 'tag', text: t })),
                )
              : null,
          ]),
        ]);
      }),
    ),
  );

  return true;
}

function formatPeriod(item) {
  const start = hasValue(item.start) ? String(item.start).trim() : '';
  const end = item.current ? 'Present' : hasValue(item.end) ? String(item.end).trim() : '';
  if (start && end) return `${start} – ${end}`;
  if (start) return start;
  if (item.current) return 'Present';
  return '';
}
