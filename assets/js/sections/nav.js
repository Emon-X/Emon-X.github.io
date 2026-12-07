/**
 * sections/nav.js — sticky navbar with a mobile hamburger menu.
 */
import { el, qs, qsa } from '../utils.js';

const DESKTOP_QUERY = '(min-width: 64em)';

/**
 * @param {Object} profile   data/profile.json
 * @param {Array}  sections  rendered sections: [{ id, navLabel }]
 */
export function renderNav(profile, sections) {
  const header = qs('#site-header');
  const brand = qs('[data-slot="brand"]', header);
  const menu = qs('#nav-menu', header);
  const toggle = qs('.nav__toggle', header);

  // Brand
  const initial = (profile.shortName || profile.name || '?').trim().charAt(0).toUpperCase();
  brand.replaceChildren(
    el('span', { class: 'brand__mark', 'aria-hidden': 'true', text: initial }),
    el('span', {}, [profile.shortName || profile.name, el('span', { class: 'brand__dot', 'aria-hidden': 'true', text: '.' })]),
  );
  brand.setAttribute('aria-label', `${profile.name}, back to top`);

  // Links
  menu.replaceChildren(
    ...sections.map((section) =>
      el('li', {}, el('a', { class: 'nav__link', href: `#${section.id}`, text: section.navLabel })),
    ),
  );

  if (sections.length === 0) {
    toggle.hidden = true;
    return;
  }

  setupToggle(header, menu, toggle);
  setupScrollState(header);
  setupActiveLink(menu, sections);
}

function setupToggle(header, menu, toggle) {
  const desktop = window.matchMedia(DESKTOP_QUERY);

  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menu.classList.toggle('is-open', open);
    document.body.classList.toggle('is-locked', open);
    // Hide the closed mobile menu from keyboard and screen readers.
    if (desktop.matches) menu.removeAttribute('inert');
    else menu.toggleAttribute('inert', !open);
  };

  setOpen(false);

  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    setOpen(open);
    if (open) qs('a', menu)?.focus();
  });

  menu.addEventListener('click', (event) => {
    if (event.target.closest('a') && !desktop.matches) setOpen(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      toggle.focus();
    }
  });

  document.addEventListener('click', (event) => {
    if (toggle.getAttribute('aria-expanded') === 'true' && !header.contains(event.target)) setOpen(false);
  });

  desktop.addEventListener('change', () => setOpen(false));
}

function setupScrollState(header) {
  const update = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
  update();
  window.addEventListener('scroll', update, { passive: true });
}

/** Highlight the nav link for the section currently in view. */
function setupActiveLink(menu, sections) {
  if (!('IntersectionObserver' in window)) return;
  const links = new Map(qsa('.nav__link', menu).map((a) => [a.getAttribute('href').slice(1), a]));

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        links.forEach((link) => link.removeAttribute('aria-current'));
        links.get(entry.target.id)?.setAttribute('aria-current', 'true');
      }
    },
    { rootMargin: '-45% 0px -50% 0px' },
  );

  sections.forEach(({ id }) => {
    const target = document.getElementById(id);
    if (target) observer.observe(target);
  });
}
