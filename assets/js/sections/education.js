/**
 * sections/education.js — academic credentials, CGPA, and completed coursework.
 */
import { el, hasValue } from '../utils.js';

export function renderEducation(container, { education }) {
  const items = (education?.items || []).filter((item) => hasValue(item.degree));
  if (!items.length) return false;

  container.replaceChildren(
    el(
      'div',
      { class: 'edu-list' },
      items.map((item) => {
        const periodParts = [item.start, item.end].filter(hasValue);
        const statusLine = [periodParts.join(' – '), item.status].filter(hasValue).join(' · ');
        const courses = normalizeCourses(item.courses);

        return el('article', { class: 'card edu-card' }, [
          el('div', { class: 'edu-card__header' }, [
            el('div', {}, [
              el('h3', { class: 'edu-card__degree', text: item.degree }),
              hasValue(item.institution)
                ? el('p', { class: 'edu-card__inst', text: item.institution })
                : null,
              hasValue(statusLine)
                ? el('p', { class: 'edu-card__status', text: statusLine })
                : null,
            ]),
            hasValue(item.cgpa)
              ? el('div', { class: 'edu-card__cgpa' }, [
                  el('span', { class: 'edu-card__cgpa-val', text: `CGPA ${item.cgpa}` }),
                  hasValue(item.cgpaNote)
                    ? el('span', { class: 'edu-card__cgpa-note', text: item.cgpaNote })
                    : null,
                ])
              : null,
          ]),
          courses.length
            ? el(
                'div',
                { class: 'course-groups' },
                courses.map((group) =>
                  el('div', {}, [
                    hasValue(group.group)
                      ? el('h4', { class: 'course-group__title', text: group.group })
                      : null,
                    el(
                      'ul',
                      { class: 'tag-list', role: 'list' },
                      group.items.map((c) => el('li', { class: 'tag', text: c })),
                    ),
                  ]),
                ),
              )
            : null,
        ]);
      }),
    ),
  );

  return true;
}

function normalizeCourses(courses) {
  if (!Array.isArray(courses) || !courses.length) return [];
  if (typeof courses[0] === 'string') {
    return [{ group: 'Completed Coursework', items: courses.filter(hasValue) }];
  }
  return courses
    .filter((g) => g && hasValue(g.items))
    .map((g) => ({ group: g.group || '', items: g.items.filter(hasValue) }));
}
