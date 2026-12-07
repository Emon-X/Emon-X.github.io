/**
 * admin/editors/profile.js — editor for data/profile.json and the
 * Formspree contact endpoint in data/config.json.
 */
import { el, hasValue, safeUrl } from '../../assets/js/utils.js';
import { compressImage } from '../image.js';

const SOCIAL_ICONS = [
  { value: 'github', label: 'GitHub' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'mail', label: 'Email' },
  { value: 'external', label: 'External Link' },
];

let uidCounter = 0;
const nextUid = (prefix) => `${prefix}-${++uidCounter}`;

function toNullableString(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function resolvePreviewSrc(src) {
  const clean = safeUrl(src);
  if (!clean) return null;
  if (/^(https?:|data:|blob:|\/|\.\.\/)/i.test(clean)) return clean;
  return `../${clean.replace(/^\.\//, '')}`;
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

function createTagEditor({ id, label, hint, initialTags = [], placeholder = 'Type an item and press Enter', onChange }) {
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
    const candidate = input.value.trim();
    if (!candidate) return;
    if (!tags.includes(candidate)) {
      tags.push(candidate);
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

  const wrapper = el('div', { class: 'field' }, [
    el('label', { class: 'field__label', for: id, text: label }),
    hint ? el('span', { id: `${id}-hint`, class: 'field__hint', text: hint }) : null,
    el('div', { class: 'tag-editor' }, [
      listNode,
      el('div', { class: 'tag-editor__input-row' }, [input, addBtn]),
    ]),
  ]);

  return {
    node: wrapper,
    getValues: () => [...tags],
  };
}

export async function mountProfileEditor(container, ctx) {
  container.replaceChildren(
    el('div', { class: 'admin-card' }, [
      el('p', { class: 'field__hint', text: 'Loading profile and contact configuration...' }),
    ]),
  );

  let profileData;
  let profileSha;
  let configData;
  let configSha;

  try {
    const [profileRes, configRes] = await Promise.all([
      ctx.loadJson('data/profile.json'),
      ctx.loadJson('data/config.json'),
    ]);
    profileData = profileRes.data || {};
    profileSha = profileRes.sha;
    configData = configRes.data || {};
    configSha = configRes.sha;
  } catch (error) {
    const message = error?.message || 'Could not load profile data.';
    ctx.notify('error', message);
    container.replaceChildren(
      el('div', { class: 'admin-card' }, [
        el('div', { class: 'admin-card__head' }, [
          el('h2', { class: 'admin-card__title', text: 'Profile Editor' }),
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
              onClick: () => mountProfileEditor(container, ctx),
            },
            'Retry',
          ),
        ),
      ]),
    );
    return;
  }

  let dirty = false;
  let pendingImage = null;
  let photoWidth = Number.isFinite(profileData.photo?.width) ? profileData.photo.width : null;
  let photoHeight = Number.isFinite(profileData.photo?.height) ? profileData.photo.height : null;

  const statusNote = el('span', {
    class: 'field__hint',
    text: ctx.readOnly
      ? 'Read-only preview mode. Connect a GitHub token to save changes.'
      : 'All changes are saved directly to data/profile.json.',
  });

  const markDirty = () => {
    if (!dirty && !ctx.readOnly) {
      dirty = true;
      statusNote.textContent = 'Unsaved profile changes.';
    }
  };

  // ---- Identity & Hero controls ----
  const nameInput = el('input', {
    type: 'text',
    id: 'profile-name',
    class: 'field__control',
    required: true,
    value: profileData.name || '',
    onInput: markDirty,
  });

  const nameHighlightInput = el('input', {
    type: 'text',
    id: 'profile-name-highlight',
    class: 'field__control',
    value: profileData.nameHighlight || '',
    'aria-describedby': 'profile-name-highlight-hint',
    onInput: markDirty,
  });

  const shortNameInput = el('input', {
    type: 'text',
    id: 'profile-short-name',
    class: 'field__control',
    value: profileData.shortName || '',
    'aria-describedby': 'profile-short-name-hint',
    onInput: markDirty,
  });

  const roleInput = el('input', {
    type: 'text',
    id: 'profile-role',
    class: 'field__control',
    required: true,
    value: profileData.role || '',
    onInput: markDirty,
  });

  const rolesEditor = createTagEditor({
    id: 'profile-roles-input',
    label: 'Hero Roles',
    hint: 'Displayed in the eyebrow line above your full name.',
    initialTags: profileData.roles || [],
    placeholder: 'Add a role title and press Enter',
    onChange: markDirty,
  });

  const taglineInput = el('textarea', {
    id: 'profile-tagline',
    class: 'field__control',
    rows: '3',
    onInput: markDirty,
  });
  taglineInput.value = profileData.tagline || '';

  const locationInput = el('input', {
    type: 'text',
    id: 'profile-location',
    class: 'field__control',
    value: profileData.location || '',
    onInput: markDirty,
  });

  const cvInput = el('input', {
    type: 'text',
    id: 'profile-cv',
    class: 'field__control',
    value: profileData.cv || '',
    'aria-describedby': 'profile-cv-hint',
    onInput: markDirty,
  });

  const identityCard = el('section', { class: 'admin-card' }, [
    el('div', { class: 'admin-card__head' }, [
      el('h2', { class: 'admin-card__title', text: 'Identity and Hero' }),
    ]),
    el('div', { class: 'field-row' }, [
      buildField({
        id: 'profile-name',
        label: 'Full Name',
        required: true,
        error: 'Full name is required.',
        control: nameInput,
      }),
      buildField({
        id: 'profile-role',
        label: 'Primary Role',
        required: true,
        error: 'Primary role is required.',
        control: roleInput,
      }),
    ]),
    el('div', { class: 'field-row' }, [
      buildField({
        id: 'profile-name-highlight',
        label: 'Highlighted Name Part',
        hint: 'Portion of your full name rendered in accent color.',
        control: nameHighlightInput,
      }),
      buildField({
        id: 'profile-short-name',
        label: 'Short Name',
        hint: 'Compact name used in the navigation bar brand.',
        control: shortNameInput,
      }),
    ]),
    rolesEditor.node,
    buildField({
      id: 'profile-tagline',
      label: 'Tagline',
      control: taglineInput,
    }),
    el('div', { class: 'field-row' }, [
      buildField({
        id: 'profile-location',
        label: 'Location',
        control: locationInput,
      }),
      buildField({
        id: 'profile-cv',
        label: 'Resume PDF Path',
        hint: 'Repository-relative path, for example assets/cv/Emon_resume.pdf.',
        control: cvInput,
      }),
    ]),
  ]);

  // ---- Portrait section ----
  const photoSrcInput = el('input', {
    type: 'text',
    id: 'profile-photo-src',
    class: 'field__control',
    value: profileData.photo?.src || '',
    'aria-describedby': 'profile-photo-src-hint',
    onInput: () => {
      markDirty();
      if (!pendingImage) updatePhotoPreview();
    },
  });

  const photoAltInput = el('input', {
    type: 'text',
    id: 'profile-photo-alt',
    class: 'field__control',
    value: profileData.photo?.alt || '',
    'aria-describedby': 'profile-photo-alt-hint',
    onInput: markDirty,
  });

  const previewStage = el('div', { class: 'item-row' });
  const photoStatus = el('span', { class: 'field__hint' });

  const photoFileInput = el('input', {
    type: 'file',
    id: 'profile-photo-file',
    class: 'field__control',
    accept: 'image/*',
    'aria-describedby': 'profile-photo-file-hint',
  });

  function updatePhotoPreview() {
    if (pendingImage) {
      const mime = pendingImage.mime || `image/${pendingImage.ext === 'jpg' ? 'jpeg' : pendingImage.ext}`;
      const previewUrl = pendingImage.dataUrl || `data:${mime};base64,${pendingImage.base64}`;
      const imgNode = el('img', {
        src: previewUrl,
        alt: photoAltInput.value.trim() || 'Staged portrait preview',
        width: '96',
        height: '96',
        style: 'width: 6rem; height: 6rem; object-fit: cover; border-radius: 0.5rem;',
      });
      const discardBtn = el(
        'button',
        {
          type: 'button',
          class: 'btn btn--ghost btn--sm',
          onClick: () => {
            pendingImage = null;
            photoFileInput.value = '';
            photoStatus.textContent = '';
            updatePhotoPreview();
          },
        },
        'Discard Upload',
      );
      previewStage.replaceChildren(
        imgNode,
        el('div', { class: 'item-row__main' }, [
          el('div', {
            class: 'item-row__title',
            text: `Staged upload: assets/img/profile.${pendingImage.ext}`,
          }),
          el('div', {
            class: 'item-row__meta',
            text: `${pendingImage.width} × ${pendingImage.height} px · Will be uploaded when you save Profile.`,
          }),
        ]),
        el('div', { class: 'item-row__actions' }, [discardBtn]),
      );
      return;
    }

    const resolved = resolvePreviewSrc(photoSrcInput.value);
    if (resolved) {
      const dims = photoWidth && photoHeight ? `${photoWidth} × ${photoHeight} px` : 'Current repository image';
      previewStage.replaceChildren(
        el('img', {
          src: resolved,
          alt: photoAltInput.value.trim() || nameInput.value.trim() || 'Current portrait',
          width: '96',
          height: '96',
          style: 'width: 6rem; height: 6rem; object-fit: cover; border-radius: 0.5rem;',
        }),
        el('div', { class: 'item-row__main' }, [
          el('div', { class: 'item-row__title', text: photoSrcInput.value.trim() }),
          el('div', { class: 'item-row__meta', text: dims }),
        ]),
      );
    } else {
      previewStage.replaceChildren(
        el('div', { class: 'item-row__main' }, [
          el('div', { class: 'item-row__title', text: 'No portrait configured' }),
          el('div', { class: 'item-row__meta', text: 'Upload an image or specify an existing repository path.' }),
        ]),
      );
    }
  }

  photoFileInput.addEventListener('change', async () => {
    const file = photoFileInput.files?.[0];
    if (!file) return;
    photoStatus.textContent = 'Compressing portrait image...';
    try {
      const compressed = await compressImage(file, { maxDimension: 800, quality: 0.82 });
      pendingImage = compressed;
      photoStatus.textContent = `Compressed to ${compressed.width} × ${compressed.height} px (${compressed.ext.toUpperCase()}).`;
      markDirty();
      updatePhotoPreview();
    } catch (error) {
      pendingImage = null;
      photoFileInput.value = '';
      const msg = error?.message || 'Could not process the selected image.';
      photoStatus.textContent = msg;
      ctx.notify('error', msg);
    }
  });

  updatePhotoPreview();

  const portraitCard = el('section', { class: 'admin-card' }, [
    el('div', { class: 'admin-card__head' }, [
      el('h2', { class: 'admin-card__title', text: 'Portrait' }),
    ]),
    previewStage,
    buildField({
      id: 'profile-photo-file',
      label: 'Upload New Portrait',
      hint: 'Optional. Resized up to 800 px and compressed before committing to assets/img/.',
      control: photoFileInput,
    }),
    photoStatus,
    el('div', { class: 'field-row' }, [
      buildField({
        id: 'profile-photo-src',
        label: 'Portrait Image Path',
        hint: 'Updated automatically when uploading a new file.',
        control: photoSrcInput,
      }),
      buildField({
        id: 'profile-photo-alt',
        label: 'Portrait Alt Text',
        hint: 'Accessible description for screen readers.',
        control: photoAltInput,
      }),
    ]),
  ]);

  // ---- About paragraphs + highlights ----
  const aboutItems = (Array.isArray(profileData.about) ? profileData.about : []).map((text) => ({
    uid: nextUid('about-p'),
    text: String(text ?? ''),
  }));

  const aboutListNode = el('div', { class: 'item-list' });

  function renderAboutList() {
    if (!aboutItems.length) {
      aboutListNode.replaceChildren(
        el('p', { class: 'field__hint', text: 'No biography paragraphs yet. Add a paragraph below.' }),
      );
      return;
    }

    aboutListNode.replaceChildren(
      ...aboutItems.map((entry, index) => {
        const textareaId = `profile-${entry.uid}`;
        const textarea = el('textarea', {
          id: textareaId,
          class: 'field__control',
          rows: '3',
          onInput: () => {
            entry.text = textarea.value;
            markDirty();
          },
        });
        textarea.value = entry.text;

        return el('div', { class: 'item-row' }, [
          el('div', { class: 'item-row__main' }, [
            buildField({
              id: textareaId,
              label: `Paragraph ${index + 1}`,
              control: textarea,
            }),
          ]),
          el('div', { class: 'item-row__actions' }, [
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--sm',
                disabled: index === 0,
                'aria-label': `Move paragraph ${index + 1} up`,
                onClick: () => {
                  [aboutItems[index - 1], aboutItems[index]] = [aboutItems[index], aboutItems[index - 1]];
                  markDirty();
                  renderAboutList();
                },
              },
              'Up',
            ),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--sm',
                disabled: index === aboutItems.length - 1,
                'aria-label': `Move paragraph ${index + 1} down`,
                onClick: () => {
                  [aboutItems[index + 1], aboutItems[index]] = [aboutItems[index], aboutItems[index + 1]];
                  markDirty();
                  renderAboutList();
                },
              },
              'Down',
            ),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--danger btn--sm',
                'aria-label': `Delete paragraph ${index + 1}`,
                onClick: () => {
                  aboutItems.splice(index, 1);
                  markDirty();
                  renderAboutList();
                },
              },
              'Delete',
            ),
          ]),
        ]);
      }),
    );
  }

  renderAboutList();

  const addParagraphBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm',
      onClick: () => {
        const entry = { uid: nextUid('about-p'), text: '' };
        aboutItems.push(entry);
        markDirty();
        renderAboutList();
        document.getElementById(`profile-${entry.uid}`)?.focus();
      },
    },
    'Add Paragraph',
  );

  const highlightsEditor = createTagEditor({
    id: 'profile-highlights-input',
    label: 'Focus Area Highlights',
    hint: 'Displayed as topic chips below your biography.',
    initialTags: profileData.highlights || [],
    placeholder: 'Add a focus area and press Enter',
    onChange: markDirty,
  });

  const aboutCard = el('section', { class: 'admin-card' }, [
    el('div', { class: 'admin-card__head' }, [
      el('h2', { class: 'admin-card__title', text: 'About Section' }),
      addParagraphBtn,
    ]),
    aboutListNode,
    highlightsEditor.node,
  ]);

  // ---- Contact & Social ----
  const contactEmailInput = el('input', {
    type: 'email',
    id: 'profile-contact-email',
    class: 'field__control',
    required: true,
    autocomplete: 'email',
    value: profileData.contact?.email || '',
    onInput: markDirty,
  });

  const contactPhoneInput = el('input', {
    type: 'tel',
    id: 'profile-contact-phone',
    class: 'field__control',
    autocomplete: 'tel',
    value: profileData.contact?.phone || '',
    onInput: markDirty,
  });

  const showPhoneCheckbox = el('input', {
    type: 'checkbox',
    id: 'profile-show-phone',
    checked: Boolean(profileData.contact?.showPhone),
    onChange: markDirty,
  });

  const socialItems = (Array.isArray(profileData.social) ? profileData.social : []).map((link) => ({
    uid: nextUid('social'),
    raw: { ...link },
    label: String(link?.label ?? ''),
    url: String(link?.url ?? ''),
    icon: String(link?.icon || 'external'),
  }));

  const socialListNode = el('div', { class: 'item-list' });

  function renderSocialList() {
    if (!socialItems.length) {
      socialListNode.replaceChildren(
        el('p', { class: 'field__hint', text: 'No social or profile links added.' }),
      );
      return;
    }

    socialListNode.replaceChildren(
      ...socialItems.map((entry, index) => {
        const labelId = `profile-${entry.uid}-label`;
        const urlId = `profile-${entry.uid}-url`;
        const iconId = `profile-${entry.uid}-icon`;

        const labelCtrl = el('input', {
          type: 'text',
          id: labelId,
          class: 'field__control',
          placeholder: 'GitHub',
          value: entry.label,
          onInput: () => {
            entry.label = labelCtrl.value;
            markDirty();
          },
        });

        const urlCtrl = el('input', {
          type: 'url',
          id: urlId,
          class: 'field__control',
          placeholder: 'https://github.com/...',
          value: entry.url,
          onInput: () => {
            entry.url = urlCtrl.value;
            markDirty();
          },
        });

        const iconOptions = SOCIAL_ICONS.some((opt) => opt.value === entry.icon)
          ? SOCIAL_ICONS
          : [...SOCIAL_ICONS, { value: entry.icon, label: entry.icon }];

        const iconCtrl = el(
          'select',
          {
            id: iconId,
            class: 'field__control',
            onChange: () => {
              entry.icon = iconCtrl.value;
              markDirty();
            },
          },
          iconOptions.map((opt) =>
            el('option', {
              value: opt.value,
              selected: opt.value === entry.icon,
              text: opt.label,
            }),
          ),
        );

        return el('div', { class: 'item-row' }, [
          el('div', { class: 'item-row__main' }, [
            el('div', { class: 'field-row' }, [
              buildField({ id: labelId, label: 'Label', control: labelCtrl }),
              buildField({ id: urlId, label: 'URL', control: urlCtrl }),
              buildField({ id: iconId, label: 'Icon', control: iconCtrl }),
            ]),
          ]),
          el('div', { class: 'item-row__actions' }, [
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--sm',
                disabled: index === 0,
                'aria-label': `Move social link ${index + 1} up`,
                onClick: () => {
                  [socialItems[index - 1], socialItems[index]] = [socialItems[index], socialItems[index - 1]];
                  markDirty();
                  renderSocialList();
                },
              },
              'Up',
            ),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--ghost btn--sm',
                disabled: index === socialItems.length - 1,
                'aria-label': `Move social link ${index + 1} down`,
                onClick: () => {
                  [socialItems[index + 1], socialItems[index]] = [socialItems[index], socialItems[index + 1]];
                  markDirty();
                  renderSocialList();
                },
              },
              'Down',
            ),
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn--danger btn--sm',
                'aria-label': `Delete social link ${index + 1}`,
                onClick: () => {
                  socialItems.splice(index, 1);
                  markDirty();
                  renderSocialList();
                },
              },
              'Delete',
            ),
          ]),
        ]);
      }),
    );
  }

  renderSocialList();

  const addSocialBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--outline btn--sm',
      onClick: () => {
        const entry = {
          uid: nextUid('social'),
          raw: {},
          label: '',
          url: '',
          icon: 'external',
        };
        socialItems.push(entry);
        markDirty();
        renderSocialList();
        document.getElementById(`profile-${entry.uid}-label`)?.focus();
      },
    },
    'Add Social Link',
  );

  const contactCard = el('section', { class: 'admin-card' }, [
    el('div', { class: 'admin-card__head' }, [
      el('h2', { class: 'admin-card__title', text: 'Contact and Social Links' }),
      addSocialBtn,
    ]),
    el('div', { class: 'field-row' }, [
      buildField({
        id: 'profile-contact-email',
        label: 'Email Address',
        required: true,
        error: 'Please enter a valid email address.',
        control: contactEmailInput,
      }),
      buildField({
        id: 'profile-contact-phone',
        label: 'Phone Number',
        control: contactPhoneInput,
      }),
    ]),
    el('div', { class: 'checkbox-field' }, [
      showPhoneCheckbox,
      el('label', {
        for: 'profile-show-phone',
        text: 'Display phone number publicly in About and Contact sections',
      }),
    ]),
    socialListNode,
  ]);

  // ---- Save Profile Toolbar & Submit ----
  const saveProfileBtn = el(
    'button',
    {
      type: 'submit',
      class: 'btn btn--primary',
      disabled: Boolean(ctx.readOnly),
    },
    'Save Profile',
  );

  const toolbar = el('div', { class: 'admin-toolbar' }, [statusNote, saveProfileBtn]);

  const profileForm = el(
    'form',
    { novalidate: true },
    [toolbar, identityCard, portraitCard, aboutCard, contactCard],
  );

  profileForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (ctx.readOnly) {
      ctx.notify('error', 'Read-only mode: sign in with a GitHub token to save changes.');
      return;
    }

    const requiredControls = [nameInput, roleInput, contactEmailInput];
    for (const ctrl of requiredControls) {
      const valid = ctrl.checkValidity() && hasValue(ctrl.value);
      ctrl.classList.toggle('user-invalid-fallback', !valid);
      ctrl.setAttribute('aria-invalid', valid ? 'false' : 'true');
      if (!valid) {
        ctrl.focus();
        ctx.notify('error', 'Please complete all required profile fields.');
        return;
      }
    }

    const cleanedSocial = [];
    for (const entry of socialItems) {
      const lbl = entry.label.trim();
      const rawUrl = entry.url.trim();
      if (!lbl && !rawUrl) continue;
      if (!lbl || !safeUrl(rawUrl)) {
        ctx.notify('error', 'Each social link must include both a label and a valid URL.');
        document.getElementById(`profile-${entry.uid}-${!lbl ? 'label' : 'url'}`)?.focus();
        return;
      }
      cleanedSocial.push({
        ...entry.raw,
        label: lbl,
        url: safeUrl(rawUrl),
        icon: entry.icon || 'external',
      });
    }

    saveProfileBtn.disabled = true;
    saveProfileBtn.textContent = 'Saving...';

    try {
      let nextPhotoSrc = toNullableString(photoSrcInput.value);
      let nextWidth = photoWidth;
      let nextHeight = photoHeight;

      if (pendingImage) {
        if (!ctx.github) {
          throw new Error('GitHub client is unavailable for binary upload.');
        }
        const targetPath = `assets/img/profile.${pendingImage.ext}`;
        await ctx.github.putBinary(targetPath, pendingImage.base64, 'Update profile photo');
        nextPhotoSrc = targetPath;
        nextWidth = pendingImage.width;
        nextHeight = pendingImage.height;
        photoSrcInput.value = targetPath;
        photoWidth = nextWidth;
        photoHeight = nextHeight;
        pendingImage = null;
        photoFileInput.value = '';
        photoStatus.textContent = '';
        updatePhotoPreview();
      }

      const nextPhotoAlt = toNullableString(photoAltInput.value);
      const nextPhoto =
        nextPhotoSrc || nextPhotoAlt || profileData.photo
          ? {
              ...(profileData.photo || {}),
              src: nextPhotoSrc,
              alt: nextPhotoAlt,
              width: nextPhotoSrc ? nextWidth : null,
              height: nextPhotoSrc ? nextHeight : null,
            }
          : null;

      const nextProfile = {
        ...profileData,
        name: nameInput.value.trim(),
        nameHighlight: toNullableString(nameHighlightInput.value),
        shortName: toNullableString(shortNameInput.value),
        role: roleInput.value.trim(),
        roles: rolesEditor.getValues(),
        tagline: toNullableString(taglineInput.value),
        location: toNullableString(locationInput.value),
        photo: nextPhoto,
        cv: toNullableString(cvInput.value),
        about: aboutItems.map((item) => item.text.trim()).filter(Boolean),
        highlights: highlightsEditor.getValues(),
        contact: {
          ...(profileData.contact || {}),
          email: contactEmailInput.value.trim(),
          phone: toNullableString(contactPhoneInput.value),
          showPhone: Boolean(showPhoneCheckbox.checked),
        },
        social: cleanedSocial,
      };

      const updatedSha = await ctx.saveJson(
        'data/profile.json',
        nextProfile,
        'Update profile data',
        profileSha,
      );
      if (typeof updatedSha === 'string' && updatedSha) profileSha = updatedSha;
      else if (updatedSha?.sha) profileSha = updatedSha.sha;

      profileData = nextProfile;
      dirty = false;
      statusNote.textContent = 'Profile saved to repository.';
    } catch (error) {
      ctx.notify('error', error?.message || 'Failed to save profile.');
    } finally {
      saveProfileBtn.disabled = Boolean(ctx.readOnly);
      saveProfileBtn.textContent = 'Save Profile';
    }
  });

  // ---- Separate Card: Contact Form Endpoint (data/config.json -> formspreeEndpoint) ----
  const endpointStatus = el('span', {
    class: 'field__hint',
    text: hasValue(configData.formspreeEndpoint)
      ? 'Direct form submissions are active.'
      : 'Currently using mailto fallback.',
  });

  const endpointInput = el('input', {
    type: 'url',
    id: 'config-formspree-endpoint',
    class: 'field__control',
    placeholder: 'https://formspree.io/f/your-form-id',
    value: configData.formspreeEndpoint || '',
    'aria-describedby': 'config-formspree-endpoint-hint',
    onInput: () => {
      endpointStatus.textContent = 'Unsaved endpoint change.';
    },
  });

  const saveEndpointBtn = el(
    'button',
    {
      type: 'submit',
      class: 'btn btn--primary btn--sm',
      disabled: Boolean(ctx.readOnly),
    },
    'Save Endpoint',
  );

  const clearEndpointBtn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn--ghost btn--sm',
      onClick: () => {
        endpointInput.value = '';
        endpointInput.classList.remove('user-invalid-fallback');
        endpointInput.setAttribute('aria-invalid', 'false');
        endpointStatus.textContent = 'Cleared locally. Click Save Endpoint to apply mailto fallback.';
      },
    },
    'Clear',
  );

  const endpointForm = el(
    'form',
    { class: 'admin-card', novalidate: true },
    [
      el('div', { class: 'admin-card__head' }, [
        el('h2', { class: 'admin-card__title', text: 'Contact Form Endpoint' }),
      ]),
      buildField({
        id: 'config-formspree-endpoint',
        label: 'Formspree Endpoint URL',
        hint: 'Paste your Formspree endpoint URL (https://formspree.io/f/...) or leave blank to use the mailto email client fallback. Stored in data/config.json.',
        error: 'Please enter a valid https:// endpoint URL or leave the field blank.',
        control: endpointInput,
      }),
      el('div', { class: 'admin-toolbar' }, [
        endpointStatus,
        el('div', { class: 'item-row__actions' }, [clearEndpointBtn, saveEndpointBtn]),
      ]),
    ],
  );

  endpointForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (ctx.readOnly) {
      ctx.notify('error', 'Read-only mode: sign in with a GitHub token to save changes.');
      return;
    }

    const raw = endpointInput.value.trim();
    const isValid = raw === '' || (/^https:\/\//i.test(raw) && Boolean(safeUrl(raw)));
    endpointInput.classList.toggle('user-invalid-fallback', !isValid);
    endpointInput.setAttribute('aria-invalid', isValid ? 'false' : 'true');
    if (!isValid) {
      endpointInput.focus();
      ctx.notify('error', 'Endpoint URL must start with https:// or be left blank.');
      return;
    }

    saveEndpointBtn.disabled = true;
    saveEndpointBtn.textContent = 'Saving...';

    try {
      const nextConfig = {
        ...configData,
        formspreeEndpoint: raw,
      };
      const updatedSha = await ctx.saveJson(
        'data/config.json',
        nextConfig,
        'Update contact form endpoint',
        configSha,
      );
      if (typeof updatedSha === 'string' && updatedSha) configSha = updatedSha;
      else if (updatedSha?.sha) configSha = updatedSha.sha;

      configData = nextConfig;
      endpointStatus.textContent = raw
        ? 'Endpoint saved. Direct submissions are active.'
        : 'Endpoint cleared. Contact form now uses mailto fallback.';
    } catch (error) {
      ctx.notify('error', error?.message || 'Failed to update contact endpoint.');
    } finally {
      saveEndpointBtn.disabled = Boolean(ctx.readOnly);
      saveEndpointBtn.textContent = 'Save Endpoint';
    }
  });

  container.replaceChildren(profileForm, endpointForm);
}
