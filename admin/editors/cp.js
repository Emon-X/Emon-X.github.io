/**
 * admin/editors/cp.js — editor for data/cp.json.
 */
import { el, hasValue, safeUrl } from '../../assets/js/utils.js';

function toNullableString(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseNullableRating(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return { ok: true, value: null };
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return { ok: false, value: null };
  return { ok: true, value: Math.round(num) };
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

function createTagEditor({ id, label, hint, initialTags = [], placeholder = 'Type judge name and press Enter', onChange }) {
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
      ...tags.map((tag, index) =>
        el('span', { class: 'tag-editor__chip', role: 'listitem' }, [
          el('span', { text: tag }),
          el(
            'button',
            {
              type: 'button',
              class: 'tag-editor__remove',
              'aria-label': `Remove ${tag}`,
              onClick: () => {
                tags.splice(index, 1);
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
    flushInput: () => {
      if (hasValue(input.value)) addCurrent();
    },
    getValues: () => [...tags],
  };
}

export async function mountCPEditor(container, ctx) {
  container.replaceChildren(
    el('div', { class: 'admin-card' }, [
      el('p', { class: 'field__hint', text: 'Loading competitive programming statistics...' }),
    ]),
  );

  let rawCp;
  let currentSha;

  try {
    const res = await ctx.loadJson('data/cp.json');
    rawCp = res.data || {};
    currentSha = res.sha;
  } catch (error) {
    const message = error?.message || 'Could not load competitive programming data.';
    ctx.notify('error', message);
    container.replaceChildren(
      el('div', { class: 'admin-card' }, [
        el('div', { class: 'admin-card__head' }, [
          el('h2', { class: 'admin-card__title', text: 'Competitive Programming Editor' }),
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
              onClick: () => mountCPEditor(container, ctx),
            },
            'Retry',
          ),
        ),
      ]),
    );
    return;
  }

  const platforms = (Array.isArray(rawCp.platforms) ? rawCp.platforms : []).map((p) => ({
    ...p,
    name: String(p?.name ?? ''),
    handle: toNullableString(p?.handle),
    url: toNullableString(p?.url),
    title: toNullableString(p?.title),
    maxRating: Number.isFinite(p?.maxRating) ? p.maxRating : null,
    currentRating: Number.isFinite(p?.currentRating) ? p.currentRating : null,
  }));

  const achievements = (Array.isArray(rawCp.achievements) ? rawCp.achievements : []).map((a) => ({
    ...a,
    title: String(a?.title ?? ''),
    detail: toNullableString(a?.detail),
    year: toNullableString(a?.year),
  }));

  let dirty = false;
  let editingPlatformIndex = null;
  let activePlatformDraft = null;
  let editingAchievementIndex = null;
  let activeAchievementDraft = null;

  const statusNote = el('span', {
    class: 'field__hint',
    text: ctx.readOnly
      ? 'Read-only preview mode. Connect a GitHub token to save changes.'
      : 'Update summary counts, judge profiles, and contest highlights.',
  });

  const markDirty = () => {
    dirty = true;
    if (!ctx.readOnly) {
      statusNote.textContent = 'Unsaved changes — click Save Competitive Programming to commit.';
    }
  };

  // ---- Overview & Summary Stats ----
  const introInput = el('textarea', {
    id: 'cp-intro',
    class: 'field__control',
    rows: '3',
    onInput: markDirty,
  });
  introInput.value = rawCp.intro || '';

  const solvedInput = el('input', {
    type: 'text',
    id: 'cp-problems-solved',
    class: 'field__control',
    placeholder: '2500+',
    value: rawCp.summary?.problemsSolved || '',
    onInput: markDirty,
  });

  const contestsInput = el('input', {
    type: 'text',
    id: 'cp-contests',
    class: 'field__control',
    placeholder: '200+',
    value: rawCp.summary?.contests || '',
    onInput: markDirty,
  });

  const judgesEditor = createTagEditor({
    id: 'cp-judges-input',
    label: 'Active Online Judges',
    hint: 'Displayed as a tag list at the bottom of the Competitive Programming section.',
    initialTags: rawCp.judges || [],
    placeholder: 'Codeforces',
    onChange: markDirty,
  });

  const overviewCard = el('section', { class: 'admin-card' }, [
    el('div', { class: 'admin-card__head' }, [
      el('h2', { class: 'admin-card__title', text: 'Overview and Summary Metrics' }),
    ]),
    buildField({
      id: 'cp-intro',
      label: 'Section Introduction',
      control: introInput,
    }),
    el('div', { class: 'field-row' }, [
      buildField({
        id: 'cp-problems-solved',
        label: 'Problems Solved',
        hint: 'Example: 2500+. Leave blank to omit.',
        control: solvedInput,
      }),
      buildField({
        id: 'cp-contests',
        label: 'Contests Participated',
        hint: 'Example: 200+. Leave blank to omit.',
        control: contestsInput,
      }),
    ]),
    judgesEditor.node,
  ]);

  // ---- Platforms List & Inline Editor ----
  const platformsListNode = el('div', { class: 'item-list' });
  const platformEditorSlot = el('div', {});

  function closePlatformEditor() {
    editingPlatformIndex = null;
    activePlatformDraft = null;
    platformEditorSlot.replaceChildren();
    renderPlatforms();
  }

  function openPlatformEditor(index) {
    editingPlatformIndex = index;
    const source =
      index >= 0
        ? platforms[index]
        : {
            name: '',
            handle: null,
            url: null,
            title: null,
            maxRating: null,
            currentRating: null,
          };

    const nameInput = el('input', {
      type: 'text',
      id: 'cp-platform-name',
      class: 'field__control',
      required: true,
      placeholder: 'Codeforces',
      value: source.name || '',
    });

    const handleInput = el('input', {
      type: 'text',
      id: 'cp-platform-handle',
      class: 'field__control',
      placeholder: '_EmonX_',
      value: source.handle || '',
    });

    const urlInput = el('input', {
      type: 'url',
      id: 'cp-platform-url',
      class: 'field__control',
      placeholder: 'https://codeforces.com/profile/...',
      value: source.url || '',
    });

    const titleInput = el('input', {
      type: 'text',
      id: 'cp-platform-title',
      class: 'field__control',
      placeholder: 'Specialist / 3 Star',
      value: source.title || '',
      'aria-describedby': 'cp-platform-title-hint',
    });

    const maxRatingInput = el('input', {
      type: 'number',
      id: 'cp-platform-max-rating',
      class: 'field__control',
      min: '0',
      step: '1',
      placeholder: 'Leave blank if unstated',
      value: source.maxRating !== null && source.maxRating !== undefined ? String(source.maxRating) : '',
    });

    const currentRatingInput = el('input', {
      type: 'number',
      id: 'cp-platform-current-rating',
      class: 'field__control',
      min: '0',
      step: '1',
      placeholder: 'Leave blank if unstated',
      value: source.currentRating !== null && source.currentRating !== undefined ? String(source.currentRating) : '',
    });

    const applyDraft = () => {
      const nameVal = nameInput.value.trim();
      const validName = hasValue(nameVal);
      nameInput.classList.toggle('user-invalid-fallback', !validName);
      nameInput.setAttribute('aria-invalid', validName ? 'false' : 'true');
      if (!validName) {
        nameInput.focus();
        ctx.notify('error', 'Platform name is required.');
        return false;
      }

      const rawUrl = urlInput.value.trim();
      const validUrl = !rawUrl || (urlInput.checkValidity() && Boolean(safeUrl(rawUrl)));
      urlInput.classList.toggle('user-invalid-fallback', !validUrl);
      urlInput.setAttribute('aria-invalid', validUrl ? 'false' : 'true');
      if (!validUrl) {
        urlInput.focus();
        ctx.notify('error', 'Please enter a valid profile URL or leave it blank.');
        return false;
      }

      const maxParsed = parseNullableRating(maxRatingInput.value);
      maxRatingInput.classList.toggle('user-invalid-fallback', !maxParsed.ok);
      maxRatingInput.setAttribute('aria-invalid', maxParsed.ok ? 'false' : 'true');
      if (!maxParsed.ok) {
        maxRatingInput.focus();
        ctx.notify('error', 'Max rating must be a non-negative number or blank.');
        return false;
      }

      const currentParsed = parseNullableRating(currentRatingInput.value);
      currentRatingInput.classList.toggle('user-invalid-fallback', !currentParsed.ok);
      currentRatingInput.setAttribute('aria-invalid', currentParsed.ok ? 'false' : 'true');
      if (!currentParsed.ok) {
        currentRatingInput.focus();
        ctx.notify('error', 'Current rating must be a non-negative number or blank.');
        return false;
      }

      const nextItem = {
        ...(index >= 0 ? platforms[index] : {}),
        name: nameVal,
        handle: toNullableString(handleInput.value),
        url: rawUrl ? safeUrl(rawUrl) : null,
        title: toNullableString(titleInput.value),
        maxRating: maxParsed.value,
        currentRating: currentParsed.value,
      };

      if (index >= 0) platforms[index] = nextItem;
      else platforms.push(nextItem);

      markDirty();
      closePlatformEditor();
      return true;
    };

    activePlatformDraft = { applyDraft };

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
            text: index >= 0 ? `Edit Platform: ${source.name || 'Untitled'}` : 'Add Platform Profile',
          }),
        ]),
        el('div', { class: 'field-row' }, [
          buildField({
            id: 'cp-platform-name',
            label: 'Platform Name',
            required: true,
            error: 'Platform name is required.',
            control: nameInput,
          }),
          buildField({
            id: 'cp-platform-handle',
            label: 'Handle',
            hint: 'Username without a leading @ symbol.',
            control: handleInput,
          }),
        ]),
        el('div', { class: 'field-row' }, [
          buildField({
            id: 'cp-platform-url',
            label: 'Profile URL',
            error: 'Enter a valid http(s) URL.',
            control: urlInput,
          }),
          buildField({
            id: 'cp-platform-title',
            label: 'Rank / Title',
            hint: 'Optional (for example, Specialist or 3 Star). Blank saves as null.',
            control: titleInput,
          }),
        ]),
        el('div', { class: 'field-row' }, [
          buildField({
            id: 'cp-platform-max-rating',
            label: 'Max Rating',
            hint: 'Optional numeric rating. Blank saves as null.',
            control: maxRatingInput,
          }),
          buildField({
            id: 'cp-platform-current-rating',
            label: 'Current Rating',
            hint: 'Optional numeric rating. Blank saves as null.',
            control: currentRatingInput,
          }),
        ]),
        el('div', { class: 'admin-toolbar' }, [
          el('span', { class: 'field__hint', text: 'Apply platform changes, then save to commit.' }),
          el('div', { class: 'item-row__actions' }, [
            el('button', { type: 'button', class: 'btn btn--ghost btn--sm', onClick: closePlatformEditor }, 'Cancel'),
            el(
              'button',
              { type: 'submit', class: 'btn btn--outline btn--sm' },
              index >= 0 ? 'Apply Platform' : 'Add Platform',
            ),
          ]),
        ]),
      ],
    );

    platformEditorSlot.replaceChildren(formCard);
    renderPlatforms();
    nameInput.focus();
  }

  function renderPlatforms() {
    if (!platforms.length) {
      platformsListNode.replaceChildren(
        el('p', { class: 'field__hint', text: 'No online judge profiles added yet.' }),
      );
      return;
    }

    platformsListNode.replaceChildren(
      ...platforms.map((platform, idx) => {
        const metaParts = [];
        if (hasValue(platform.handle)) metaParts.push(`@${platform.handle}`);
        if (hasValue(platform.title)) metaParts.push(platform.title);
        if (hasValue(platform.maxRating)) metaParts.push(`Max: ${platform.maxRating}`);
        if (hasValue(platform.currentRating)) metaParts.push(`Current: ${platform.currentRating}`);

        return el('div', { class: 'item-row' }, [
          el('div', { class: 'item-row__main' }, [
            el('div', { class: 'item-row__title', text: platform.name || 'Untitled Platform' }),
            el('div', {
              class: 'item-row__meta',
              text: metaParts.join(' · ') || platform.url || 'No handle or rating specified',
            }),
          ]),
          el('div', { class: 'item-row__actions' }, [
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--sm',
                disabled: idx === 0 || editingPlatformIndex !== null,
                'aria-label': `Move ${platform.name} up`,
                onClick: () => {
                  [platforms[idx - 1], platforms[idx]] = [platforms[idx], platforms[idx - 1]];
                  markDirty();
                  renderPlatforms();
                },
              },
              'Up',
            ),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--sm',
                disabled: idx === platforms.length - 1 || editingPlatformIndex !== null,
                'aria-label': `Move ${platform.name} down`,
                onClick: () => {
                  [platforms[idx + 1], platforms[idx]] = [platforms[idx], platforms[idx + 1]];
                  markDirty();
                  renderPlatforms();
                },
              },
              'Down',
            ),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--outline btn--sm',
                onClick: () => openPlatformEditor(idx),
              },
              'Edit',
            ),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--danger btn--sm',
                onClick: () => {
                  if (editingPlatformIndex === idx) closePlatformEditor();
                  platforms.splice(idx, 1);
                  if (editingPlatformIndex !== null && editingPlatformIndex > idx) editingPlatformIndex -= 1;
                  markDirty();
                  renderPlatforms();
                },
              },
              'Delete',
            ),
          ]),
        ]);
      }),
    );
  }

  renderPlatforms();

  const platformsCard = el('section', { class: 'admin-card' }, [
    el('div', { class: 'admin-card__head' }, [
      el('h2', { class: 'admin-card__title', text: 'Online Judge Profiles' }),
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn--outline btn--sm',
          onClick: () => openPlatformEditor(-1),
        },
        'Add Platform',
      ),
    ]),
    platformsListNode,
  ]);

  // ---- Achievements List & Inline Editor ----
  const achievementsListNode = el('div', { class: 'item-list' });
  const achievementEditorSlot = el('div', {});

  function closeAchievementEditor() {
    editingAchievementIndex = null;
    activeAchievementDraft = null;
    achievementEditorSlot.replaceChildren();
    renderAchievements();
  }

  function openAchievementEditor(index) {
    editingAchievementIndex = index;
    const source =
      index >= 0
        ? achievements[index]
        : {
            title: '',
            detail: null,
            year: null,
          };

    const titleInput = el('input', {
      type: 'text',
      id: 'cp-achievement-title',
      class: 'field__control',
      required: true,
      placeholder: 'ICPC Asia Dhaka Regional Preliminary',
      value: source.title || '',
    });

    const yearInput = el('input', {
      type: 'text',
      id: 'cp-achievement-year',
      class: 'field__control',
      placeholder: '2024, 2025',
      value: source.year || '',
      'aria-describedby': 'cp-achievement-year-hint',
    });

    const detailInput = el('textarea', {
      id: 'cp-achievement-detail',
      class: 'field__control',
      rows: '2',
    });
    detailInput.value = source.detail || '';

    const applyDraft = () => {
      const titleVal = titleInput.value.trim();
      const validTitle = hasValue(titleVal);
      titleInput.classList.toggle('user-invalid-fallback', !validTitle);
      titleInput.setAttribute('aria-invalid', validTitle ? 'false' : 'true');
      if (!validTitle) {
        titleInput.focus();
        ctx.notify('error', 'Achievement title is required.');
        return false;
      }

      const nextAchievement = {
        ...(index >= 0 ? achievements[index] : {}),
        title: titleVal,
        detail: toNullableString(detailInput.value),
        year: toNullableString(yearInput.value),
      };

      if (index >= 0) achievements[index] = nextAchievement;
      else achievements.push(nextAchievement);

      markDirty();
      closeAchievementEditor();
      return true;
    };

    activeAchievementDraft = { applyDraft };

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
            text: index >= 0 ? `Edit Achievement: ${source.title || 'Untitled'}` : 'Add Contest Achievement',
          }),
        ]),
        el('div', { class: 'field-row' }, [
          buildField({
            id: 'cp-achievement-title',
            label: 'Contest / Achievement Title',
            required: true,
            error: 'Achievement title is required.',
            control: titleInput,
          }),
          buildField({
            id: 'cp-achievement-year',
            label: 'Year(s)',
            hint: 'Optional (for example, 2024, 2025). Blank saves as null.',
            control: yearInput,
          }),
        ]),
        buildField({
          id: 'cp-achievement-detail',
          label: 'Details',
          hint: 'Concise factual summary of placement or participation.',
          control: detailInput,
        }),
        el('div', { class: 'admin-toolbar' }, [
          el('span', { class: 'field__hint', text: 'Apply achievement changes, then save to commit.' }),
          el('div', { class: 'item-row__actions' }, [
            el(
              'button',
              { type: 'button', class: 'btn btn--ghost btn--sm', onClick: closeAchievementEditor },
              'Cancel',
            ),
            el(
              'button',
              { type: 'submit', class: 'btn btn--outline btn--sm' },
              index >= 0 ? 'Apply Achievement' : 'Add Achievement',
            ),
          ]),
        ]),
      ],
    );

    achievementEditorSlot.replaceChildren(formCard);
    renderAchievements();
    titleInput.focus();
  }

  function renderAchievements() {
    if (!achievements.length) {
      achievementsListNode.replaceChildren(
        el('p', { class: 'field__hint', text: 'No contest highlights added yet.' }),
      );
      return;
    }

    achievementsListNode.replaceChildren(
      ...achievements.map((item, idx) => {
        const metaParts = [item.year, item.detail].filter(hasValue);
        return el('div', { class: 'item-row' }, [
          el('div', { class: 'item-row__main' }, [
            el('div', { class: 'item-row__title', text: item.title || 'Untitled Achievement' }),
            el('div', { class: 'item-row__meta', text: metaParts.join(' · ') || 'No year or detail specified' }),
          ]),
          el('div', { class: 'item-row__actions' }, [
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--sm',
                disabled: idx === 0 || editingAchievementIndex !== null,
                'aria-label': `Move ${item.title} up`,
                onClick: () => {
                  [achievements[idx - 1], achievements[idx]] = [achievements[idx], achievements[idx - 1]];
                  markDirty();
                  renderAchievements();
                },
              },
              'Up',
            ),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--sm',
                disabled: idx === achievements.length - 1 || editingAchievementIndex !== null,
                'aria-label': `Move ${item.title} down`,
                onClick: () => {
                  [achievements[idx + 1], achievements[idx]] = [achievements[idx], achievements[idx + 1]];
                  markDirty();
                  renderAchievements();
                },
              },
              'Down',
            ),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--outline btn--sm',
                onClick: () => openAchievementEditor(idx),
              },
              'Edit',
            ),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--danger btn--sm',
                onClick: () => {
                  if (editingAchievementIndex === idx) closeAchievementEditor();
                  achievements.splice(idx, 1);
                  if (editingAchievementIndex !== null && editingAchievementIndex > idx) editingAchievementIndex -= 1;
                  markDirty();
                  renderAchievements();
                },
              },
              'Delete',
            ),
          ]),
        ]);
      }),
    );
  }

  renderAchievements();

  const achievementsCard = el('section', { class: 'admin-card' }, [
    el('div', { class: 'admin-card__head' }, [
      el('h2', { class: 'admin-card__title', text: 'Contest Highlights' }),
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn--outline btn--sm',
          onClick: () => openAchievementEditor(-1),
        },
        'Add Achievement',
      ),
    ]),
    achievementsListNode,
  ]);

  // ---- Save Button ----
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

        if (activePlatformDraft && !activePlatformDraft.applyDraft()) return;
        if (activeAchievementDraft && !activeAchievementDraft.applyDraft()) return;
        judgesEditor.flushInput();

        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';

        try {
          const payload = {
            ...rawCp,
            intro: toNullableString(introInput.value),
            summary: {
              ...(rawCp.summary || {}),
              problemsSolved: toNullableString(solvedInput.value),
              contests: toNullableString(contestsInput.value),
            },
            platforms: platforms.map((p) => ({
              ...p,
              name: p.name.trim(),
              handle: toNullableString(p.handle),
              url: toNullableString(p.url),
              title: toNullableString(p.title),
              maxRating: Number.isFinite(p.maxRating) ? p.maxRating : null,
              currentRating: Number.isFinite(p.currentRating) ? p.currentRating : null,
            })),
            achievements: achievements.map((a) => ({
              ...a,
              title: a.title.trim(),
              detail: toNullableString(a.detail),
              year: toNullableString(a.year),
            })),
            judges: judgesEditor.getValues(),
          };

          const newSha = await ctx.saveJson(
            'data/cp.json',
            payload,
            'Update competitive programming stats',
            currentSha,
          );
          if (typeof newSha === 'string' && newSha) currentSha = newSha;
          else if (newSha?.sha) currentSha = newSha.sha;

          rawCp = payload;
          dirty = false;
          statusNote.textContent = 'Competitive programming stats saved to repository.';
        } catch (error) {
          ctx.notify('error', error?.message || 'Failed to save competitive programming stats.');
        } finally {
          saveBtn.disabled = Boolean(ctx.readOnly);
          saveBtn.textContent = 'Save Competitive Programming';
        }
      },
    },
    'Save Competitive Programming',
  );

  const toolbar = el('div', { class: 'admin-toolbar' }, [statusNote, saveBtn]);

  container.replaceChildren(
    toolbar,
    overviewCard,
    platformsCard,
    platformEditorSlot,
    achievementsCard,
    achievementEditorSlot,
  );
}
