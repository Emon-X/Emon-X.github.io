/**
 * admin/editors/experience.js — editor for data/experience.json.
 */
import { el, hasValue } from '../../assets/js/utils.js';

let uidCounter = 0;
const nextUid = (prefix) => `${prefix}-${++uidCounter}`;

function toNullableString(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function uniqueSlug(base, existingIds) {
  const cleanBase = slugify(base) || 'experience-entry';
  if (!existingIds.has(cleanBase)) return cleanBase;
  let counter = 2;
  while (existingIds.has(`${cleanBase}-${counter}`)) {
    counter += 1;
  }
  return `${cleanBase}-${counter}`;
}

function formatPeriodSummary(item) {
  const start = hasValue(item.start) ? String(item.start).trim() : '';
  const end = item.current ? 'Present' : hasValue(item.end) ? String(item.end).trim() : '';
  if (start && end) return `${start} – ${end}`;
  if (start) return start;
  if (item.current) return 'Present';
  return 'Dates not specified';
}

function buildField({ id, label, required = false, hint = null, error = null, control }) {
  return el('div', { class: 'field' }, [
    el('label', { class: 'field__label', for: id }, [
      label,
      required ? el('span', { class: 'field__req', 'aria-hidden': 'true', text: '*' }) : null,
    ]),
    hint ? el('span', { id: `${id}-hint`, class: 'field__hint', text: hint }) : null,
    control,
    error ? el('div', { id: `${id}-error`, class: 'field__error', text: error }) : null,
  ]);
}

function createTagEditor({ id, label, hint, initialTags = [], placeholder = 'Type technology and press Enter' }) {
  const tags = (Array.isArray(initialTags) ? initialTags : [])
    .map((t) => String(t ?? '').trim())
    .filter(Boolean);

  const listNode = el('div', { class: 'tag-editor__list', role: 'list' });
  const input = el('input', {
    type: 'text',
    id,
    class: 'field__control',
    placeholder,
    ...(hint ? { 'aria-describedby': `${id}-hint` } : {}),
  });

  function renderChips() {
    listNode.replaceChildren(
      ...tags.map((tag, idx) =>
        el('span', { class: 'tag-editor__chip', role: 'listitem' }, [
          el('span', { text: tag }),
          el(
            'button',
            {
              type: 'button',
              class: 'tag-editor__remove',
              'aria-label': `Remove ${tag}`,
              onClick: () => {
                tags.splice(idx, 1);
                renderChips();
              },
            },
            '×',
          ),
        ]),
      ),
    );
  }

  function addCurrent() {
    const val = input.value.trim();
    if (!val) return;
    if (!tags.includes(val)) {
      tags.push(val);
      renderChips();
    }
    input.value = '';
    input.focus();
  }

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addCurrent();
    }
  });

  const addBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm',
      onClick: addCurrent,
    },
    'Add',
  );

  renderChips();

  return {
    node: el('div', { class: 'field' }, [
      el('label', { class: 'field__label', for: id, text: label }),
      hint ? el('span', { id: `${id}-hint`, class: 'field__hint', text: hint }) : null,
      el('div', { class: 'tag-editor' }, [
        listNode,
        el('div', { class: 'tag-editor__input-row' }, [input, addBtn]),
      ]),
    ]),
    flushInput: () => {
      if (hasValue(input.value)) addCurrent();
    },
    getValues: () => [...tags],
  };
}

export async function mountExperienceEditor(container, ctx) {
  container.replaceChildren(
    el('div', { class: 'admin-card' }, [
      el('p', { class: 'field__hint', text: 'Loading work and mentorship experience...' }),
    ]),
  );

  let rawExperience;
  let currentSha;

  try {
    const res = await ctx.loadJson('data/experience.json');
    rawExperience = res.data || {};
    currentSha = res.sha;
  } catch (error) {
    const message = error?.message || 'Could not load experience data.';
    ctx.notify('error', message);
    container.replaceChildren(
      el('div', { class: 'admin-card' }, [
        el('div', { class: 'admin-card__head' }, [
          el('h2', { class: 'admin-card__title', text: 'Experience Editor' }),
        ]),
        el('p', { text: message }),
        el(
          'div',
          { class: 'admin-toolbar' },
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn--outline btn--sm',
              onClick: () => mountExperienceEditor(container, ctx),
            },
            'Retry',
          ),
        ),
      ]),
    );
    return;
  }

  const items = (Array.isArray(rawExperience.items) ? rawExperience.items : []).map((item) => ({
    ...item,
    id: String(item?.id ?? ''),
    role: String(item?.role ?? ''),
    organization: toNullableString(item?.organization),
    location: toNullableString(item?.location),
    type: toNullableString(item?.type),
    start: toNullableString(item?.start),
    end: toNullableString(item?.end),
    current: item?.current === true ? true : item?.current === false ? false : null,
    summary: toNullableString(item?.summary),
    points: (Array.isArray(item?.points) ? item.points : []).map((p) => String(p ?? '').trim()).filter(Boolean),
    tech: (Array.isArray(item?.tech) ? item.tech : []).map((t) => String(t ?? '').trim()).filter(Boolean),
  }));

  let dirty = false;
  let editingIndex = null;
  let activeDraft = null;

  const statusNote = el('span', {
    class: 'field__hint',
    text: ctx.readOnly
      ? 'Read-only preview mode. Connect a GitHub token to save changes.'
      : 'Add, reorder, or update roles and mentorship entries.',
  });

  const markDirty = () => {
    dirty = true;
    if (!ctx.readOnly) {
      statusNote.textContent = 'Unsaved changes — click Save Experience to commit to GitHub.';
    }
  };

  const listNode = el('div', { class: 'item-list' });
  const editorSlot = el('div', {});

  function closeEditor() {
    editingIndex = null;
    activeDraft = null;
    editorSlot.replaceChildren();
    renderList();
  }

  function openEditor(index) {
    editingIndex = index;
    const isNew = index < 0;
    const source = !isNew
      ? items[index]
      : {
          id: '',
          role: '',
          organization: null,
          type: null,
          location: null,
          start: null,
          end: null,
          current: false,
          summary: null,
          points: [],
          tech: [],
        };

    let manualId = !isNew && hasValue(source.id);

    const idInput = el('input', {
      type: 'text',
      id: 'exp-item-id',
      class: 'field__control',
      placeholder: 'auto-generated-from-role',
      value: source.id || '',
      'aria-describedby': 'exp-item-id-hint',
      onInput: () => {
        manualId = hasValue(idInput.value);
      },
    });

    const syncAutoId = () => {
      if (manualId) return;
      const otherIds = new Set(
        items.filter((_, idx) => idx !== index).map((entry) => entry.id).filter(Boolean),
      );
      const parts = [orgInput.value.trim(), roleInput.value.trim()].filter(Boolean).join(' ');
      idInput.value = parts ? uniqueSlug(parts, otherIds) : '';
    };

    const roleInput = el('input', {
      type: 'text',
      id: 'exp-item-role',
      class: 'field__control',
      required: true,
      placeholder: 'Software Developer',
      value: source.role || '',
      onInput: syncAutoId,
    });

    const orgInput = el('input', {
      type: 'text',
      id: 'exp-item-organization',
      class: 'field__control',
      placeholder: 'Organization or company (optional)',
      value: source.organization || '',
      onInput: syncAutoId,
    });

    const typeInput = el('input', {
      type: 'text',
      id: 'exp-item-type',
      class: 'field__control',
      placeholder: 'Full-time / Internship / Part-time (optional)',
      value: source.type || '',
    });

    const locationInput = el('input', {
      type: 'text',
      id: 'exp-item-location',
      class: 'field__control',
      placeholder: 'Dhaka, Bangladesh / Remote (optional)',
      value: source.location || '',
    });

    const startInput = el('input', {
      type: 'text',
      id: 'exp-item-start',
      class: 'field__control',
      placeholder: '2025 or 2025-06',
      value: source.start || '',
      'aria-describedby': 'exp-item-start-hint',
    });

    const isCurrentInitially = Boolean(source.current);

    const endInput = el('input', {
      type: 'text',
      id: 'exp-item-end',
      class: 'field__control',
      placeholder: isCurrentInitially ? 'Present' : '2025-12 (optional)',
      value: isCurrentInitially ? '' : source.end || '',
      disabled: isCurrentInitially,
      'aria-describedby': 'exp-item-end-hint',
    });

    const currentCheckbox = el('input', {
      type: 'checkbox',
      id: 'exp-item-current',
      checked: isCurrentInitially,
      onChange: () => {
        const checked = currentCheckbox.checked;
        endInput.disabled = checked;
        if (checked) {
          endInput.value = '';
          endInput.placeholder = 'Present';
        } else {
          endInput.placeholder = '2025-12 (optional)';
        }
      },
    });

    const summaryInput = el('textarea', {
      id: 'exp-item-summary',
      class: 'field__control',
      rows: '3',
    });
    summaryInput.value = source.summary || '';

    // Editable bullet points list
    const pointEntries = (Array.isArray(source.points) ? source.points : []).map((pt) => ({
      uid: nextUid('exp-pt'),
      text: pt,
    }));

    const pointsListNode = el('div', { class: 'item-list' });

    function renderPoints() {
      if (!pointEntries.length) {
        pointsListNode.replaceChildren(
          el('p', { class: 'field__hint', text: 'No bullet points added. Optional.' }),
        );
        return;
      }

      pointsListNode.replaceChildren(
        ...pointEntries.map((pt, ptIdx) => {
          const inputId = `exp-${pt.uid}`;
          const ptInput = el('input', {
            type: 'text',
            id: inputId,
            class: 'field__control',
            placeholder: 'Describe a responsibility or technical outcome',
            value: pt.text,
            onInput: () => {
              pt.text = ptInput.value;
            },
          });

          return el('div', { class: 'item-row' }, [
            el('div', { class: 'item-row__main' }, [
              buildField({
                id: inputId,
                label: `Bullet Point ${ptIdx + 1}`,
                control: ptInput,
              }),
            ]),
            el('div', { class: 'item-row__actions' }, [
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn btn--ghost btn--sm',
                  disabled: ptIdx === 0,
                  'aria-label': `Move bullet point ${ptIdx + 1} up`,
                  onClick: () => {
                    [pointEntries[ptIdx - 1], pointEntries[ptIdx]] = [pointEntries[ptIdx], pointEntries[ptIdx - 1]];
                    renderPoints();
                  },
                },
                'Up',
              ),
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn btn--ghost btn--sm',
                  disabled: ptIdx === pointEntries.length - 1,
                  'aria-label': `Move bullet point ${ptIdx + 1} down`,
                  onClick: () => {
                    [pointEntries[ptIdx + 1], pointEntries[ptIdx]] = [pointEntries[ptIdx], pointEntries[ptIdx + 1]];
                    renderPoints();
                  },
                },
                'Down',
              ),
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn btn--danger btn--sm',
                  'aria-label': `Remove bullet point ${ptIdx + 1}`,
                  onClick: () => {
                    pointEntries.splice(ptIdx, 1);
                    renderPoints();
                  },
                },
                'Remove',
              ),
            ]),
          ]);
        }),
      );
    }

    renderPoints();

    const addPointBtn = el(
      'button',
      {
        type: 'button',
        class: 'btn btn--outline btn--sm',
        onClick: () => {
          const entry = { uid: nextUid('exp-pt'), text: '' };
          pointEntries.push(entry);
          renderPoints();
          document.getElementById(`exp-${entry.uid}`)?.focus();
        },
      },
      'Add Bullet Point',
    );

    const techEditor = createTagEditor({
      id: 'exp-item-tech-input',
      label: 'Technologies Used',
      hint: 'Type a language, library, or tool and press Enter.',
      initialTags: source.tech || [],
      placeholder: 'C++',
    });

    const applyDraft = () => {
      const roleVal = roleInput.value.trim();
      const validRole = hasValue(roleVal);
      roleInput.classList.toggle('user-invalid-fallback', !validRole);
      roleInput.setAttribute('aria-invalid', validRole ? 'false' : 'true');
      if (!validRole) {
        roleInput.focus();
        ctx.notify('error', 'Role title is required.');
        return false;
      }

      techEditor.flushInput();

      const otherIds = new Set(
        items.filter((_, idx) => idx !== index).map((entry) => entry.id).filter(Boolean),
      );
      const rawSlug = slugify(idInput.value) || slugify([orgInput.value, roleVal].filter(hasValue).join(' '));
      const finalId = uniqueSlug(rawSlug || roleVal, otherIds);

      const isCurrent = Boolean(currentCheckbox.checked);
      const preservedCurrent = isCurrent
        ? true
        : !isNew && source.current === null && !hasValue(startInput.value) && !hasValue(endInput.value)
          ? null
          : false;

      const nextEntry = {
        ...(!isNew ? items[index] : {}),
        id: finalId,
        role: roleVal,
        organization: toNullableString(orgInput.value),
        location: toNullableString(locationInput.value),
        type: toNullableString(typeInput.value),
        start: toNullableString(startInput.value),
        end: isCurrent ? null : toNullableString(endInput.value),
        current: preservedCurrent,
        summary: toNullableString(summaryInput.value),
        points: pointEntries.map((p) => p.text.trim()).filter(Boolean),
        tech: techEditor.getValues(),
      };

      if (!isNew) items[index] = nextEntry;
      else items.push(nextEntry);

      markDirty();
      closeEditor();
      return true;
    };

    activeDraft = { applyDraft };

    const formCard = el(
      'form',
      {
        class: 'admin-card',
        novalidate: true,
        onSubmit: (event) => {
          event.preventDefault();
          applyDraft();
        },
      },
      [
        el('div', { class: 'admin-card__head' }, [
          el('h3', {
            class: 'admin-card__title',
            text: !isNew ? `Edit Experience: ${source.role || 'Untitled'}` : 'Add Experience Entry',
          }),
        ]),
        el('div', { class: 'field-row' }, [
          buildField({
            id: 'exp-item-role',
            label: 'Role Title',
            required: true,
            error: 'Role title is required.',
            control: roleInput,
          }),
          buildField({
            id: 'exp-item-organization',
            label: 'Organization',
            hint: 'Optional. Blank saves as null.',
            control: orgInput,
          }),
        ]),
        el('div', { class: 'field-row' }, [
          buildField({
            id: 'exp-item-type',
            label: 'Employment Type',
            hint: 'Example: Full-time, Internship, Mentorship. Blank saves as null.',
            control: typeInput,
          }),
          buildField({
            id: 'exp-item-location',
            label: 'Location',
            hint: 'Optional. Blank saves as null.',
            control: locationInput,
          }),
        ]),
        el('div', { class: 'field-row' }, [
          buildField({
            id: 'exp-item-start',
            label: 'Start Date',
            hint: 'Example: 2025 or 2025-06. Blank saves as null.',
            control: startInput,
          }),
          buildField({
            id: 'exp-item-end',
            label: 'End Date',
            hint: 'Disabled when Current role is checked.',
            control: endInput,
          }),
        ]),
        el('div', { class: 'checkbox-field' }, [
          currentCheckbox,
          el('label', { for: 'exp-item-current', text: 'Current role (renders as Present)' }),
        ]),
        buildField({
          id: 'exp-item-id',
          label: 'Identifier (Slug)',
          hint: 'Auto-generated from organization and role when adding a new entry.',
          control: idInput,
        }),
        buildField({
          id: 'exp-item-summary',
          label: 'Summary',
          control: summaryInput,
        }),
        el('div', { class: 'field' }, [
          el('div', { class: 'admin-card__head' }, [
            el('span', { class: 'field__label', text: 'Bullet Points' }),
            addPointBtn,
          ]),
          pointsListNode,
        ]),
        techEditor.node,
        el('div', { class: 'admin-toolbar' }, [
          el('span', { class: 'field__hint', text: 'Apply entry changes, then click Save Experience to commit.' }),
          el('div', { class: 'item-row__actions' }, [
            el('button', { type: 'button', class: 'btn btn--ghost btn--sm', onClick: closeEditor }, 'Cancel'),
            el(
              'button',
              { type: 'submit', class: 'btn btn--outline btn--sm' },
              !isNew ? 'Apply Entry' : 'Add Entry',
            ),
          ]),
        ]),
      ],
    );

    editorSlot.replaceChildren(formCard);
    renderList();
    roleInput.focus();
  }

  function renderList() {
    if (!items.length) {
      listNode.replaceChildren(
        el('p', { class: 'field__hint', text: 'No experience entries added yet.' }),
      );
      return;
    }

    listNode.replaceChildren(
      ...items.map((item, idx) => {
        const metaParts = [item.organization, item.type, item.location, formatPeriodSummary(item)].filter(hasValue);
        return el('div', { class: 'item-row' }, [
          el('div', { class: 'item-row__main' }, [
            el('div', { class: 'item-row__title', text: item.role || 'Untitled Role' }),
            el('div', { class: 'item-row__meta', text: metaParts.join(' · ') }),
          ]),
          el('div', { class: 'item-row__actions' }, [
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--sm',
                disabled: idx === 0 || editingIndex !== null,
                'aria-label': `Move ${item.role} up`,
                onClick: () => {
                  [items[idx - 1], items[idx]] = [items[idx], items[idx - 1]];
                  markDirty();
                  renderList();
                },
              },
              'Up',
            ),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--sm',
                disabled: idx === items.length - 1 || editingIndex !== null,
                'aria-label': `Move ${item.role} down`,
                onClick: () => {
                  [items[idx + 1], items[idx]] = [items[idx], items[idx + 1]];
                  markDirty();
                  renderList();
                },
              },
              'Down',
            ),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--outline btn--sm',
                onClick: () => openEditor(idx),
              },
              'Edit',
            ),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--danger btn--sm',
                onClick: () => {
                  if (editingIndex === idx) closeEditor();
                  items.splice(idx, 1);
                  if (editingIndex !== null && editingIndex > idx) editingIndex -= 1;
                  markDirty();
                  renderList();
                },
              },
              'Delete',
            ),
          ]),
        ]);
      }),
    );
  }

  renderList();

  const addEntryBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm',
      onClick: () => openEditor(-1),
    },
    'Add Experience',
  );

  const saveBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--primary',
      disabled: Boolean(ctx.readOnly),
      onClick: async () => {
        if (ctx.readOnly) {
          ctx.notify('error', 'Read-only mode: sign in with a GitHub token to save changes.');
          return;
        }

        if (activeDraft && !activeDraft.applyDraft()) return;

        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';

        try {
          const seenIds = new Set();
          const normalizedItems = items.map((entry) => {
            const cleanId = uniqueSlug(entry.id || [entry.organization, entry.role].filter(hasValue).join(' '), seenIds);
            seenIds.add(cleanId);
            const isCurrent = entry.current === true;
            return {
              ...entry,
              id: cleanId,
              role: entry.role.trim(),
              organization: toNullableString(entry.organization),
              location: toNullableString(entry.location),
              type: toNullableString(entry.type),
              start: toNullableString(entry.start),
              end: isCurrent ? null : toNullableString(entry.end),
              current: entry.current === true ? true : entry.current === null ? null : false,
              summary: toNullableString(entry.summary),
              points: (entry.points || []).map((p) => p.trim()).filter(Boolean),
              tech: (entry.tech || []).map((t) => t.trim()).filter(Boolean),
            };
          });

          const payload = {
            ...rawExperience,
            items: normalizedItems,
          };

          const newSha = await ctx.saveJson(
            'data/experience.json',
            payload,
            'Update experience entries',
            currentSha,
          );
          if (typeof newSha === 'string' && newSha) currentSha = newSha;
          else if (newSha?.sha) currentSha = newSha.sha;

          rawExperience = payload;
          dirty = false;
          statusNote.textContent = 'Experience saved to repository.';
        } catch (error) {
          ctx.notify('error', error?.message || 'Failed to save experience entries.');
        } finally {
          saveBtn.disabled = Boolean(ctx.readOnly);
          saveBtn.textContent = 'Save Experience';
        }
      },
    },
    'Save Experience',
  );

  const toolbar = el('div', { class: 'admin-toolbar' }, [statusNote, saveBtn]);

  const listCard = el('section', { class: 'admin-card' }, [
    el('div', { class: 'admin-card__head' }, [
      el('h2', { class: 'admin-card__title', text: 'Experience Entries' }),
      addEntryBtn,
    ]),
    listNode,
  ]);

  container.replaceChildren(toolbar, listCard, editorSlot);
}
