/**
 * projects.js — sorts, filters, and renders showcase project cards, empty states,
 * and the native <dialog> detail modal. Also exports buildProjectCard for reuse
 * in the /admin live preview.
 */
import { el, hasValue, safeUrl, externalProps } from './utils.js';
import { icon } from './icons.js';
import { renderMarkdown } from './markdown.js';
import { buildCategoryList, createFilterBar } from './filters.js';

/** Sort projects by ascending display order, then featured status, then date descending. */
export function sortProjects(items) {
  return [...items].sort((a, b) => {
    const orderA = Number.isFinite(Number(a.order)) ? Number(a.order) : 9999;
    const orderB = Number.isFinite(Number(b.order)) ? Number(b.order) : 9999;
    if (orderA !== orderB) return orderA - orderB;
    if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
    return String(b.date || '').localeCompare(String(a.date || ''));
  });
}

/**
 * Render the Projects section into `container`.
 * Always returns true so the Projects section displays an explicit empty state
 * when no projects exist yet (per PORTFOLIO_SPEC.md section 3).
 */
export function renderProjects(container, { projects }) {
  const rawItems = Array.isArray(projects?.items) ? projects.items.filter((p) => hasValue(p.title)) : [];
  const items = sortProjects(rawItems);

  if (!items.length) {
    container.replaceChildren(
      el('p', { class: 'notice', text: 'No projects have been published yet. Check back soon.' }),
    );
    return true;
  }

  const dialog = ensureProjectDialog();
  const grid = el('div', { class: 'projects-grid', 'aria-live': 'polite' });

  const renderList = (selectedCategory) => {
    const filtered =
      selectedCategory === 'all'
        ? items
        : items.filter((item) => (item.category || '').trim() === selectedCategory);

    if (!filtered.length) {
      grid.replaceChildren(
        el('p', { class: 'notice', text: 'No projects match the selected category.' }),
      );
      return;
    }

    grid.replaceChildren(
      ...filtered.map((project) =>
        buildProjectCard(project, {
          onOpenDetails: () => openProjectDialog(dialog, project),
        }),
      ),
    );
  };

  const categories = buildCategoryList(items);
  const filterBar = categories.length > 2 ? createFilterBar(categories, renderList) : createFilterBarIfMultiple(categories, renderList);

  renderList('all');
  container.replaceChildren(...[filterBar, grid].filter(Boolean));
  return true;
}

function createFilterBarIfMultiple(categories, renderList) {
  // Show filter chips whenever there is at least 1 real category alongside "All"
  return categories.length >= 2 ? createFilterBar(categories, renderList) : null;
}

/**
 * Build a single project card DOM element.
 * @param {Object} project
 * @param {Object} [options]  { onOpenDetails?: Function, preview?: boolean }
 */
export function buildProjectCard(project, { onOpenDetails = null, preview = false } = {}) {
  const images = Array.isArray(project.images) ? project.images.filter(hasValue) : [];
  const primaryImage = images[0] ? safeUrl(images[0]) : null;
  const tech = Array.isArray(project.tech) ? project.tech.filter(hasValue) : [];

  const mediaContent = primaryImage
    ? el('img', {
        src: primaryImage,
        alt: hasValue(project.imageAlt) ? project.imageAlt : `Screenshot of ${project.title}`,
        width: 800,
        height: 450,
        loading: preview ? 'eager' : 'lazy',
        decoding: 'async',
      })
    : el('div', { class: 'project-card__placeholder', 'aria-hidden': 'true' }, [
        icon('terminal'),
        el('span', {
          class: 'project-card__placeholder-label',
          text: tech.slice(0, 3).join(' · ') || project.category || 'Source Project',
        }),
      ]);

  const badges = [];
  if (project.featured) {
    badges.push(el('span', { class: 'badge badge--accent', text: 'Featured' }));
  }
  if (images.length > 1) {
    badges.push(el('span', { class: 'badge', text: `${images.length} screenshots` }));
  }

  const liveHref = safeUrl(project.liveUrl);
  const githubHref = safeUrl(project.githubUrl);
  const hasDetails = hasValue(project.longDescription) || images.length > 1;

  const links = [
    liveHref
      ? el(
          'a',
          {
            class: 'text-link text-link--accent',
            href: liveHref,
            'aria-label': `Live demo of ${project.title}`,
            ...externalProps(liveHref),
          },
          ['Live Demo', icon('external')],
        )
      : null,
    githubHref
      ? el(
          'a',
          {
            class: 'text-link',
            href: githubHref,
            'aria-label': `Source code for ${project.title} on GitHub`,
            ...externalProps(githubHref),
          },
          [icon('github'), 'Source'],
        )
      : null,
  ].filter(Boolean);

  const detailsBtn =
    hasDetails && typeof onOpenDetails === 'function'
      ? el(
          'button',
          {
            type: 'button',
            class: 'text-link text-link--accent',
            'aria-label': `Read details about ${project.title}`,
            onClick: onOpenDetails,
          },
          ['Details', icon('arrowRight')],
        )
      : null;

  return el('article', { class: 'card card--lift project-card' }, [
    el('div', { class: 'project-card__media' }, [
      mediaContent,
      badges.length ? el('div', { class: 'project-card__badges' }, badges) : null,
    ]),
    el('div', { class: 'project-card__body' }, [
      hasValue(project.category) || hasValue(project.date)
        ? el('div', { class: 'project-card__meta' }, [
            hasValue(project.category)
              ? el('span', { class: 'project-card__category', text: project.category })
              : el('span'),
            hasValue(project.date) ? el('time', { datetime: project.date, text: formatDate(project.date) }) : null,
          ])
        : null,
      el('h3', { class: 'project-card__title', text: project.title }),
      hasValue(project.shortDescription)
        ? el('p', { class: 'project-card__desc', text: project.shortDescription })
        : null,
      tech.length
        ? el(
            'ul',
            { class: 'tag-list', role: 'list', 'aria-label': 'Technologies' },
            tech.map((t) => el('li', { class: 'tag', text: t })),
          )
        : null,
      links.length || detailsBtn
        ? el('div', { class: 'project-card__footer' }, [
            el('div', { class: 'project-card__links' }, links),
            detailsBtn,
          ])
        : null,
    ]),
  ]);
}

function formatDate(raw) {
  const str = String(raw).trim();
  const match = str.match(/^(\d{4})-(\d{2})/);
  if (!match) return str;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  if (Number.isNaN(date.getTime())) return str;
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function ensureProjectDialog() {
  let dialog = document.getElementById('project-dialog');
  if (dialog) return dialog;

  dialog = el('dialog', {
    id: 'project-dialog',
    class: 'project-dialog',
    closedby: 'any',
    'aria-labelledby': 'project-dialog-title',
  });

  // Fallback light-dismiss for browsers without native dialog[closedby="any"] support
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (event) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = e.target === dialog && isOutside(e);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && e.target === dialog && isOutside(e)) dialog.close();
      pressedOutside = false;
    });
  }

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
  });

  document.body.append(dialog);
  return dialog;
}

function openProjectDialog(dialog, project) {
  const images = (project.images || []).map(safeUrl).filter(Boolean);
  const tech = (project.tech || []).filter(hasValue);
  const liveHref = safeUrl(project.liveUrl);
  const githubHref = safeUrl(project.githubUrl);

  let galleryNode = null;
  if (images.length) {
    const mainImg = el('img', {
      src: images[0],
      alt: hasValue(project.imageAlt) ? project.imageAlt : `${project.title} screenshot 1`,
      decoding: 'async',
    });

    let thumbsNode = null;
    if (images.length > 1) {
      const thumbButtons = images.map((src, idx) =>
        el(
          'button',
          {
            type: 'button',
            class: 'dialog-gallery__thumb',
            'aria-pressed': String(idx === 0),
            'aria-label': `Show screenshot ${idx + 1} of ${images.length}`,
            onClick: () => {
              mainImg.src = src;
              mainImg.alt = `${project.title} screenshot ${idx + 1}`;
              thumbButtons.forEach((b, j) => b.setAttribute('aria-pressed', String(j === idx)));
            },
          },
          el('img', { src, alt: '', loading: 'lazy', decoding: 'async' }),
        ),
      );
      thumbsNode = el('div', { class: 'dialog-gallery__thumbs' }, thumbButtons);
    }

    galleryNode = el('div', { class: 'dialog-gallery' }, [
      el('div', { class: 'dialog-gallery__stage' }, mainImg),
      thumbsNode,
    ]);
  }

  const descriptionText = hasValue(project.longDescription)
    ? project.longDescription
    : project.shortDescription || '';

  const linksRow =
    liveHref || githubHref
      ? el('div', { class: 'hero__actions', style: 'margin-top: 0;' }, [
          liveHref
            ? el('a', { class: 'btn btn--primary', href: liveHref, ...externalProps(liveHref) }, [
                'Open Live Demo',
                icon('external'),
              ])
            : null,
          githubHref
            ? el('a', { class: 'btn btn--outline', href: githubHref, ...externalProps(githubHref) }, [
                icon('github'),
                'View Repository',
              ])
            : null,
        ])
      : null;

  dialog.replaceChildren(
    el('header', { class: 'project-dialog__header' }, [
      el('div', {}, [
        el('h2', { id: 'project-dialog-title', class: 'project-dialog__title', text: project.title }),
        hasValue(project.category)
          ? el('p', { class: 'project-dialog__sub', text: project.category })
          : null,
      ]),
      el(
        'form',
        { method: 'dialog' },
        el(
          'button',
          {
            type: 'submit',
            class: 'project-dialog__close',
            value: 'close',
            autofocus: true,
            'aria-label': 'Close project details',
          },
          icon('close'),
        ),
      ),
    ]),
    el('div', { class: 'project-dialog__content' }, [
      galleryNode,
      el('div', { class: 'markdown-body' }, renderMarkdown(descriptionText)),
      tech.length
        ? el(
            'ul',
            { class: 'tag-list', role: 'list', 'aria-label': 'Technologies used' },
            tech.map((t) => el('li', { class: 'tag', text: t })),
          )
        : null,
      linksRow,
    ]),
  );

  dialog.showModal();
}
