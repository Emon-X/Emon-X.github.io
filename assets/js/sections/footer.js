/**
 * sections/footer.js — minimal site footer with copyright, social links, and back-to-top.
 */
import { el, hasValue, safeUrl, externalProps } from '../utils.js';
import { icon } from '../icons.js';

export function renderFooter(footer, profile) {
  if (!footer || !profile) return;

  const year = new Date().getFullYear();
  const copyParts = [`© ${year} ${profile.name}`];
  if (hasValue(profile.location)) copyParts.push(profile.location);

  const social = (profile.social || []).filter((s) => safeUrl(s.url));

  footer.replaceChildren(
    el('div', { class: 'container footer__inner' }, [
      el('div', { class: 'footer__left' }, [
        el('p', { class: 'footer__copy', text: copyParts.join(' · ') }),
      ]),
      el('div', { class: 'footer__right' }, [
        social.length
          ? el(
              'ul',
              { class: 'icon-links', role: 'list', 'aria-label': 'Social links' },
              social.map((link) =>
                el(
                  'li',
                  {},
                  el(
                    'a',
                    {
                      class: 'icon-link',
                      href: safeUrl(link.url),
                      'aria-label': link.label,
                      title: link.label,
                      ...externalProps(link.url),
                    },
                    icon(link.icon),
                  ),
                ),
              ),
            )
          : null,
        el('a', { class: 'chip', href: '#top', 'aria-label': 'Back to top of page' }, [
          icon('arrowUp'),
          el('span', { text: 'Top' }),
        ]),
      ]),
    ]),
  );
}
