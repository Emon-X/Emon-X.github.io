/**
 * sections/contact.js — static-friendly contact section.
 * Submits via Formspree (or compatible JSON/form POST endpoint) when
 * data/config.json -> formspreeEndpoint is configured, and falls back
 * gracefully to a pre-filled mailto: compose link otherwise.
 *
 * Implements deferred post-interaction validation (:user-invalid + ARIA sync)
 * and polite screen-reader error announcements.
 */
import { el, hasValue, safeUrl, externalProps } from '../utils.js';
import { icon } from '../icons.js';

export function renderContact(container, { profile, config }) {
  const email = profile?.contact?.email?.trim() || '';
  const showPhone = Boolean(profile?.contact?.showPhone && hasValue(profile?.contact?.phone));
  const phone = showPhone ? profile.contact.phone.trim() : '';
  const endpoint = hasValue(config?.formspreeEndpoint) ? safeUrl(config.formspreeEndpoint) : null;

  if (!email && !endpoint) return false;

  const channels = [];
  if (email) {
    const copyBtn = el(
      'button',
      {
        type: 'button',
        class: 'chip',
        'aria-label': 'Copy email address',
        onClick: async () => {
          try {
            await navigator.clipboard.writeText(email);
            copyBtn.textContent = 'Copied';
            setTimeout(() => {
              copyBtn.textContent = 'Copy';
            }, 2000);
          } catch {
            copyBtn.textContent = email;
          }
        },
      },
      'Copy',
    );

    channels.push(
      el('li', { class: 'contact-channel' }, [
        el('span', { class: 'contact-channel__icon', 'aria-hidden': 'true' }, icon('mail')),
        el('div', { class: 'contact-channel__body' }, [
          el('span', { class: 'contact-channel__label', text: 'Email' }),
          el('a', { class: 'contact-channel__value', href: `mailto:${email}`, text: email }),
        ]),
        copyBtn,
      ]),
    );
  }

  if (phone) {
    channels.push(
      el('li', { class: 'contact-channel' }, [
        el('span', { class: 'contact-channel__icon', 'aria-hidden': 'true' }, icon('phone')),
        el('div', { class: 'contact-channel__body' }, [
          el('span', { class: 'contact-channel__label', text: 'Phone' }),
          el('a', { class: 'contact-channel__value', href: `tel:${phone.replace(/\s+/g, '')}`, text: phone }),
        ]),
      ]),
    );
  }

  if (hasValue(profile?.location)) {
    channels.push(
      el('li', { class: 'contact-channel' }, [
        el('span', { class: 'contact-channel__icon', 'aria-hidden': 'true' }, icon('mapPin')),
        el('div', { class: 'contact-channel__body' }, [
          el('span', { class: 'contact-channel__label', text: 'Location' }),
          el('span', { class: 'contact-channel__value', text: profile.location }),
        ]),
      ]),
    );
  }

  const socialLinks = (profile?.social || []).filter((s) => safeUrl(s.url));
  const infoCol = el('div', { class: 'contact-info' }, [
    el('p', {
      class: 'contact-info__lead',
      text: 'If you would like to discuss software engineering opportunities, internships, or technical collaborations, feel free to send a message or reach out directly by email.',
    }),
    channels.length ? el('ul', { class: 'contact-channels', role: 'list' }, channels) : null,
    socialLinks.length
      ? el(
          'ul',
          { class: 'icon-links', role: 'list', 'aria-label': 'External profiles' },
          socialLinks.map((link) =>
            el(
              'li',
              {},
              el(
                'a',
                {
                  class: 'icon-link',
                  href: safeUrl(link.url),
                  'aria-label': link.label,
                  title: link.label,
                  ...externalProps(link.url),
                },
                icon(link.icon),
              ),
            ),
          ),
        )
      : null,
  ]);

  const formCard = buildContactForm({ email, endpoint });

  container.replaceChildren(el('div', { class: 'contact-grid' }, [infoCol, formCard]));
  return true;
}

function buildContactForm({ email, endpoint }) {
  const statusBox = el('div', { class: 'form-status', role: 'status', 'aria-live': 'polite', hidden: true });

  const nameInput = el('input', {
    type: 'text',
    id: 'contact-name',
    name: 'name',
    class: 'field__control',
    autocomplete: 'name',
    required: true,
    minlength: '2',
    maxlength: '120',
    enterkeyhint: 'next',
    'aria-invalid': 'false',
    dataset: { error: 'contact-name-error' },
  });

  const emailInput = el('input', {
    type: 'email',
    id: 'contact-email',
    name: 'email',
    class: 'field__control',
    autocomplete: 'email',
    autocorrect: 'off',
    autocapitalize: 'none',
    spellcheck: 'false',
    required: true,
    maxlength: '160',
    enterkeyhint: 'next',
    'aria-describedby': 'contact-email-hint',
    'aria-invalid': 'false',
    dataset: { error: 'contact-email-error' },
  });

  const subjectInput = el('input', {
    type: 'text',
    id: 'contact-subject',
    name: 'subject',
    class: 'field__control',
    maxlength: '160',
    enterkeyhint: 'next',
    'aria-invalid': 'false',
  });

  const messageInput = el('textarea', {
    id: 'contact-message',
    name: 'message',
    class: 'field__control',
    required: true,
    minlength: '10',
    maxlength: '4000',
    'aria-describedby': 'contact-message-hint',
    'aria-invalid': 'false',
    dataset: { error: 'contact-message-error' },
  });

  // Honeypot anti-spam field hidden from keyboard and assistive technology
  const honeypot = el('div', { class: 'visually-hidden', 'aria-hidden': 'true' }, [
    el('label', { for: 'contact-company', text: 'Company' }),
    el('input', {
      type: 'text',
      id: 'contact-company',
      name: '_gotcha',
      tabindex: '-1',
      autocomplete: 'off',
    }),
  ]);

  const submitBtn = el('button', { type: 'submit', class: 'btn btn--primary' }, [
    el('span', { text: endpoint ? 'Send Message' : 'Send via Email' }),
    icon('send'),
  ]);

  const modeNote = el('p', {
    class: 'form-note',
    text: endpoint
      ? 'Messages are delivered directly. You can also use your email client.'
      : 'Opens your default email client with your message pre-filled.',
  });

  const form = el(
    'form',
    {
      class: 'card contact-form',
      method: 'POST',
      action: endpoint || `mailto:${email}`,
      'aria-labelledby': 'contact-title',
      novalidate: true,
    },
    [
      honeypot,
      buildField({
        id: 'contact-name',
        label: 'Full Name',
        required: true,
        control: nameInput,
        errorId: 'contact-name-error',
        errorText: 'Please enter your name (at least 2 characters).',
      }),
      buildField({
        id: 'contact-email',
        label: 'Email Address',
        required: true,
        hintId: 'contact-email-hint',
        hintText: 'Format: name@example.com',
        control: emailInput,
        errorId: 'contact-email-error',
        errorText: 'Please enter a valid email address in the format name@example.com.',
      }),
      buildField({
        id: 'contact-subject',
        label: 'Subject',
        required: false,
        control: subjectInput,
      }),
      buildField({
        id: 'contact-message',
        label: 'Message',
        required: true,
        hintId: 'contact-message-hint',
        hintText: 'At least 10 characters.',
        control: messageInput,
        errorId: 'contact-message-error',
        errorText: 'Please enter a message of at least 10 characters.',
      }),
      statusBox,
      el('div', { class: 'form-actions' }, [submitBtn, modeNote]),
    ],
  );

  wireAccessibleValidation(form);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    statusBox.hidden = true;
    statusBox.className = 'form-status';

    // Validate all controls and route focus to the first invalid control
    const controls = [nameInput, emailInput, subjectInput, messageInput];
    let firstInvalid = null;
    for (const ctrl of controls) {
      if (!ctrl.checkValidity()) {
        ctrl.classList.add('user-invalid-fallback');
        ctrl.setAttribute('aria-invalid', 'true');
        linkError(ctrl, true);
        if (!firstInvalid) firstInvalid = ctrl;
      }
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    // Ignore automated honeypot submissions silently
    if (form.elements._gotcha?.value) return;

    const payload = {
      name: nameInput.value.trim(),
      email: emailInput.value.trim(),
      subject: subjectInput.value.trim() || `Portfolio inquiry from ${nameInput.value.trim()}`,
      message: messageInput.value.trim(),
    };

    if (!endpoint) {
      openMailtoFallback(email, payload);
      showStatus(
        statusBox,
        'success',
        `Your email client has been opened with your message addressed to ${email}.`,
      );
      return;
    }

    submitBtn.disabled = true;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      form.reset();
      showStatus(statusBox, 'success', 'Thank you. Your message has been sent.');
    } catch {
      const fallbackLink = email
        ? el(
            'a',
            {
              href: buildMailtoUrl(email, payload),
              text: 'send it through your email client instead',
            },
          )
        : null;
      statusBox.className = 'form-status form-status--error';
      statusBox.replaceChildren(
        'Your message could not be sent right now. ',
        fallbackLink ? ['You can ', fallbackLink, '.'] : 'Please reach out directly by email.',
      );
      statusBox.hidden = false;
    } finally {
      submitBtn.disabled = false;
    }
  });

  return form;
}

function buildField({ id, label, required, hintId, hintText, control, errorId, errorText }) {
  return el('div', { class: 'field' }, [
    el('label', { class: 'field__label', for: id }, [
      label,
      required ? el('span', { class: 'field__req', 'aria-hidden': 'true', text: '*' }) : null,
    ]),
    hintText ? el('span', { id: hintId, class: 'field__hint', text: hintText }) : null,
    control,
    errorText
      ? el('div', { id: errorId, class: 'field__error' }, [
          icon('alert'),
          el('span', { text: errorText }),
        ])
      : null,
  ]);
}

function buildMailtoUrl(email, { name, email: senderEmail, subject, message }) {
  const body = `${message}\n\n---\nFrom: ${name} (${senderEmail})`;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function openMailtoFallback(email, payload) {
  if (!email) return;
  window.location.href = buildMailtoUrl(email, payload);
}

function showStatus(node, kind, message) {
  node.className = `form-status form-status--${kind}`;
  node.textContent = message;
  node.hidden = false;
}

function linkError(control, shown) {
  const errorId = control.dataset?.error;
  if (!errorId) return;
  const ids = (control.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((id) => id && id !== errorId);
  if (shown) ids.push(errorId);
  if (ids.length) control.setAttribute('aria-describedby', ids.join(' '));
  else control.removeAttribute('aria-describedby');
}

function wireAccessibleValidation(form) {
  const announcer = el('div', { class: 'visually-hidden', 'aria-live': 'polite' });
  document.body.append(announcer);
  let announceTimer;
  const dirty = new WeakMap();

  const updateControl = (ctrl, announce = false) => {
    if (!ctrl.matches?.('.field__control')) return;
    const valid = ctrl.validity.valid;
    ctrl.classList.toggle('user-invalid-fallback', !valid);
    ctrl.classList.toggle('user-valid-fallback', valid && Boolean(ctrl.value));
    ctrl.setAttribute('aria-invalid', valid ? 'false' : 'true');
    linkError(ctrl, !valid);

    if (!valid && announce && ctrl.dataset.error) {
      const errNode = document.getElementById(ctrl.dataset.error);
      if (errNode) {
        clearTimeout(announceTimer);
        announcer.textContent = '';
        announceTimer = setTimeout(() => {
          announcer.textContent = errNode.textContent.trim();
        }, 400);
      }
    }
  };

  form.addEventListener('input', (e) => {
    const ctrl = e.target;
    if (!ctrl.matches?.('.field__control')) return;
    const state = dirty.get(ctrl) || { edited: false, blurred: false };
    state.edited = true;
    dirty.set(ctrl, state);
    if (state.blurred || ctrl.getAttribute('aria-invalid') === 'true') {
      updateControl(ctrl, false);
    }
  });

  form.addEventListener(
    'blur',
    (e) => {
      const ctrl = e.target;
      if (!ctrl.matches?.('.field__control')) return;
      const state = dirty.get(ctrl) || { edited: false, blurred: false };
      state.blurred = true;
      dirty.set(ctrl, state);
      if (state.edited) updateControl(ctrl, true);
    },
    true,
  );

  form.addEventListener('reset', () => {
    setTimeout(() => {
      for (const ctrl of form.querySelectorAll('.field__control')) {
        dirty.delete(ctrl);
        ctrl.classList.remove('user-invalid-fallback', 'user-valid-fallback');
        ctrl.setAttribute('aria-invalid', 'false');
        linkError(ctrl, false);
      }
      announcer.textContent = '';
    }, 0);
  });
}
