/**
 * admin/editors/projects.js — Showcase Projects manager for data/projects.json.
 * Provides accessible drag-and-drop + keyboard reordering, add/edit/delete CRUD,
 * client-side WebP/JPEG image compression, real-time card + Markdown preview,
 * and atomic GitHub REST API commits with SHA tracking.
 */
import { el, hasValue, safeUrl } from '../../assets/js/utils.js';
import { icon } from '../../assets/js/icons.js';
import { buildProjectCard, sortProjects } from '../../assets/js/projects.js';
import { renderMarkdown } from '../../assets/js/markdown.js';
import { compressImage, slugifyFilename } from '../image.js';

const PROJECTS_PATH = 'data/projects.json';
const SHORT_DESC_MAX = 220;
const DEFAULT_CATEGORIES = [
  'Desktop Application',
  'Console Application',
  'Web Application',
];
const READ_ONLY_ERROR =
  'Read-only preview mode: sign in with a GitHub Personal Access Token to upload images and commit changes.';

const HTTP_URL_RE = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Build a decorative 6-dot grip SVG without using innerHTML. */
function buildGripSvg() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');

  const coords = [
    [9, 6],
    [15, 6],
    [9, 12],
    [15, 12],
    [9, 18],
    [15, 18],
  ];
  for (const [cx, cy] of coords) {
    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', String(cx));
    circle.setAttribute('cy', String(cy));
    circle.setAttribute('r', '1.5');
    circle.setAttribute('fill', 'currentColor');
    circle.setAttribute('stroke', 'none');
    svg.append(circle);
  }
  return svg;
}

/**
 * Prefix repository-relative asset paths with "../" for /admin/ preview only.
 * Stored paths in data/projects.json always remain clean ("assets/projects/...").
 */
function toAdminPreviewSrc(src) {
  if (!hasValue(src)) return '';
  const trimmed = String(src).trim();
  if (
    !trimmed.startsWith('data:') &&
    !trimmed.startsWith('blob:') &&
    !trimmed.startsWith('http') &&
    !trimmed.startsWith('../') &&
    !trimmed.startsWith('/')
  ) {
    return `../${trimmed.replace(/^\.\//, '')}`;
  }
  return trimmed;
}

/** Generate a clean slug from a project title using slugifyFilename safely. */
function slugFromTitle(title) {
  // Append a dummy extension so periods inside titles (e.g. "Semester 2.1") are not truncated
  const candidate = slugifyFilename(`${String(title || '').trim()}.tmp`);
  return candidate && candidate !== 'image' ? candidate : 'project';
}

/** Generate a unique project id that does not collide with existing items. */
function uniqueProjectId(title, existingItems) {
  const base = slugFromTitle(title);
  const used = new Set(existingItems.map((item) => item.id).filter(Boolean));
  if (!used.has(base)) return base;
  let suffix = 2;
  while (used.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

/** Format byte size in KB with one decimal place when under 100 KB. */
function formatKilobytes(bytes) {
  const kb = Math.max(0.1, Number(bytes || 0) / 1024);
  return kb >= 100 ? `${Math.round(kb)} KB` : `${kb.toFixed(1)} KB`;
}

/** Extract string SHA from saveJson result (handles string or { sha, commitUrl }). */
function extractSha(result, fallbackSha) {
  if (typeof result === 'string' && result.trim()) return result.trim();
  if (result && typeof result === 'object' && typeof result.sha === 'string' && result.sha.trim()) {
    return result.sha.trim();
  }
  return fallbackSha;
}

/** Extract optional commitUrl if saveJson returns an object containing one. */
function extractCommitUrl(result) {
  if (result && typeof result === 'object' && typeof result.commitUrl === 'string') {
    return result.commitUrl;
  }
  return undefined;
}

/** Build a labeled form field matching components.css + admin.css conventions. */
function buildField({ id, label, required = false, hintId = null, hintNode = null, hintText = null, control, errorId = null, errorText = null }) {
  const resolvedHint =
    hintNode ||
    (hintText ? el('span', { id: hintId || `${id}-hint`, class: 'field__hint', text: hintText }) : null);

  const resolvedError = errorText
    ? el('div', { id: errorId || `${id}-error`, class: 'field__error' }, [
        icon('alert'),
        el('span', { text: errorText }),
      ])
    : null;

  return el('div', { class: 'field' }, [
    el('label', { class: 'field__label', for: id }, [
      label,
      required ? el('span', { class: 'field__req', 'aria-hidden': 'true', text: '*' }) : null,
    ]),
    resolvedHint,
    control,
    resolvedError,
  ]);
}

/** Sync an error element ID into or out of a control's aria-describedby list. */
function syncDescribedByError(control, showError) {
  const errorId = control.dataset?.error;
  if (!errorId) return;
  const tokens = (control.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((token) => token && token !== errorId);
  if (showError) tokens.push(errorId);
  if (tokens.length) control.setAttribute('aria-describedby', tokens.join(' '));
  else control.removeAttribute('aria-describedby');
}

/** Ensure a single reusable native <dialog> confirmation modal exists in document.body. */
function ensureDeleteDialog() {
  let dialog = document.getElementById('admin-project-delete-dialog');
  if (dialog) return dialog;

  dialog = el('dialog', {
    id: 'admin-project-delete-dialog',
    class: 'project-dialog',
    closedby: 'any',
    'aria-labelledby': 'admin-project-delete-title',
    'aria-describedby': 'admin-project-delete-desc',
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
    dialog.addEventListener('pointerdown', (event) => {
      pressedOutside = event.target === dialog && isOutside(event);
    });
    dialog.addEventListener('pointerup', (event) => {
      if (pressedOutside && event.target === dialog && isOutside(event)) {
        dialog.close('cancel');
      }
      pressedOutside = false;
    });
  }

  document.body.append(dialog);
  return dialog;
}

/**
 * Mount the Showcase Projects editor into `container`.
 * @param {HTMLElement} container
 * @param {Object} ctx
 */
export async function mountProjectsEditor(container, ctx) {
  container.replaceChildren(
    el('div', { class: 'admin-card' }, [
      el('p', { class: 'field__hint', text: 'Loading showcase projects from data/projects.json...' }),
    ]),
  );

  let currentSha = null;
  let items = [];

  try {
    const loaded = await ctx.loadJson(PROJECTS_PATH);
    currentSha = loaded?.sha || null;
    const rawItems = Array.isArray(loaded?.data?.items) ? loaded.data.items : [];
    items = sortProjects(rawItems).map((item, idx) => ({
      id: item.id || slugFromTitle(item.title || `project-${idx + 1}`),
      title: String(item.title || '').trim(),
      shortDescription: String(item.shortDescription || '').trim(),
      longDescription: String(item.longDescription || ''),
      tech: Array.isArray(item.tech) ? item.tech.map((t) => String(t || '').trim()).filter(Boolean) : [],
      category: String(item.category || '').trim(),
      liveUrl: hasValue(item.liveUrl) ? String(item.liveUrl).trim() : null,
      githubUrl: hasValue(item.githubUrl) ? String(item.githubUrl).trim() : null,
      featured: Boolean(item.featured),
      order: idx + 1,
      date: hasValue(item.date) ? String(item.date).trim() : null,
      images: Array.isArray(item.images) ? item.images.map((src) => String(src || '').trim()).filter(Boolean) : [],
      imageAlt: String(item.imageAlt || '').trim(),
    }));
  } catch (err) {
    const message = err?.message || 'Could not load data/projects.json.';
    ctx.notify('error', message);
    container.replaceChildren(
      el('div', { class: 'admin-card' }, [
        el('div', { class: 'admin-card__head' }, [
          el('h2', { class: 'admin-card__title', text: 'Showcase Projects' }),
        ]),
        el('p', { class: 'notice notice--error', text: message }),
        el(
          'div',
          { class: 'admin-toolbar' },
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--outline btn--sm',
              onClick: () => mountProjectsEditor(container, ctx),
            },
            'Retry',
          ),
        ),
      ]),
    );
    return;
  }

  // ---- Mutable Editor State ----
  let editingId = null; // null = creating a new project; string = editing existing project id
  let orderDirty = false;
  let isBusy = false;
  let isCompressing = false;
  let currentTags = [];
  /**
   * Each entry in formImages is either:
   * - { kind: 'existing', path: 'assets/projects/...' }
   * - { kind: 'staged', ext, base64, dataUrl, width, height, format, sizeKB, name }
   */
  let formImages = [];

  // Polite live region for reorder announcements, tag changes, and validation feedback
  const liveAnnouncer = el('div', {
    class: 'visually-hidden',
    'aria-live': 'polite',
    'aria-atomic': 'true',
  });
  let announceTimer = null;
  function announce(message) {
    clearTimeout(announceTimer);
    liveAnnouncer.textContent = '';
    announceTimer = setTimeout(() => {
      liveAnnouncer.textContent = message;
    }, 60);
  }

  const deleteDialog = ensureDeleteDialog();

  // =========================================================================
  // 1. Project List & Reordering Section
  // =========================================================================
  const listTitleEl = el('h2', { class: 'admin-card__title', text: 'Showcase Projects' });

  const saveOrderBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--primary btn--sm',
      disabled: true,
      onClick: handleSaveOrder,
    },
    'Save Display Order',
  );

  const newProjectTopBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm',
      onClick: () => {
        resetFormToNew();
        titleInput.focus();
      },
    },
    'Add New Project',
  );

  const listBodyWrap = el('div');

  const redeployNote = el('p', {
    class: 'field__hint',
    text: ctx.readOnly
      ? 'Preview mode is active. You can test reordering, form validation, image compression, and the live preview; sign in with a Personal Access Token to commit changes to GitHub.'
      : 'Drag rows by the grip handle or use Move Up and Move Down to reorder. Committed updates appear on the live GitHub Pages site after redeployment (typically 1 to 2 minutes).',
  });

  const listCard = el('section', { class: 'admin-card', 'aria-labelledby': 'projects-list-heading' }, [
    el('div', { class: 'admin-card__head' }, [
      listTitleEl,
      el('div', { class: 'admin-toolbar' }, [saveOrderBtn, newProjectTopBtn]),
    ]),
    redeployNote,
    listBodyWrap,
    liveAnnouncer,
  ]);
  listTitleEl.id = 'projects-list-heading';

  /** Update interactive button disabled states whenever busy/orderDirty changes. */
  function syncBusyControls() {
    const locked = isBusy || isCompressing;
    saveOrderBtn.disabled = !orderDirty || locked;
    saveOrderBtn.textContent = isBusy && orderDirty ? 'Saving Order...' : 'Save Display Order';
    newProjectTopBtn.disabled = locked;
    saveProjectBtn.disabled = locked;
    resetFormBtn.disabled = locked;
    if (cancelEditBtn) cancelEditBtn.disabled = locked;
    fileInput.disabled = locked;

    for (const btn of listBodyWrap.querySelectorAll('button')) {
      if (locked) {
        btn.disabled = true;
      }
    }
    if (!locked) {
      updateRowMetaAndBoundaries();
    }
  }

  /** Refresh row numbering (#1..#N), active highlight, and Move Up/Down boundary states in place. */
  function updateRowMetaAndBoundaries() {
    listTitleEl.textContent = `Showcase Projects (${items.length})`;
    const rows = [...listBodyWrap.querySelectorAll('.item-row')];
    rows.forEach((row, idx) => {
      const item = items[idx];
      if (!item) return;
      const numSpan = row.querySelector('[data-role="order-badge"]');
      if (numSpan) numSpan.textContent = `#${idx + 1}`;

      const editingBadge = row.querySelector('[data-role="editing-badge"]');
      if (editingBadge) {
        editingBadge.hidden = item.id !== editingId;
      }

      const upBtn = row.querySelector('[data-action="move-up"]');
      const downBtn = row.querySelector('[data-action="move-down"]');
      const editBtn = row.querySelector('[data-action="edit"]');
      const deleteBtn = row.querySelector('[data-action="delete"]');

      if (upBtn) {
        upBtn.disabled = isBusy || idx === 0;
        upBtn.setAttribute('aria-label', `Move ${item.title} up (currently position ${idx + 1} of ${items.length})`);
      }
      if (downBtn) {
        downBtn.disabled = isBusy || idx === items.length - 1;
        downBtn.setAttribute('aria-label', `Move ${item.title} down (currently position ${idx + 1} of ${items.length})`);
      }
      if (editBtn) editBtn.disabled = isBusy;
      if (deleteBtn) deleteBtn.disabled = isBusy;
    });
  }

  /** Renumber items 1..N in memory and sync orderInput if editing a listed project. */
  function renumberItemsInMemory() {
    items.forEach((item, index) => {
      item.order = index + 1;
    });
    if (editingId) {
      const active = items.find((item) => item.id === editingId);
      if (active) {
        orderInput.value = String(active.order);
      }
    } else {
      orderInput.value = String(items.length + 1);
    }
  }

  /** Move item from `fromIdx` to `toIdx` via keyboard/click Move Up or Move Down. */
  function moveItemByButton(fromIdx, toIdx, direction) {
    if (isBusy || toIdx < 0 || toIdx >= items.length || fromIdx === toIdx) return;

    const listEl = listBodyWrap.querySelector('.item-list');
    const rows = listEl ? [...listEl.querySelectorAll('.item-row')] : [];
    const movingRow = rows[fromIdx];
    const [movedItem] = items.splice(fromIdx, 1);
    items.splice(toIdx, 0, movedItem);
    renumberItemsInMemory();
    orderDirty = true;

    if (listEl && movingRow) {
      const referenceRow = direction < 0 ? rows[toIdx] : rows[toIdx]?.nextElementSibling || null;
      listEl.insertBefore(movingRow, referenceRow);
    } else {
      renderProjectList();
    }

    syncBusyControls();

    // Keep focus on a valid non-disabled control after moving
    const activeRow = listBodyWrap.querySelector(`.item-row[data-id="${CSS.escape(movedItem.id)}"]`);
    if (activeRow) {
      const preferredSelector = direction < 0 ? '[data-action="move-up"]' : '[data-action="move-down"]';
      const fallbackSelector = direction < 0 ? '[data-action="move-down"]' : '[data-action="move-up"]';
      const preferredBtn = activeRow.querySelector(preferredSelector);
      const fallbackBtn = activeRow.querySelector(fallbackSelector);
      const editBtn = activeRow.querySelector('[data-action="edit"]');
      const focusTarget =
        (preferredBtn && !preferredBtn.disabled && preferredBtn) ||
        (fallbackBtn && !fallbackBtn.disabled && fallbackBtn) ||
        editBtn;
      focusTarget?.focus();
    }

    announce(
      `Moved ${movedItem.title} to position ${toIdx + 1} of ${items.length}. Activate Save Display Order to commit.`,
    );
  }

  /** Attach pointer-based drag-and-drop reordering on a row's .drag-handle. */
  function wirePointerDrag(handle, row, listEl) {
    handle.addEventListener('pointerdown', (downEvent) => {
      if (downEvent.button !== 0 || isBusy || isCompressing || items.length < 2) return;
      downEvent.preventDefault();

      const rows = [...listEl.querySelectorAll('.item-row')];
      const startIndex = rows.indexOf(row);
      if (startIndex === -1) return;

      const pointerId = downEvent.pointerId;
      const startY = downEvent.clientY;
      let targetIndex = startIndex;
      let settled = false;

      // Snapshot layout metrics before transforms are applied (offsetTop ignores CSS transform)
      const metrics = rows.map((r) => ({
        node: r,
        top: r.offsetTop,
        height: r.offsetHeight,
        midpoint: r.offsetTop + r.offsetHeight / 2,
      }));
      const draggedMetric = metrics[startIndex];
      const pitch =
        rows.length > 1
          ? Math.abs(metrics[1].top - metrics[0].top) || draggedMetric.height + 8
          : draggedMetric.height;

      row.classList.add('is-dragging');
      row.style.position = 'relative';
      row.style.zIndex = '5';
      handle.setPointerCapture(pointerId);

      const cleanupStyles = () => {
        for (const m of metrics) {
          m.node.classList.remove('is-dragging');
          m.node.style.transform = '';
          m.node.style.transition = '';
          m.node.style.position = '';
          m.node.style.zIndex = '';
        }
        if (handle.hasPointerCapture(pointerId)) {
          try {
            handle.releasePointerCapture(pointerId);
          } catch {
            // Ignore if already released
          }
        }
        handle.removeEventListener('pointermove', onPointerMove);
        handle.removeEventListener('pointerup', onPointerUp);
        handle.removeEventListener('pointercancel', onPointerCancel);
        window.removeEventListener('keydown', onKeyDown, true);
      };

      const onPointerMove = (moveEvent) => {
        if (moveEvent.pointerId !== pointerId || settled) return;
        const dy = moveEvent.clientY - startY;
        row.style.transform = `translateY(${dy}px)`;

        const draggedCenter = draggedMetric.midpoint + dy;
        let nextTarget = startIndex;

        if (dy > 0) {
          for (let i = startIndex + 1; i < metrics.length; i += 1) {
            if (draggedCenter > metrics[i].midpoint) nextTarget = i;
          }
        } else if (dy < 0) {
          for (let i = startIndex - 1; i >= 0; i -= 1) {
            if (draggedCenter < metrics[i].midpoint) nextTarget = i;
          }
        }

        targetIndex = nextTarget;

        for (let i = 0; i < metrics.length; i += 1) {
          if (i === startIndex) continue;
          const sibling = metrics[i].node;
          sibling.style.transition = 'transform 150ms ease';
          if (startIndex < targetIndex && i > startIndex && i <= targetIndex) {
            sibling.style.transform = `translateY(${-pitch}px)`;
          } else if (startIndex > targetIndex && i >= targetIndex && i < startIndex) {
            sibling.style.transform = `translateY(${pitch}px)`;
          } else {
            sibling.style.transform = '';
          }
        }
      };

      const cancelDrag = (announceCancel = false) => {
        if (settled) return;
        settled = true;
        cleanupStyles();
        if (announceCancel) {
          announce('Reorder cancelled.');
        }
      };

      const onPointerCancel = (cancelEvent) => {
        if (cancelEvent.pointerId !== pointerId) return;
        cancelDrag(false);
      };

      const onKeyDown = (keyEvent) => {
        if (keyEvent.key === 'Escape') {
          keyEvent.preventDefault();
          keyEvent.stopPropagation();
          cancelDrag(true);
        }
      };

      const onPointerUp = (upEvent) => {
        if (upEvent.pointerId !== pointerId || settled) return;
        settled = true;
        cleanupStyles();

        if (targetIndex === startIndex) return;

        // Move the real DOM row into its new slot and renumber order = 1..N
        const remainingRows = rows.filter((_, i) => i !== startIndex);
        const refNode = remainingRows[targetIndex] || null;
        listEl.insertBefore(row, refNode);

        const [movedItem] = items.splice(startIndex, 1);
        items.splice(targetIndex, 0, movedItem);
        renumberItemsInMemory();
        orderDirty = true;
        syncBusyControls();

        announce(
          `Moved ${movedItem.title} to position ${targetIndex + 1} of ${items.length}. Activate Save Display Order to commit.`,
        );
      };

      handle.addEventListener('pointermove', onPointerMove);
      handle.addEventListener('pointerup', onPointerUp);
      handle.addEventListener('pointercancel', onPointerCancel);
      window.addEventListener('keydown', onKeyDown, true);
    });
  }

  /** Render the project rows or the empty state into listBodyWrap. */
  function renderProjectList() {
    listTitleEl.textContent = `Showcase Projects (${items.length})`;

    if (items.length === 0) {
      listBodyWrap.replaceChildren(
        el('div', { class: 'notice' }, [
          el('p', {
            text: 'No showcase projects are currently listed in data/projects.json.',
          }),
          el(
            'div',
            { style: 'margin-top: var(--space-4);' },
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--primary btn--sm',
                onClick: () => {
                  resetFormToNew();
                  titleInput.focus();
                },
              },
              'Add First Project',
            ),
          ),
        ]),
      );
      syncBusyControls();
      return;
    }

    const listEl = el('ul', {
      class: 'item-list',
      role: 'list',
      'aria-label': 'Showcase projects in display order',
    });

    items.forEach((item, idx) => {
      const handle = el(
        'span',
        {
          class: 'drag-handle',
          title: 'Drag to reorder',
          'aria-hidden': 'true',
          style: 'touch-action: none; user-select: none;',
        },
        buildGripSvg(),
      );

      const metaParts = [];
      if (hasValue(item.category)) metaParts.push(item.category);
      if (item.tech?.length) metaParts.push(item.tech.slice(0, 4).join(', '));
      metaParts.push(
        item.images?.length
          ? `${item.images.length} ${item.images.length === 1 ? 'image' : 'images'}`
          : 'No image',
      );

      const row = el('li', { class: 'item-row', dataset: { id: item.id } }, [
        handle,
        el('div', { class: 'item-row__main' }, [
          el('div', { class: 'item-row__title' }, [
            el('span', {
              dataset: { role: 'order-badge' },
              style: 'color: var(--color-accent); margin-right: var(--space-2); font-family: var(--font-mono);',
              text: `#${idx + 1}`,
            }),
            el('span', { text: item.title }),
            item.featured
              ? el('span', {
                  class: 'tag',
                  style: 'margin-left: var(--space-2);',
                  text: 'Featured',
                })
              : null,
            el('span', {
              class: 'tag',
              dataset: { role: 'editing-badge' },
              style: 'margin-left: var(--space-2);',
              hidden: item.id !== editingId,
              text: 'Editing',
            }),
          ]),
          el('div', { class: 'item-row__meta', text: metaParts.join(' · ') }),
        ]),
        el('div', { class: 'item-row__actions' }, [
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--sm btn--ghost',
              dataset: { action: 'move-up' },
              disabled: idx === 0,
              'aria-label': `Move ${item.title} up (currently position ${idx + 1} of ${items.length})`,
              onClick: () => {
                const currentIdx = items.findIndex((p) => p.id === item.id);
                moveItemByButton(currentIdx, currentIdx - 1, -1);
              },
            },
            'Move Up',
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--sm btn--ghost',
              dataset: { action: 'move-down' },
              disabled: idx === items.length - 1,
              'aria-label': `Move ${item.title} down (currently position ${idx + 1} of ${items.length})`,
              onClick: () => {
                const currentIdx = items.findIndex((p) => p.id === item.id);
                moveItemByButton(currentIdx, currentIdx + 1, 1);
              },
            },
            'Move Down',
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--sm btn--outline',
              dataset: { action: 'edit' },
              'aria-label': `Edit ${item.title}`,
              onClick: () => loadProjectIntoForm(item.id),
            },
            'Edit',
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--sm btn--danger',
              dataset: { action: 'delete' },
              'aria-label': `Delete ${item.title}`,
              onClick: (event) => openDeleteConfirmation(item, event.currentTarget),
            },
            'Delete',
          ),
        ]),
      ]);

      wirePointerDrag(handle, row, listEl);
      listEl.append(row);
    });

    listBodyWrap.replaceChildren(listEl);
    syncBusyControls();
  }

  /** Commit updated display order (1..N) to data/projects.json. */
  async function handleSaveOrder() {
    if (!orderDirty || isBusy) return;
    if (ctx.readOnly) {
      ctx.notify('error', READ_ONLY_ERROR);
      return;
    }

    isBusy = true;
    syncBusyControls();
    ctx.notify('info', 'Saving display order to data/projects.json...');

    try {
      const normalized = items.map((item, idx) => ({ ...item, order: idx + 1 }));
      const saveResult = await ctx.saveJson(
        PROJECTS_PATH,
        { items: normalized },
        'Reorder showcase projects',
        currentSha,
      );
      currentSha = extractSha(saveResult, currentSha);
      items = normalized;
      orderDirty = false;
      renumberItemsInMemory();
      renderProjectList();
      ctx.notify(
        'success',
        'Display order saved to data/projects.json. GitHub Pages typically updates within 1 to 2 minutes.',
        extractCommitUrl(saveResult),
      );
    } catch (err) {
      ctx.notify('error', err?.message || 'Failed to save display order.');
    } finally {
      isBusy = false;
      syncBusyControls();
    }
  }

  /** Open accessible native <dialog> confirmation before deleting a project. */
  function openDeleteConfirmation(project, triggerBtn) {
    if (isBusy) return;

    const cancelBtn = el(
      'button',
      {
        type: 'button',
        class: 'btn btn--outline btn--sm',
        autofocus: true,
        onClick: () => deleteDialog.close('cancel'),
      },
      'Cancel',
    );

    const confirmDeleteBtn = el(
      'button',
      {
        type: 'button',
        class: 'btn btn--danger btn--sm',
        onClick: async () => {
          deleteDialog.close('confirm');
          await executeDeleteProject(project, triggerBtn);
        },
      },
      'Delete Project',
    );

    deleteDialog.replaceChildren(
      el('header', { class: 'project-dialog__header' }, [
        el('h2', {
          id: 'admin-project-delete-title',
          class: 'project-dialog__title',
          text: 'Delete Project',
        }),
      ]),
      el('div', { class: 'project-dialog__content' }, [
        el('p', {
          id: 'admin-project-delete-desc',
          text: `Are you sure you want to remove "${project.title}" from data/projects.json? This commits the removal directly to your repository.`,
        }),
        el('div', { class: 'admin-toolbar', style: 'justify-content: flex-end;' }, [
          cancelBtn,
          confirmDeleteBtn,
        ]),
      ]),
    );

    deleteDialog.showModal();
  }

  /** Remove project from items, renumber 1..N, and commit data/projects.json. */
  async function executeDeleteProject(project, triggerBtn) {
    if (ctx.readOnly) {
      ctx.notify('error', READ_ONLY_ERROR);
      triggerBtn?.focus();
      return;
    }

    const previousIndex = items.findIndex((p) => p.id === project.id);
    if (previousIndex === -1) return;

    isBusy = true;
    syncBusyControls();
    ctx.notify('info', `Saving data/projects.json to remove "${project.title}"...`);

    try {
      const nextItems = items
        .filter((p) => p.id !== project.id)
        .map((p, idx) => ({ ...p, order: idx + 1 }));

      const saveResult = await ctx.saveJson(
        PROJECTS_PATH,
        { items: nextItems },
        `Delete project: ${project.title}`,
        currentSha,
      );
      currentSha = extractSha(saveResult, currentSha);
      items = nextItems;
      orderDirty = false;

      if (editingId === project.id) {
        resetFormToNew();
      } else {
        renumberItemsInMemory();
      }

      refreshCategoryDatalist();
      renderProjectList();
      ctx.notify(
        'success',
        `Removed "${project.title}". GitHub Pages typically updates within 1 to 2 minutes.`,
        extractCommitUrl(saveResult),
      );

      // Restore focus sensibly after row removal
      const remainingRows = [...listBodyWrap.querySelectorAll('.item-row')];
      if (remainingRows.length > 0) {
        const nextFocusRow = remainingRows[Math.min(previousIndex, remainingRows.length - 1)];
        nextFocusRow?.querySelector('[data-action="edit"]')?.focus();
      } else {
        listBodyWrap.querySelector('button')?.focus();
      }
    } catch (err) {
      ctx.notify('error', err?.message || `Could not delete "${project.title}".`);
      isBusy = false;
      syncBusyControls();
      triggerBtn?.focus();
      return;
    }

    isBusy = false;
    syncBusyControls();
  }

  // =========================================================================
  // 2. Add / Edit Project Form & Live Preview Pane (.admin-split)
  // =========================================================================
  const formHeading = el('h2', {
    id: 'project-editor-form-title',
    class: 'admin-card__title',
    text: 'Add New Project',
  });

  const cancelEditBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--ghost btn--sm',
      hidden: true,
      onClick: () => {
        resetFormToNew();
        titleInput.focus();
      },
    },
    'Cancel Edit',
  );

  // ---- Form Controls ----
  const titleInput = el('input', {
    type: 'text',
    id: 'proj-title',
    name: 'title',
    class: 'field__control',
    required: true,
    maxlength: '140',
    placeholder: 'e.g. Offline Online Judge Simulator',
    'aria-invalid': 'false',
    dataset: { error: 'proj-title-error' },
  });

  const shortCounterNode = el('span', {
    id: 'proj-short-desc-hint',
    class: 'field__hint',
    text: `Concise summary shown on the project card (0 / ${SHORT_DESC_MAX} characters).`,
  });

  const shortDescInput = el('textarea', {
    id: 'proj-short-desc',
    name: 'shortDescription',
    class: 'field__control',
    rows: '3',
    required: true,
    maxlength: String(SHORT_DESC_MAX),
    placeholder: 'One or two factual sentences describing what the project does.',
    'aria-describedby': 'proj-short-desc-hint',
    'aria-invalid': 'false',
    dataset: { error: 'proj-short-desc-error' },
  });

  const longDescInput = el('textarea', {
    id: 'proj-long-desc',
    name: 'longDescription',
    class: 'field__control',
    rows: '7',
    placeholder:
      'Optional detailed write-up.\n\n**Key features**\n\n- Feature one\n- Feature two',
    'aria-describedby': 'proj-long-desc-hint',
    'aria-invalid': 'false',
  });

  // ---- Interactive Tech Stack Tag Input ----
  const tagChipsList = el('div', {
    class: 'tag-editor__list',
    role: 'list',
    'aria-label': 'Selected technologies',
  });

  const tagInput = el('input', {
    type: 'text',
    id: 'proj-tech-input',
    class: 'field__control',
    placeholder: 'Type a technology (e.g. C++, Java Swing) and press Enter',
    'aria-describedby': 'proj-tech-hint',
  });

  function renderTagChips() {
    tagChipsList.replaceChildren(
      ...currentTags.map((tag, idx) =>
        el('span', { class: 'tag-editor__chip', role: 'listitem' }, [
          el('span', { text: tag }),
          el(
            'button',
            {
              type: 'button',
              class: 'tag-editor__remove',
              'aria-label': `Remove ${tag}`,
              onClick: () => {
                const removed = currentTags[idx];
                currentTags.splice(idx, 1);
                renderTagChips();
                updateLivePreview();
                const chipButtons = [...tagChipsList.querySelectorAll('.tag-editor__remove')];
                const nextFocus = chipButtons[Math.min(idx, chipButtons.length - 1)] || tagInput;
                nextFocus.focus();
                announce(`Removed technology ${removed}.`);
              },
            },
            '×',
          ),
        ]),
      ),
    );
  }

  function addTagsFromRawString(raw, refocusInput = false) {
    const candidates = String(raw || '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (!candidates.length) return false;

    let addedAny = false;
    const addedNames = [];
    for (const candidate of candidates) {
      const exists = currentTags.some((existing) => existing.toLowerCase() === candidate.toLowerCase());
      if (!exists) {
        currentTags.push(candidate);
        addedNames.push(candidate);
        addedAny = true;
      }
    }

    tagInput.value = '';
    if (addedAny) {
      renderTagChips();
      updateLivePreview();
      announce(`Added ${addedNames.join(', ')}.`);
    }
    if (refocusInput) {
      tagInput.focus();
    }
    return addedAny;
  }

  tagInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addTagsFromRawString(tagInput.value, true);
    }
  });

  const addTagBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm',
      onClick: () => addTagsFromRawString(tagInput.value, true),
    },
    'Add',
  );

  const techFieldNode = el('div', { class: 'field' }, [
    el('label', { class: 'field__label', for: 'proj-tech-input', text: 'Technology Stack' }),
    el('span', {
      id: 'proj-tech-hint',
      class: 'field__hint',
      text: 'Press Enter, type a comma, or click Add after each technology.',
    }),
    el('div', { class: 'tag-editor' }, [
      tagChipsList,
      el('div', { class: 'tag-editor__input-row' }, [tagInput, addTagBtn]),
    ]),
  ]);

  // ---- Category (<input list="..."> + <datalist>) ----
  const categoryDatalist = el('datalist', { id: 'proj-category-options' });

  function refreshCategoryDatalist() {
    const seen = new Set();
    const categories = [];
    for (const cat of [
      ...items.map((item) => item.category),
      ...DEFAULT_CATEGORIES,
    ]) {
      const trimmed = String(cat || '').trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      categories.push(trimmed);
    }
    categoryDatalist.replaceChildren(
      ...categories.map((cat) => el('option', { value: cat })),
    );
  }

  const categoryInput = el('input', {
    type: 'text',
    id: 'proj-category',
    name: 'category',
    list: 'proj-category-options',
    class: 'field__control',
    maxlength: '80',
    placeholder: 'e.g. Desktop Application',
    'aria-describedby': 'proj-category-hint',
    'aria-invalid': 'false',
  });

  // ---- Order & Date ----
  const orderInput = el('input', {
    type: 'number',
    id: 'proj-order',
    name: 'order',
    class: 'field__control',
    min: '1',
    step: '1',
    required: true,
    value: String(items.length + 1),
    'aria-describedby': 'proj-order-hint',
    'aria-invalid': 'false',
    dataset: { error: 'proj-order-error' },
  });

  const dateInput = el('input', {
    type: 'month',
    id: 'proj-date',
    name: 'date',
    class: 'field__control',
    placeholder: 'YYYY-MM',
    pattern: '^\\d{4}-(0[1-9]|1[0-2])$',
    'aria-describedby': 'proj-date-hint',
    'aria-invalid': 'false',
    dataset: { error: 'proj-date-error' },
  });

  // ---- URLs ----
  const liveUrlInput = el('input', {
    type: 'url',
    id: 'proj-live-url',
    name: 'liveUrl',
    class: 'field__control',
    placeholder: 'https://example.com',
    inputmode: 'url',
    autocapitalize: 'none',
    spellcheck: 'false',
    'aria-describedby': 'proj-live-url-hint',
    'aria-invalid': 'false',
    dataset: { error: 'proj-live-url-error' },
  });

  const githubUrlInput = el('input', {
    type: 'url',
    id: 'proj-github-url',
    name: 'githubUrl',
    class: 'field__control',
    placeholder: 'https://github.com/Emon-X/repository',
    inputmode: 'url',
    autocapitalize: 'none',
    spellcheck: 'false',
    'aria-describedby': 'proj-github-url-hint',
    'aria-invalid': 'false',
    dataset: { error: 'proj-github-url-error' },
  });

  // ---- Featured Checkbox ----
  const featuredInput = el('input', {
    type: 'checkbox',
    id: 'proj-featured',
    name: 'featured',
  });

  const featuredFieldNode = el('label', { class: 'checkbox-field', for: 'proj-featured' }, [
    featuredInput,
    el('span', {
      text: 'Feature this project (adds a Featured badge on the project card)',
    }),
  ]);

  // ---- Image Upload, Compression & Thumbnail Management ----
  const fileInput = el('input', {
    type: 'file',
    id: 'proj-images-input',
    accept: 'image/*',
    multiple: true,
    class: 'field__control',
    'aria-describedby': 'proj-images-hint',
  });

  const compressionStatus = el('p', {
    class: 'field__hint',
    'aria-live': 'polite',
    hidden: true,
  });

  const dropzoneNode = el('div', { class: 'upload-dropzone' }, [
    el('p', {
      id: 'proj-images-hint',
      class: 'field__hint',
      text: 'Choose one or more screenshots (PNG, JPEG, WebP) or drop image files here. Each image is resized up to 1600 px on its longest side and compressed to WebP or JPEG before upload.',
    }),
    fileInput,
    compressionStatus,
  ]);

  const imageThumbsNode = el('div', {
    class: 'image-thumbs',
    role: 'list',
    'aria-label': 'Project images',
  });

  const imageAltInput = el('input', {
    type: 'text',
    id: 'proj-image-alt',
    name: 'imageAlt',
    class: 'field__control',
    maxlength: '200',
    placeholder: 'e.g. Main window of the Offline Online Judge Simulator showing verdict results',
    'aria-describedby': 'proj-image-alt-hint',
    'aria-invalid': 'false',
  });

  function renderImageThumbs() {
    if (!formImages.length) {
      imageThumbsNode.replaceChildren();
      imageThumbsNode.hidden = true;
      return;
    }

    imageThumbsNode.hidden = false;
    imageThumbsNode.replaceChildren(
      ...formImages.map((entry, idx) => {
        const thumbSrc =
          entry.kind === 'staged' ? entry.dataUrl : toAdminPreviewSrc(entry.path);

        const roleLabel = idx === 0 ? 'Primary Cover' : `Screenshot ${idx + 1}`;
        const metaDetail =
          entry.kind === 'staged'
            ? `${entry.width}x${entry.height} · ${entry.format} · ${entry.sizeKB} (staged)`
            : `${entry.path} (saved)`;

        return el('div', { class: 'image-thumb-card', role: 'listitem' }, [
          el('img', {
            src: thumbSrc,
            alt:
              entry.kind === 'staged'
                ? `Staged screenshot ${idx + 1} (${entry.name})`
                : `Saved screenshot ${idx + 1}`,
            width: 320,
            height: 180,
            loading: 'lazy',
            decoding: 'async',
          }),
          el('div', { class: 'item-row__main' }, [
            el('div', { class: 'item-row__title', text: roleLabel }),
            el('div', { class: 'item-row__meta', text: metaDetail }),
          ]),
          el('div', { class: 'item-row__actions' }, [
            idx > 0
              ? el(
                  'button',
                  {
                    type: 'button',
                    class: 'btn btn--sm btn--ghost',
                    'aria-label': `Make screenshot ${idx + 1} the primary cover image`,
                    onClick: () => {
                      const [picked] = formImages.splice(idx, 1);
                      formImages.unshift(picked);
                      renderImageThumbs();
                      updateLivePreview();
                      announce(`Moved screenshot ${idx + 1} to primary cover position.`);
                    },
                  },
                  'Set Primary',
                )
              : null,
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--sm btn--danger',
                'aria-label': `Remove screenshot ${idx + 1}`,
                onClick: () => {
                  formImages.splice(idx, 1);
                  renderImageThumbs();
                  updateLivePreview();
                  announce(`Removed screenshot ${idx + 1}.`);
                },
              },
              'Remove',
            ),
          ]),
        ]);
      }),
    );
  }

  /** Compress selected or dropped image files via compressImage(). */
  async function handleSelectedFiles(fileList) {
    const files = [...(fileList || [])];
    if (!files.length || isBusy || isCompressing) return;

    isCompressing = true;
    compressionStatus.hidden = false;
    syncBusyControls();

    let addedCount = 0;
    const summaryParts = [];

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        compressionStatus.textContent = `Compressing image ${i + 1} of ${files.length} (${file.name})...`;

        try {
          const result = await compressImage(file, { maxDimension: 1600, quality: 0.82 });
          const ext = result.ext === 'webp' ? 'webp' : 'jpg';
          const format =
            result.mimeType === 'image/webp' || ext === 'webp' ? 'WebP' : 'JPEG';
          const sizeBytes =
            typeof result.bytes === 'number'
              ? result.bytes
              : Math.round(((result.base64 || '').length * 3) / 4);
          const sizeKB = formatKilobytes(sizeBytes);
          const dataUrl =
            result.dataUrl || `data:${result.mimeType || 'image/webp'};base64,${result.base64}`;

          formImages.push({
            kind: 'staged',
            ext,
            base64: result.base64,
            dataUrl,
            width: result.width,
            height: result.height,
            format,
            sizeKB,
            name: file.name || `image-${i + 1}.${ext}`,
          });
          addedCount += 1;
          summaryParts.push(`${result.width}x${result.height} ${format} (${sizeKB})`);
        } catch (fileErr) {
          ctx.notify('error', fileErr?.message || `Could not compress "${file.name}".`);
        }
      }
    } finally {
      fileInput.value = '';
      isCompressing = false;
      syncBusyControls();
    }

    if (addedCount > 0) {
      compressionStatus.textContent = `Compressed ${addedCount} ${addedCount === 1 ? 'image' : 'images'}: ${summaryParts.join(', ')}.`;
      compressionStatus.hidden = false;
      renderImageThumbs();
      updateLivePreview();
    } else {
      compressionStatus.hidden = true;
      compressionStatus.textContent = '';
    }
  }

  fileInput.addEventListener('change', () => {
    handleSelectedFiles(fileInput.files);
  });

  dropzoneNode.addEventListener('dragover', (event) => {
    event.preventDefault();
    dropzoneNode.classList.add('is-dragover');
  });
  dropzoneNode.addEventListener('dragleave', (event) => {
    if (!dropzoneNode.contains(event.relatedTarget)) {
      dropzoneNode.classList.remove('is-dragover');
    }
  });
  dropzoneNode.addEventListener('drop', (event) => {
    event.preventDefault();
    dropzoneNode.classList.remove('is-dragover');
    if (event.dataTransfer?.files?.length) {
      handleSelectedFiles(event.dataTransfer.files);
    }
  });

  const imagesSectionNode = el('div', { class: 'field' }, [
    el('label', { class: 'field__label', for: 'proj-images-input', text: 'Project Screenshots' }),
    dropzoneNode,
    imageThumbsNode,
  ]);

  // ---- Form Action Buttons ----
  const saveProjectBtnLabel = el('span', { text: 'Add Project' });
  const saveProjectBtn = el(
    'button',
    {
      type: 'submit',
      class: 'btn btn--primary',
    },
    [icon('check'), saveProjectBtnLabel],
  );

  const resetFormBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline',
      onClick: () => {
        if (editingId) {
          loadProjectIntoForm(editingId);
        } else {
          resetFormToNew();
        }
      },
    },
    'Reset Fields',
  );

  // =========================================================================
  // 3. Accessible Validation Logic
  // =========================================================================
  const validatedControls = [
    titleInput,
    shortDescInput,
    orderInput,
    dateInput,
    liveUrlInput,
    githubUrlInput,
  ];
  const touchedState = new WeakMap();

  function evaluateControlValidity(ctrl) {
    ctrl.setCustomValidity('');
    const val = ctrl.value.trim();

    if (ctrl === titleInput) {
      if (!val) ctrl.setCustomValidity('Please enter a project title.');
    } else if (ctrl === shortDescInput) {
      if (!val) {
        ctrl.setCustomValidity('Please enter a short description.');
      } else if (val.length > SHORT_DESC_MAX) {
        ctrl.setCustomValidity(`Short description must be ${SHORT_DESC_MAX} characters or fewer.`);
      }
    } else if (ctrl === orderInput) {
      const num = Number(val);
      if (!val || !Number.isInteger(num) || num < 1) {
        ctrl.setCustomValidity('Display order must be a whole number of 1 or greater.');
      }
    } else if (ctrl === dateInput) {
      if (val && !MONTH_RE.test(val)) {
        ctrl.setCustomValidity('Please enter a valid month in YYYY-MM format.');
      }
    } else if (ctrl === liveUrlInput || ctrl === githubUrlInput) {
      if (val && (!HTTP_URL_RE.test(val) || !safeUrl(val))) {
        ctrl.setCustomValidity('Please enter a valid URL starting with https:// or http://.');
      }
    }

    return ctrl.checkValidity();
  }

  function applyControlValidationUI(ctrl, announceIfInvalid = false) {
    const isValid = evaluateControlValidity(ctrl);
    ctrl.classList.toggle('user-invalid-fallback', !isValid);
    ctrl.setAttribute('aria-invalid', isValid ? 'false' : 'true');
    syncDescribedByError(ctrl, !isValid);

    if (!isValid && announceIfInvalid && ctrl.dataset.error) {
      const errNode = document.getElementById(ctrl.dataset.error);
      if (errNode) announce(errNode.textContent.trim());
    }
    return isValid;
  }

  function clearAllValidationUI() {
    for (const ctrl of validatedControls) {
      touchedState.delete(ctrl);
      ctrl.setCustomValidity('');
      ctrl.classList.remove('user-invalid-fallback');
      ctrl.setAttribute('aria-invalid', 'false');
      syncDescribedByError(ctrl, false);
    }
  }

  for (const ctrl of validatedControls) {
    ctrl.addEventListener('input', () => {
      const state = touchedState.get(ctrl) || { edited: false, blurred: false };
      state.edited = true;
      touchedState.set(ctrl, state);
      if (state.blurred || ctrl.getAttribute('aria-invalid') === 'true') {
        applyControlValidationUI(ctrl, false);
      }
    });

    ctrl.addEventListener('blur', () => {
      const state = touchedState.get(ctrl) || { edited: false, blurred: false };
      state.blurred = true;
      touchedState.set(ctrl, state);
      if (state.edited) {
        applyControlValidationUI(ctrl, true);
      }
    });
  }

  function updateShortDescCounter() {
    const count = shortDescInput.value.length;
    shortCounterNode.textContent = `Concise summary shown on the project card (${count} / ${SHORT_DESC_MAX} characters).`;
  }

  // =========================================================================
  // 4. Live Preview Pane (Card + Markdown)
  // =========================================================================
  const cardPreviewMount = el('div');
  const markdownPreviewBody = el('div', { class: 'markdown-body' });
  const markdownPreviewWrap = el(
    'div',
    {
      style:
        'margin-top: var(--space-5); padding-top: var(--space-5); border-top: 1px solid var(--color-border);',
      hidden: true,
    },
    [
      el('h3', {
        class: 'admin-card__title',
        style: 'margin-bottom: var(--space-3); font-size: var(--fs-300);',
        text: 'Details Markdown Preview',
      }),
      markdownPreviewBody,
    ],
  );

  const previewCard = el('section', { class: 'admin-card', 'aria-labelledby': 'project-live-preview-title' }, [
    el('div', { class: 'admin-card__head' }, [
      el('h2', {
        id: 'project-live-preview-title',
        class: 'admin-card__title',
        text: 'Live Card Preview',
      }),
      el('span', { class: 'field__hint', text: 'Updates as you type' }),
    ]),
    cardPreviewMount,
    markdownPreviewWrap,
  ]);

  function updateLivePreview() {
    const previewImages = formImages.map((entry) =>
      entry.kind === 'staged' ? entry.dataUrl : toAdminPreviewSrc(entry.path),
    );

    const previewTitle = titleInput.value.trim() || 'Untitled Project';
    const previewShort =
      shortDescInput.value.trim() ||
      'Enter a short description to preview how this project card appears on the portfolio.';
    const rawLong = longDescInput.value;

    const previewProject = {
      id: editingId || 'preview-project',
      title: previewTitle,
      shortDescription: previewShort,
      longDescription: rawLong.trim(),
      tech: [...currentTags],
      category: categoryInput.value.trim(),
      liveUrl: HTTP_URL_RE.test(liveUrlInput.value.trim()) ? liveUrlInput.value.trim() : null,
      githubUrl: HTTP_URL_RE.test(githubUrlInput.value.trim()) ? githubUrlInput.value.trim() : null,
      featured: featuredInput.checked,
      order: Number(orderInput.value) || 1,
      date: MONTH_RE.test(dateInput.value.trim()) ? dateInput.value.trim() : null,
      images: previewImages,
      imageAlt: imageAltInput.value.trim(),
    };

    const renderedCard = buildProjectCard(previewProject, { preview: true });

    // safeUrl() intentionally blocks data: URLs for untrusted JSON strings;
    // when the primary image is a locally compressed canvas dataUrl, render it directly in preview.
    if (formImages[0]?.kind === 'staged' && /^data:image\//i.test(formImages[0].dataUrl)) {
      const placeholder = renderedCard.querySelector('.project-card__placeholder');
      if (placeholder) {
        placeholder.replaceWith(
          el('img', {
            src: formImages[0].dataUrl,
            alt: hasValue(previewProject.imageAlt)
              ? previewProject.imageAlt
              : `Screenshot of ${previewProject.title}`,
            width: 800,
            height: 450,
            loading: 'eager',
            decoding: 'async',
          }),
        );
      }
    }

    cardPreviewMount.replaceChildren(renderedCard);

    if (hasValue(rawLong)) {
      markdownPreviewWrap.hidden = false;
      markdownPreviewBody.replaceChildren(renderMarkdown(rawLong));
    } else {
      markdownPreviewWrap.hidden = true;
      markdownPreviewBody.replaceChildren();
    }
  }

  // Wire live preview updates on all form inputs
  const liveInputs = [
    titleInput,
    shortDescInput,
    longDescInput,
    categoryInput,
    orderInput,
    dateInput,
    liveUrlInput,
    githubUrlInput,
    featuredInput,
    imageAltInput,
  ];
  for (const inputEl of liveInputs) {
    const evtName = inputEl.type === 'checkbox' ? 'change' : 'input';
    inputEl.addEventListener(evtName, () => {
      if (inputEl === shortDescInput) updateShortDescCounter();
      updateLivePreview();
    });
  }

  // =========================================================================
  // 5. Form Mode Helpers (Reset to New / Load Existing for Edit)
  // =========================================================================
  function resetFormToNew() {
    editingId = null;
    formHeading.textContent = 'Add New Project';
    saveProjectBtnLabel.textContent = 'Add Project';
    resetFormBtn.textContent = 'Clear Form';
    cancelEditBtn.hidden = true;

    titleInput.value = '';
    shortDescInput.value = '';
    longDescInput.value = '';
    tagInput.value = '';
    currentTags = [];
    categoryInput.value = '';
    orderInput.value = String(items.length + 1);
    dateInput.value = '';
    liveUrlInput.value = '';
    githubUrlInput.value = '';
    featuredInput.checked = false;
    imageAltInput.value = '';
    formImages = [];
    compressionStatus.hidden = true;
    compressionStatus.textContent = '';

    clearAllValidationUI();
    updateShortDescCounter();
    renderTagChips();
    renderImageThumbs();
    updateLivePreview();
    updateRowMetaAndBoundaries();
  }

  function loadProjectIntoForm(projectId) {
    const target = items.find((p) => p.id === projectId);
    if (!target) return;

    editingId = target.id;
    formHeading.textContent = `Edit Project: ${target.title}`;
    saveProjectBtnLabel.textContent = 'Save Changes';
    resetFormBtn.textContent = 'Revert Changes';
    cancelEditBtn.hidden = false;

    titleInput.value = target.title || '';
    shortDescInput.value = target.shortDescription || '';
    longDescInput.value = target.longDescription || '';
    tagInput.value = '';
    currentTags = Array.isArray(target.tech) ? [...target.tech] : [];
    categoryInput.value = target.category || '';
    orderInput.value = String(target.order || items.indexOf(target) + 1);
    dateInput.value = target.date || '';
    liveUrlInput.value = target.liveUrl || '';
    githubUrlInput.value = target.githubUrl || '';
    featuredInput.checked = Boolean(target.featured);
    imageAltInput.value = target.imageAlt || '';
    formImages = (Array.isArray(target.images) ? target.images : [])
      .filter(hasValue)
      .map((path) => ({ kind: 'existing', path: String(path).trim() }));
    compressionStatus.hidden = true;
    compressionStatus.textContent = '';

    clearAllValidationUI();
    updateShortDescCounter();
    renderTagChips();
    renderImageThumbs();
    updateLivePreview();
    updateRowMetaAndBoundaries();

    titleInput.focus();
    announce(`Loaded ${target.title} into the project editor.`);
  }

  // =========================================================================
  // 6. Form Construction & Submit (Image Upload + data/projects.json Commit)
  // =========================================================================
  const projectForm = el(
    'form',
    {
      class: 'admin-card',
      novalidate: true,
      'aria-labelledby': 'project-editor-form-title',
    },
    [
      el('div', { class: 'admin-card__head' }, [
        formHeading,
        el('div', { class: 'admin-toolbar' }, [cancelEditBtn]),
      ]),
      buildField({
        id: 'proj-title',
        label: 'Project Title',
        required: true,
        control: titleInput,
        errorId: 'proj-title-error',
        errorText: 'Please enter a project title.',
      }),
      buildField({
        id: 'proj-short-desc',
        label: 'Short Description',
        required: true,
        hintNode: shortCounterNode,
        control: shortDescInput,
        errorId: 'proj-short-desc-error',
        errorText: `Please enter a short description (up to ${SHORT_DESC_MAX} characters).`,
      }),
      buildField({
        id: 'proj-long-desc',
        label: 'Detailed Description (Markdown)',
        hintId: 'proj-long-desc-hint',
        hintText:
          'Optional write-up shown in the Details modal. Supports # headings, **bold**, *italic*, - or 1. lists, `code`, fenced ``` blocks, and [links](https://...).',
        control: longDescInput,
      }),
      techFieldNode,
      el('div', { class: 'field-row' }, [
        buildField({
          id: 'proj-category',
          label: 'Category',
          hintId: 'proj-category-hint',
          hintText: 'Used to generate portfolio filter chips.',
          control: categoryInput,
        }),
        buildField({
          id: 'proj-date',
          label: 'Completion Month',
          hintId: 'proj-date-hint',
          hintText: 'Optional (YYYY-MM).',
          control: dateInput,
          errorId: 'proj-date-error',
          errorText: 'Please enter a valid month in YYYY-MM format (for example, 2025-08).',
        }),
      ]),
      categoryDatalist,
      el('div', { class: 'field-row' }, [
        buildField({
          id: 'proj-live-url',
          label: 'Live Demo URL',
          hintId: 'proj-live-url-hint',
          hintText: 'Optional public https:// link.',
          control: liveUrlInput,
          errorId: 'proj-live-url-error',
          errorText: 'Please enter a valid URL starting with https:// or http://, or leave blank.',
        }),
        buildField({
          id: 'proj-github-url',
          label: 'GitHub Repository URL',
          hintId: 'proj-github-url-hint',
          hintText: 'Optional source repository link.',
          control: githubUrlInput,
          errorId: 'proj-github-url-error',
          errorText: 'Please enter a valid URL starting with https:// or http://, or leave blank.',
        }),
      ]),
      el('div', { class: 'field-row' }, [
        buildField({
          id: 'proj-order',
          label: 'Display Order',
          required: true,
          hintId: 'proj-order-hint',
          hintText: '1 appears first in the grid.',
          control: orderInput,
          errorId: 'proj-order-error',
          errorText: 'Display order must be a whole number of 1 or greater.',
        }),
      ]),
      featuredFieldNode,
      imagesSectionNode,
      buildField({
        id: 'proj-image-alt',
        label: 'Primary Image Alt Text',
        hintId: 'proj-image-alt-hint',
        hintText: 'Concise visual description of the primary screenshot for screen-reader users.',
        control: imageAltInput,
      }),
      el('div', { class: 'admin-toolbar', style: 'margin-top: var(--space-3);' }, [
        saveProjectBtn,
        resetFormBtn,
      ]),
    ],
  );

  projectForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (isBusy || isCompressing) return;

    // Commit any technology text still sitting in the tag input box
    if (tagInput.value.trim()) {
      addTagsFromRawString(tagInput.value, false);
    }

    // Validate every field; mark invalid controls and focus the first invalid field
    let firstInvalid = null;
    for (const ctrl of validatedControls) {
      const valid = applyControlValidationUI(ctrl, false);
      if (!valid && !firstInvalid) {
        firstInvalid = ctrl;
      }
    }

    if (firstInvalid) {
      firstInvalid.focus();
      const errId = firstInvalid.dataset.error;
      const errMsg =
        (errId && document.getElementById(errId)?.textContent?.trim()) ||
        'Please correct the highlighted fields before saving.';
      announce(errMsg);
      ctx.notify('error', errMsg);
      return;
    }

    // Guard read-only preview mode without discarding the user's form state
    if (ctx.readOnly || !ctx.github) {
      ctx.notify('error', READ_ONLY_ERROR);
      return;
    }

    const isEdit = Boolean(editingId && items.some((p) => p.id === editingId));
    const title = titleInput.value.trim();
    const slug = slugFromTitle(title);
    const desiredOrder = Math.max(1, Math.round(Number(orderInput.value) || 1));

    isBusy = true;
    const originalBtnLabel = saveProjectBtnLabel.textContent;
    saveProjectBtnLabel.textContent = 'Saving...';
    syncBusyControls();

    try {
      // 1. Upload all newly staged compressed images sequentially with step-by-step progress
      const stagedPositions = formImages
        .map((entry, index) => (entry.kind === 'staged' ? index : -1))
        .filter((index) => index !== -1);

      const totalStaged = stagedPositions.length;
      for (let step = 0; step < totalStaged; step += 1) {
        const formIdx = stagedPositions[step];
        const stagedImg = formImages[formIdx];
        ctx.notify('info', `Uploading image ${step + 1} of ${totalStaged}...`);

        const assetPath = `assets/projects/${slug}-${Date.now()}-${step + 1}.${stagedImg.ext}`;
        await ctx.github.putBinary(
          assetPath,
          stagedImg.base64,
          `Add project image for ${title}`,
        );

        // Replace staged entry immediately so retries never re-upload completed assets
        formImages[formIdx] = { kind: 'existing', path: assetPath };
      }

      // 2. Construct clean project record with repository-relative paths
      const projectId = isEdit ? editingId : uniqueProjectId(title, items);
      const savedRecord = {
        id: projectId,
        title,
        shortDescription: shortDescInput.value.trim(),
        longDescription: longDescInput.value.trim(),
        tech: [...currentTags],
        category: categoryInput.value.trim(),
        liveUrl: liveUrlInput.value.trim() || null,
        githubUrl: githubUrlInput.value.trim() || null,
        featured: Boolean(featuredInput.checked),
        order: desiredOrder,
        date: dateInput.value.trim() || null,
        images: formImages.map((entry) => entry.path).filter(hasValue),
        imageAlt: imageAltInput.value.trim(),
      };

      // Insert at requested 1-based position and normalize order = 1..N cleanly
      const remaining = items.filter((p) => p.id !== projectId);
      const insertIdx = Math.min(Math.max(0, desiredOrder - 1), remaining.length);
      remaining.splice(insertIdx, 0, savedRecord);
      const nextItems = remaining.map((p, idx) => ({ ...p, order: idx + 1 }));

      // 3. Commit data/projects.json
      ctx.notify('info', 'Saving data/projects.json...');
      const commitMessage = isEdit ? `Update project: ${title}` : `Add project: ${title}`;
      const saveResult = await ctx.saveJson(
        PROJECTS_PATH,
        { items: nextItems },
        commitMessage,
        currentSha,
      );

      currentSha = extractSha(saveResult, currentSha);
      items = nextItems;
      orderDirty = false;

      refreshCategoryDatalist();
      renderProjectList();

      if (isEdit) {
        loadProjectIntoForm(projectId);
      } else {
        resetFormToNew();
      }

      ctx.notify(
        'success',
        `${isEdit ? 'Updated' : 'Added'} "${title}". GitHub Pages typically updates within 1 to 2 minutes.`,
        extractCommitUrl(saveResult),
      );
    } catch (err) {
      // Preserve form state and update thumbnails in case partial image uploads succeeded
      renderImageThumbs();
      updateLivePreview();
      ctx.notify('error', err?.message || 'Failed to save project changes to GitHub.');
    } finally {
      isBusy = false;
      if (saveProjectBtnLabel.textContent === 'Saving...') {
        saveProjectBtnLabel.textContent = originalBtnLabel;
      }
      syncBusyControls();
    }
  });

  // ---- Initial Render ----
  refreshCategoryDatalist();
  resetFormToNew();
  renderProjectList();

  const splitLayout = el('div', { class: 'admin-split' }, [projectForm, previewCard]);
  container.replaceChildren(listCard, splitLayout);
}
