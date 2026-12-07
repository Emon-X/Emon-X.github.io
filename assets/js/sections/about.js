/**
 * sections/about.js — formal biography, core focus highlights, and quick profile facts.
 */
import { el, hasValue, safeUrl } from '../utils.js';
import { icon } from '../icons.js';

export function renderAbout(container, { profile }) {
  if (!profile || !hasValue(profile.about)) return false;

  const paragraphs = profile.about
    .filter((p) => hasValue(p))
    .map((p) => el('p', { text: p }));

  if (!paragraphs.length) return false;

  const highlights = hasValue(profile.highlights)
    ? el(
        'ul',
        { class: 'tag-list about-highlights', role: 'list', 'aria-label': 'Focus areas' },
        profile.highlights.filter(hasValue).map((item) => el('li', { class: 'tag', text: item })),
      )
    : null;

  const metaItems = [];
  if (hasValue(profile.role)) {
    metaItems.push({ label: 'Primary Role', value: profile.role });
  }
  if (hasValue(profile.location)) {
    metaItems.push({ label: 'Location', value: profile.location });
  }
  if (hasValue(profile.contact?.email)) {
    const email = profile.contact.email.trim();
    metaItems.push({
      label: 'Email',
      node: el('a', { href: `mailto:${email}`, text: email }),
    });
  }
  if (profile.contact?.showPhone && hasValue(profile.contact?.phone)) {
    const phone = profile.contact.phone.trim();
    metaItems.push({
      label: 'Phone',
      node: el('a', { href: `tel:${phone.replace(/\s+/g, '')}`, text: phone }),
    });
  }

  const aside = metaItems.length
    ? el('aside', { class: 'card about-meta', 'aria-label': 'Quick facts' }, [
        el('h3', { class: 'about-meta__title', text: 'Profile Overview' }),
        el(
          'ul',
          { class: 'meta-list', role: 'list' },
          metaItems.map((m) =>
            el('li', { class: 'meta-list__item' }, [
              el('span', { class: 'meta-list__label', text: m.label }),
              el('span', { class: 'meta-list__value' }, m.node || m.value),
            ]),
          ),
        ),
        hasValue(profile.cv)
          ? el(
              'a',
              {
                class: 'btn btn--outline',
                href: safeUrl(profile.cv),
                download: 'Md_Solaiman_Hossain_Emon_CV.pdf',
              },
              [icon('download'), 'Download Resume (PDF)'],
            )
          : null,
      ])
    : null;

  container.replaceChildren(
    el('div', { class: 'about-grid' }, [
      el('div', {}, [el('div', { class: 'prose' }, paragraphs), highlights]),
      aside,
    ]),
  );

  return true;
}
