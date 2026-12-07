/**
 * main.js — entry point. Loads the JSON data, renders each section in order,
 * builds the navbar from the sections that have content, and renders the footer.
 */
import { fetchJSON, el, qs, twoTone } from './utils.js';
import { applyTheme } from './theme.js';
import { renderNav } from './sections/nav.js';
import { renderHero } from './sections/hero.js';
import { renderAbout } from './sections/about.js';
import { renderSkills } from './sections/skills.js';
import { renderCP } from './sections/cp.js';
import { renderExperience } from './sections/experience.js';
import { renderProjects } from './projects.js';
import { renderEducation } from './sections/education.js';
import { renderContact } from './sections/contact.js';
import { renderFooter } from './sections/footer.js';

document.documentElement.classList.add('js');

const DATA_FILES = {
  config: 'data/config.json',
  profile: 'data/profile.json',
  skills: 'data/skills.json',
  cp: 'data/cp.json',
  experience: 'data/experience.json',
  education: 'data/education.json',
  projects: 'data/projects.json',
};

/**
 * Section renderers. Each receives (container, data) and returns true when it
 * rendered content, or false to omit the section (and its nav link).
 */
const RENDERERS = {
  about: renderAbout,
  skills: renderSkills,
  cp: renderCP,
  experience: renderExperience,
  projects: renderProjects,
  education: renderEducation,
  contact: renderContact,
};

async function loadData() {
  const entries = await Promise.all(
    Object.entries(DATA_FILES).map(async ([key, path]) => {
      try {
        return [key, await fetchJSON(path)];
      } catch (error) {
        console.error(error);
        return [key, null];
      }
    }),
  );
  return Object.fromEntries(entries);
}

function renderSections(main, data) {
  const rendered = [];
  const sections = (data.config?.sections || []).filter((s) => s.enabled !== false);

  sections.forEach((section) => {
    const renderer = RENDERERS[section.id];
    if (!renderer) return;

    const head = el(
      'header',
      { class: 'section-head' },
      twoTone(section.heading, 'h2', { class: 'section-title', id: `${section.id}-title` }),
    );
    const body = el('div', { class: 'section-body' });

    const ok = renderer(body, data);
    if (ok === false) return;

    const altClass = rendered.length % 2 === 0 ? ' section--alt' : '';
    const node = el(
      'section',
      {
        id: section.id,
        class: `section${altClass}`,
        'aria-labelledby': `${section.id}-title`,
      },
      el('div', { class: 'container reveal' }, [head, body]),
    );

    main.append(node);
    rendered.push(section);
  });

  return rendered;
}

function setupReveal() {
  const targets = document.querySelectorAll('.reveal');
  if (
    !('IntersectionObserver' in window) ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    targets.forEach((t) => t.classList.add('is-visible'));
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      }
    },
    { rootMargin: '0px 0px -10% 0px', threshold: 0.05 },
  );
  targets.forEach((t) => observer.observe(t));
}

function showFatalError(main) {
  main.replaceChildren(
    el(
      'div',
      { class: 'container section' },
      el('p', { class: 'notice notice--error', role: 'alert' }, [
        'The site content could not be loaded. If you opened this file directly from disk, serve the folder over HTTP instead (see DOCS.md). ',
        el('a', { href: 'assets/cv/Emon_resume.pdf', text: 'Download the CV' }),
        '.',
      ]),
    ),
  );
}

async function init() {
  const main = qs('#main');
  const hero = qs('#top');
  const footer = qs('#site-footer');
  const data = await loadData();

  if (!data.profile || !data.config) {
    showFatalError(main);
    return;
  }

  applyTheme(data.config.theme);

  const hasProjects = Array.isArray(data.projects?.items) && data.projects.items.length > 0;
  renderHero(hero, data.profile, { hasProjects });

  const rendered = renderSections(main, data);
  renderNav(data.profile, rendered);
  renderFooter(footer, data.profile);
  setupReveal();
}

await init();
