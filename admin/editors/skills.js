/**
 * admin/editors/skills.js — editor for data/skills.json.
 */
import { el, hasValue } from '../../assets/js/utils.js';

const SKILL_ICON_OPTIONS = [
  { value: 'code', label: 'Code (Programming Languages)' },
  { value: 'layers', label: 'Layers (Core Concepts)' },
  { value: 'chart', label: 'Chart (Algorithms & Analysis)' },
  { value: 'database', label: 'Database (Data Systems)' },
  { value: 'tool', label: 'Tool (Developer Tools)' },
];

const ICON_LABELS = Object.fromEntries(SKILL_ICON_OPTIONS.map((o) => [o.value, o.label.split(' ')[0]]));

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

function createTagEditor({ id, label, hint, initialTags = [], placeholder = 'Type a skill and press Enter', onChange }) {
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
                onChange?.([...tags]);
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
      onChange?.([...tags]);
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
    input,
    getValues: () => [...tags],
  };
}

export async function mountSkillsEditor(container, ctx) {
  container.replaceChildren(
    el('div', { class: 'admin-card' }, [
      el('p', { class: 'field__hint', text: 'Loading technical skills...' }),
    ]),
  );

  let rawSkills;
  let currentSha;

  try {
    const res = await ctx.loadJson('data/skills.json');
    rawSkills = res.data || {};
    currentSha = res.sha;
  } catch (error) {
    const message = error?.message || 'Could not load skills data.';
    ctx.notify('error', message);
    container.replaceChildren(
      el('div', { class: 'admin-card' }, [
        el('div', { class: 'admin-card__head' }, [
          el('h2', { class: 'admin-card__title', text: 'Skills Editor' }),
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
              onClick: () => mountSkillsEditor(container, ctx),
            },
            'Retry',
          ),
        ),
      ]),
    );
    return;
  }

  const groups = (Array.isArray(rawSkills.groups) ? rawSkills.groups : []).map((g) => ({
    ...g,
    title: String(g?.title ?? ''),
    icon: String(g?.icon || 'code'),
    items: (Array.isArray(g?.items) ? g.items : []).map((s) => String(s ?? '').trim()).filter(Boolean),
  }));

  let dirty = false;
  let editingIndex = null; // null | -1 (new) | >= 0
  let activeDraft = null;

  const statusNote = el('span', {
    class: 'field__hint',
    text: ctx.readOnly
      ? 'Read-only preview mode. Connect a GitHub token to save changes.'
      : 'Reorder, edit, or add skill categories, then save to commit.',
  });

  const markDirty = () => {
    dirty = true;
    if (!ctx.readOnly) {
      statusNote.textContent = 'Unsaved changes — click Save Skills to commit to GitHub.';
    }
  };

  const listContainer = el('div', { class: 'item-list' });
  const editorSlot = el('div', {});

  function closeEditor() {
    editingIndex = null;
    activeDraft = null;
    editorSlot.replaceChildren();
    renderList();
  }

  function openEditor(index) {
    editingIndex = index;
    const source =
      index >= 0
        ? groups[index]
        : {
            title: '',
            icon: 'code',
            items: [],
          };

    const titleInput = el('input', {
      type: 'text',
      id: 'skill-group-title',
      class: 'field__control',
      required: true,
      placeholder: 'Programming Languages',
      value: source.title,
    });

    const iconOptions = SKILL_ICON_OPTIONS.some((o) => o.value === source.icon)
      ? SKILL_ICON_OPTIONS
      : [...SKILL_ICON_OPTIONS, { value: source.icon, label: source.icon }];

    const iconSelect = el(
      'select',
      {
        id: 'skill-group-icon',
        class: 'field__control',
      },
      iconOptions.map((opt) =>
        el('option', {
          value: opt.value,
          selected: opt.value === source.icon,
          text: opt.label,
        }),
      ),
    );

    const itemsEditor = createTagEditor({
      id: 'skill-group-items-input',
      label: 'Skills in Group',
      hint: 'Type a skill name and press Enter or click Add.',
      initialTags: source.items,
      placeholder: 'C++',
    });

    const collectValidatedGroup = () => {
      // Flush any leftover text in the tag input before validating
      if (hasValue(itemsEditor.input.value)) {
        const pending = itemsEditor.input.value.trim();
        const existing = itemsEditor.getValues();
        if (pending && !existing.includes(pending)) {
          itemsEditor.input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        }
      }

      const titleVal = titleInput.value.trim();
      const validTitle = hasValue(titleVal);
      titleInput.classList.toggle('user-invalid-fallback', !validTitle);
      titleInput.setAttribute('aria-invalid', validTitle ? 'false' : 'true');
      if (!validTitle) {
        titleInput.focus();
        ctx.notify('error', 'Skill group title is required.');
        return null;
      }

      const skillList = itemsEditor.getValues();
      if (!skillList.length) {
        itemsEditor.input.focus();
        ctx.notify('error', 'Add at least one skill to this group.');
        return null;
      }

      return {
        ...(index >= 0 ? groups[index] : {}),
        title: titleVal,
        icon: iconSelect.value || 'code',
        items: skillList,
      };
    };

    const applyDraft = () => {
      const nextGroup = collectValidatedGroup();
      if (!nextGroup) return false;
      if (index >= 0) {
        groups[index] = nextGroup;
      } else {
        groups.push(nextGroup);
      }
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
            text: index >= 0 ? `Edit Group: ${source.title || 'Untitled'}` : 'Add Skill Group',
          }),
        ]),
        el('div', { class: 'field-row' }, [
          buildField({
            id: 'skill-group-title',
            label: 'Group Title',
            required: true,
            error: 'Please enter a group title.',
            control: titleInput,
          }),
          buildField({
            id: 'skill-group-icon',
            label: 'Icon',
            control: iconSelect,
          }),
        ]),
        itemsEditor.node,
        el('div', { class: 'admin-toolbar' }, [
          el('span', { class: 'field__hint', text: 'Apply group changes, then click Save Skills to commit.' }),
          el('div', { class: 'item-row__actions' }, [
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--sm',
                onClick: closeEditor,
              },
              'Cancel',
            ),
            el(
              'button',
              {
                type: 'submit',
                class: 'btn btn--outline btn--sm',
              },
              index >= 0 ? 'Apply Group' : 'Add Group',
            ),
          ]),
        ]),
      ],
    );

    editorSlot.replaceChildren(formCard);
    renderList();
    titleInput.focus();
  }

  function renderList() {
    if (!groups.length) {
      listContainer.replaceChildren(
        el('p', { class: 'field__hint', text: 'No skill groups defined yet. Click Add Skill Group to create one.' }),
      );
      return;
    }

    listContainer.replaceChildren(
      ...groups.map((group, idx) => {
        const iconName = ICON_LABELS[group.icon] || group.icon;
        const previewItems = group.items.join(', ');
        const metaText = `${iconName} icon · ${group.items.length} ${group.items.length === 1 ? 'skill' : 'skills'}${
          previewItems ? `: ${previewItems}` : ''
        }`;

        return el('div', { class: 'item-row' }, [
          el('div', { class: 'item-row__main' }, [
            el('div', { class: 'item-row__title', text: group.title || 'Untitled Group' }),
            el('div', { class: 'item-row__meta', text: metaText }),
          ]),
          el('div', { class: 'item-row__actions' }, [
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--sm',
                disabled: idx === 0 || editingIndex !== null,
                'aria-label': `Move ${group.title} up`,
                onClick: () => {
                  [groups[idx - 1], groups[idx]] = [groups[idx], groups[idx - 1]];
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
                disabled: idx === groups.length - 1 || editingIndex !== null,
                'aria-label': `Move ${group.title} down`,
                onClick: () => {
                  [groups[idx + 1], groups[idx]] = [groups[idx], groups[idx + 1]];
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
                  groups.splice(idx, 1);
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

  const addGroupBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm',
      onClick: () => openEditor(-1),
    },
    'Add Skill Group',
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

        if (activeDraft) {
          const ok = activeDraft.applyDraft();
          if (!ok) return;
        }

        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';

        try {
          const payload = {
            ...rawSkills,
            groups: groups.map((g) => ({
              ...g,
              title: g.title.trim(),
              icon: g.icon || 'code',
              items: g.items.map((item) => item.trim()).filter(Boolean),
            })),
          };

          const newSha = await ctx.saveJson(
            'data/skills.json',
            payload,
            'Update technical skills',
            currentSha,
          );
          if (typeof newSha === 'string' && newSha) currentSha = newSha;
          else if (newSha?.sha) currentSha = newSha.sha;

          rawSkills = payload;
          dirty = false;
          statusNote.textContent = 'Skills saved to repository.';
        } catch (error) {
          ctx.notify('error', error?.message || 'Failed to save skills.');
        } finally {
          saveBtn.disabled = Boolean(ctx.readOnly);
          saveBtn.textContent = 'Save Skills';
        }
      },
    },
    'Save Skills',
  );

  const toolbar = el('div', { class: 'admin-toolbar' }, [statusNote, saveBtn]);

  const groupsCard = el('section', { class: 'admin-card' }, [
    el('div', { class: 'admin-card__head' }, [
      el('h2', { class: 'admin-card__title', text: 'Skill Groups' }),
      addGroupBtn,
    ]),
    listContainer,
  ]);

  container.replaceChildren(toolbar, groupsCard, editorSlot);
}
