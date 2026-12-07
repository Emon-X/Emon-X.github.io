/**
 * admin/editors/education.js — editor for data/education.json.
 */
import { el, hasValue } from '../../assets/js/utils.js';

let uidCounter = 0;
const nextUid = (prefix) => `${prefix}-${++uidCounter}`;

function toNullableString(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeCourseGroups(courses) {
  if (!Array.isArray(courses) || !courses.length) return [];
  if (typeof courses[0] === 'string') {
    return [
      {
        group: 'Completed Coursework',
        items: courses.map((c) => String(c ?? '').trim()).filter(Boolean),
      },
    ];
  }
  return courses.map((g) => ({
    ...g,
    group: String(g?.group ?? ''),
    items: (Array.isArray(g?.items) ? g.items : []).map((c) => String(c ?? '').trim()).filter(Boolean),
  }));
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

function createTagEditor({ id, label, hint, initialTags = [], placeholder = 'Type course name and press Enter', onChange }) {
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
    flushInput: () => {
      if (hasValue(input.value)) addCurrent();
    },
    getValues: () => [...tags],
  };
}

export async function mountEducationEditor(container, ctx) {
  container.replaceChildren(
    el('div', { class: 'admin-card' }, [
      el('p', { class: 'field__hint', text: 'Loading education credentials...' }),
    ]),
  );

  let rawEducation;
  let currentSha;

  try {
    const res = await ctx.loadJson('data/education.json');
    rawEducation = res.data || {};
    currentSha = res.sha;
  } catch (error) {
    const message = error?.message || 'Could not load education data.';
    ctx.notify('error', message);
    container.replaceChildren(
      el('div', { class: 'admin-card' }, [
        el('div', { class: 'admin-card__head' }, [
          el('h2', { class: 'admin-card__title', text: 'Education Editor' }),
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
              onClick: () => mountEducationEditor(container, ctx),
            },
            'Retry',
          ),
        ),
      ]),
    );
    return;
  }

  const items = (Array.isArray(rawEducation.items) ? rawEducation.items : []).map((entry) => ({
    ...entry,
    degree: String(entry?.degree ?? ''),
    institution: String(entry?.institution ?? ''),
    start: toNullableString(entry?.start),
    end: toNullableString(entry?.end),
    status: toNullableString(entry?.status),
    cgpa: toNullableString(entry?.cgpa),
    cgpaNote: toNullableString(entry?.cgpaNote),
    courses: normalizeCourseGroups(entry?.courses),
  }));

  let dirty = false;
  let editingIndex = null;
  let activeDraft = null;

  const statusNote = el('span', {
    class: 'field__hint',
    text: ctx.readOnly
      ? 'Read-only preview mode. Connect a GitHub token to save changes.'
      : 'Update degrees, institutions, CGPA details, and coursework groups.',
  });

  const markDirty = () => {
    dirty = true;
    if (!ctx.readOnly) {
      statusNote.textContent = 'Unsaved changes — click Save Education to commit to GitHub.';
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
          degree: '',
          institution: '',
          start: null,
          end: null,
          status: null,
          cgpa: null,
          cgpaNote: null,
          courses: [],
        };

    const degreeInput = el('input', {
      type: 'text',
      id: 'edu-item-degree',
      class: 'field__control',
      required: true,
      placeholder: 'B.Sc. in Computer Science and Engineering',
      value: source.degree || '',
    });

    const institutionInput = el('input', {
      type: 'text',
      id: 'edu-item-institution',
      class: 'field__control',
      required: true,
      placeholder: 'Mawlana Bhashani Science and Technology University',
      value: source.institution || '',
    });

    const startInput = el('input', {
      type: 'text',
      id: 'edu-item-start',
      class: 'field__control',
      placeholder: 'Optional (blank saves as null)',
      value: source.start || '',
    });

    const endInput = el('input', {
      type: 'text',
      id: 'edu-item-end',
      class: 'field__control',
      placeholder: 'Optional (blank saves as null)',
      value: source.end || '',
    });

    const statusInput = el('input', {
      type: 'text',
      id: 'edu-item-status',
      class: 'field__control',
      placeholder: 'Currently enrolled in the 5th semester',
      value: source.status || '',
    });

    const cgpaInput = el('input', {
      type: 'text',
      id: 'edu-item-cgpa',
      class: 'field__control',
      placeholder: '3.25 / 4.00',
      value: source.cgpa || '',
    });

    const cgpaNoteInput = el('input', {
      type: 'text',
      id: 'edu-item-cgpa-note',
      class: 'field__control',
      placeholder: 'After four completed semesters',
      value: source.cgpaNote || '',
    });

    // Editable Course Groups
    const courseGroupDrafts = (Array.isArray(source.courses) ? source.courses : []).map((cg) => ({
      uid: nextUid('course-grp'),
      raw: { ...cg },
      group: String(cg?.group ?? ''),
      items: [...(cg?.items || [])],
      tagCtrl: null,
    }));

    const courseGroupsListNode = el('div', { class: 'item-list' });

    function syncCourseGroupItemsFromDom() {
      for (const cg of courseGroupDrafts) {
        if (cg.tagCtrl) {
          cg.tagCtrl.flushInput();
          cg.items = cg.tagCtrl.getValues();
        }
      }
    }

    function renderCourseGroups() {
      if (!courseGroupDrafts.length) {
        courseGroupsListNode.replaceChildren(
          el('p', { class: 'field__hint', text: 'No coursework groups added. Optional.' }),
        );
        return;
      }

      courseGroupsListNode.replaceChildren(
        ...courseGroupDrafts.map((cg, cgIdx) => {
          const groupTitleId = `edu-${cg.uid}-title`;
          const groupItemsId = `edu-${cg.uid}-items`;

          const groupTitleInput = el('input', {
            type: 'text',
            id: groupTitleId,
            class: 'field__control',
            placeholder: 'Core Computer Science',
            value: cg.group,
            onInput: () => {
              cg.group = groupTitleInput.value;
            },
          });

          const tagEditor = createTagEditor({
            id: groupItemsId,
            label: `Courses (Group ${cgIdx + 1})`,
            initialTags: cg.items,
            placeholder: 'Data Structures and Algorithms',
            onChange: (nextTags) => {
              cg.items = nextTags;
            },
          });
          cg.tagCtrl = tagEditor;

          return el('div', { class: 'item-row' }, [
            el('div', { class: 'item-row__main' }, [
              buildField({
                id: groupTitleId,
                label: `Course Group ${cgIdx + 1} Title`,
                control: groupTitleInput,
              }),
              tagEditor.node,
            ]),
            el('div', { class: 'item-row__actions' }, [
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn btn--ghost btn--sm',
                  disabled: cgIdx === 0,
                  'aria-label': `Move course group ${cgIdx + 1} up`,
                  onClick: () => {
                    syncCourseGroupItemsFromDom();
                    [courseGroupDrafts[cgIdx - 1], courseGroupDrafts[cgIdx]] = [
                      courseGroupDrafts[cgIdx],
                      courseGroupDrafts[cgIdx - 1],
                    ];
                    renderCourseGroups();
                  },
                },
                'Up',
              ),
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn btn--ghost btn--sm',
                  disabled: cgIdx === courseGroupDrafts.length - 1,
                  'aria-label': `Move course group ${cgIdx + 1} down`,
                  onClick: () => {
                    syncCourseGroupItemsFromDom();
                    [courseGroupDrafts[cgIdx + 1], courseGroupDrafts[cgIdx]] = [
                      courseGroupDrafts[cgIdx],
                      courseGroupDrafts[cgIdx + 1],
                    ];
                    renderCourseGroups();
                  },
                },
                'Down',
              ),
              el(
                'button',
                {
                  type: 'button',
                  class: 'btn btn--danger btn--sm',
                  'aria-label': `Remove course group ${cgIdx + 1}`,
                  onClick: () => {
                    syncCourseGroupItemsFromDom();
                    courseGroupDrafts.splice(cgIdx, 1);
                    renderCourseGroups();
                  },
                },
                'Remove',
              ),
            ]),
          ]);
        }),
      );
    }

    renderCourseGroups();

    const addCourseGroupBtn = el(
      'button',
      {
        type: 'button',
        class: 'btn btn--outline btn--sm',
        onClick: () => {
          syncCourseGroupItemsFromDom();
          const newGrp = {
            uid: nextUid('course-grp'),
            raw: {},
            group: '',
            items: [],
            tagCtrl: null,
          };
          courseGroupDrafts.push(newGrp);
          renderCourseGroups();
          document.getElementById(`edu-${newGrp.uid}-title`)?.focus();
        },
      },
      'Add Course Group',
    );

    const applyDraft = () => {
      const degreeVal = degreeInput.value.trim();
      const validDegree = hasValue(degreeVal);
      degreeInput.classList.toggle('user-invalid-fallback', !validDegree);
      degreeInput.setAttribute('aria-invalid', validDegree ? 'false' : 'true');
      if (!validDegree) {
        degreeInput.focus();
        ctx.notify('error', 'Degree title is required.');
        return false;
      }

      const instVal = institutionInput.value.trim();
      const validInst = hasValue(instVal);
      institutionInput.classList.toggle('user-invalid-fallback', !validInst);
      institutionInput.setAttribute('aria-invalid', validInst ? 'false' : 'true');
      if (!validInst) {
        institutionInput.focus();
        ctx.notify('error', 'Institution name is required.');
        return false;
      }

      syncCourseGroupItemsFromDom();

      const cleanedCourses = courseGroupDrafts
        .map((cg) => ({
          ...cg.raw,
          group: cg.group.trim(),
          items: cg.items.map((item) => item.trim()).filter(Boolean),
        }))
        .filter((cg) => hasValue(cg.group) || hasValue(cg.items));

      const nextItem = {
        ...(!isNew ? items[index] : {}),
        degree: degreeVal,
        institution: instVal,
        start: toNullableString(startInput.value),
        end: toNullableString(endInput.value),
        status: toNullableString(statusInput.value),
        cgpa: toNullableString(cgpaInput.value),
        cgpaNote: toNullableString(cgpaNoteInput.value),
        courses: cleanedCourses,
      };

      if (!isNew) items[index] = nextItem;
      else items.push(nextItem);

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
            text: !isNew ? `Edit Education: ${source.degree || 'Untitled'}` : 'Add Education Entry',
          }),
        ]),
        el('div', { class: 'field-row' }, [
          buildField({
            id: 'edu-item-degree',
            label: 'Degree',
            required: true,
            error: 'Degree is required.',
            control: degreeInput,
          }),
          buildField({
            id: 'edu-item-institution',
            label: 'Institution',
            required: true,
            error: 'Institution is required.',
            control: institutionInput,
          }),
        ]),
        el('div', { class: 'field-row' }, [
          buildField({
            id: 'edu-item-start',
            label: 'Start Year / Date',
            hint: 'Optional. Blank saves as null.',
            control: startInput,
          }),
          buildField({
            id: 'edu-item-end',
            label: 'End Year / Date',
            hint: 'Optional. Blank saves as null.',
            control: endInput,
          }),
        ]),
        buildField({
          id: 'edu-item-status',
          label: 'Enrollment / Graduation Status',
          hint: 'Example: Currently enrolled in the 5th semester. Blank saves as null.',
          control: statusInput,
        }),
        el('div', { class: 'field-row' }, [
          buildField({
            id: 'edu-item-cgpa',
            label: 'CGPA',
            hint: 'Example: 3.25 / 4.00. Blank saves as null.',
            control: cgpaInput,
          }),
          buildField({
            id: 'edu-item-cgpa-note',
            label: 'CGPA Note',
            hint: 'Example: After four completed semesters. Blank saves as null.',
            control: cgpaNoteInput,
          }),
        ]),
        el('div', { class: 'field' }, [
          el('div', { class: 'admin-card__head' }, [
            el('span', { class: 'field__label', text: 'Coursework Groups' }),
            addCourseGroupBtn,
          ]),
          courseGroupsListNode,
        ]),
        el('div', { class: 'admin-toolbar' }, [
          el('span', { class: 'field__hint', text: 'Apply entry changes, then click Save Education to commit.' }),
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
    degreeInput.focus();
  }

  function renderList() {
    if (!items.length) {
      listNode.replaceChildren(
        el('p', { class: 'field__hint', text: 'No education entries added yet.' }),
      );
      return;
    }

    listNode.replaceChildren(
      ...items.map((item, idx) => {
        const period = [item.start, item.end].filter(hasValue).join(' – ');
        const metaParts = [
          item.institution,
          period,
          item.status,
          hasValue(item.cgpa) ? `CGPA ${item.cgpa}` : null,
        ].filter(hasValue);

        return el('div', { class: 'item-row' }, [
          el('div', { class: 'item-row__main' }, [
            el('div', { class: 'item-row__title', text: item.degree || 'Untitled Degree' }),
            el('div', { class: 'item-row__meta', text: metaParts.join(' · ') }),
          ]),
          el('div', { class: 'item-row__actions' }, [
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--sm',
                disabled: idx === 0 || editingIndex !== null,
                'aria-label': `Move ${item.degree} up`,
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
                'aria-label': `Move ${item.degree} down`,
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
    'Add Education',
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
          const payload = {
            ...rawEducation,
            items: items.map((entry) => ({
              ...entry,
              degree: entry.degree.trim(),
              institution: entry.institution.trim(),
              start: toNullableString(entry.start),
              end: toNullableString(entry.end),
              status: toNullableString(entry.status),
              cgpa: toNullableString(entry.cgpa),
              cgpaNote: toNullableString(entry.cgpaNote),
              courses: (entry.courses || [])
                .map((cg) => ({
                  ...cg,
                  group: String(cg.group ?? '').trim(),
                  items: (cg.items || []).map((c) => c.trim()).filter(Boolean),
                }))
                .filter((cg) => hasValue(cg.group) || hasValue(cg.items)),
            })),
          };

          const newSha = await ctx.saveJson(
            'data/education.json',
            payload,
            'Update education entries',
            currentSha,
          );
          if (typeof newSha === 'string' && newSha) currentSha = newSha;
          else if (newSha?.sha) currentSha = newSha.sha;

          rawEducation = payload;
          dirty = false;
          statusNote.textContent = 'Education saved to repository.';
        } catch (error) {
          ctx.notify('error', error?.message || 'Failed to save education entries.');
        } finally {
          saveBtn.disabled = Boolean(ctx.readOnly);
          saveBtn.textContent = 'Save Education';
        }
      },
    },
    'Save Education',
  );

  const toolbar = el('div', { class: 'admin-toolbar' }, [statusNote, saveBtn]);

  const listCard = el('section', { class: 'admin-card' }, [
    el('div', { class: 'admin-card__head' }, [
      el('h2', { class: 'admin-card__title', text: 'Education Entries' }),
      addEntryBtn,
    ]),
    listNode,
  ]);

  container.replaceChildren(toolbar, listCard, editorSlot);
}
