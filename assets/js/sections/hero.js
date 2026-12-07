/**
 * sections/hero.js — name, role, tagline, calls to action, social links, portrait.
 */
import { el, hasValue, highlightText, safeUrl, externalProps } from '../utils.js';
import { icon } from '../icons.js';

/**
 * @param {HTMLElement} root     the #top section
 * @param {Object}      profile  data/profile.json
 * @param {Object}      options  { hasProjects: boolean }
 */
export function renderHero(root, profile, { hasProjects = false } = {}) {
  const roles = hasValue(profile.roles) ? profile.roles : [profile.role].filter(Boolean);

  const eyebrow = roles.length
    ? el(
        'p',
        { class: 'hero__eyebrow' },
        roles.flatMap((role, i) => [
          i > 0 ? el('span', { class: 'hero__eyebrow-sep', 'aria-hidden': 'true' }) : null,
          el('span', { text: role }),
        ]),
      )
    : null;

  const title = el('h1', { class: 'hero__title', id: 'hero-title' }, highlightText(profile.name, profile.nameHighlight));

  const tagline = hasValue(profile.tagline) ? el('p', { class: 'hero__tagline', text: profile.tagline }) : null;

  const meta = hasValue(profile.location)
    ? el('ul', { class: 'hero__meta', role: 'list' }, [
        el('li', {}, [icon('mapPin'), el('span', { text: profile.location })]),
      ])
    : null;

  const actions = el('div', { class: 'hero__actions' }, [
    hasProjects
      ? el('a', { class: 'btn btn--primary', href: '#projects' }, ['View Projects', icon('arrowRight')])
      : null,
    hasValue(profile.cv)
      ? el('a', { class: hasProjects ? 'btn btn--outline' : 'btn btn--primary', href: safeUrl(profile.cv), download: 'Md_Solaiman_Hossain_Emon_CV.pdf' }, [
          icon('download'),
          'Download CV',
        ])
      : null,
  ]);

  const social = hasValue(profile.social)
    ? el(
        'ul',
        { class: 'icon-links hero__social', role: 'list', 'aria-label': 'Profiles and contact' },
        profile.social
          .filter((link) => safeUrl(link.url))
          .map((link) =>
            el('li', {}, el('a', { class: 'icon-link', href: safeUrl(link.url), 'aria-label': link.label, title: link.label, ...externalProps(link.url) }, icon(link.icon))),
          ),
      )
    : null;

  const photo = profile.photo && hasValue(profile.photo.src)
    ? el('div', { class: 'hero__media' }, el('div', { class: 'portrait' }, el('img', {
        src: safeUrl(profile.photo.src),
        alt: profile.photo.alt || profile.name,
        width: profile.photo.width || 640,
        height: profile.photo.height || 640,
        fetchpriority: 'high',
        decoding: 'async',
      })))
    : null;

  root.replaceChildren(
    el('div', { class: 'container hero__inner' }, [
      el('div', { class: 'hero__content' }, [eyebrow, title, tagline, meta, actions, social]),
      photo,
    ]),
  );
}
