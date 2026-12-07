/**
 * admin.js — Main controller for the static GitHub-backed Portfolio Manager.
 * Handles Personal Access Token authentication, local read-only preview mode,
 * accessible tab navigation, status notifications, and shared editor context.
 */
import { el, qs, qsa, fetchJSON, hasValue } from '../assets/js/utils.js';
import { applyTheme } from '../assets/js/theme.js';
import { GitHubClient } from './github.js';
import { mountProjectsEditor } from './editors/projects.js';
import { mountProfileEditor } from './editors/profile.js';
import { mountSkillsEditor } from './editors/skills.js';
import { mountCPEditor } from './editors/cp.js';
import { mountExperienceEditor } from './editors/experience.js';
import { mountEducationEditor } from './editors/education.js';

const STORAGE_KEY = 'emon_portfolio_admin_auth_v1';

const DEFAULT_CONFIG = {
  siteUrl: 'https://emon-x.github.io',
  theme: 'dark',
  formspreeEndpoint: '',
  github: {
    owner: 'Emon-X',
    repo: 'Emon-X.github.io',
    branch: 'main',
  },
  sections: [],
};

const TABS = [
  { id: 'projects', label: 'Projects', mount: mountProjectsEditor },
  { id: 'profile', label: 'Profile & Contact', mount: mountProfileEditor },
  { id: 'skills', label: 'Skills', mount: mountSkillsEditor },
  { id: 'cp', label: 'Competitive Programming', mount: mountCPEditor },
  { id: 'experience', label: 'Experience', mount: mountExperienceEditor },
  { id: 'education', label: 'Education', mount: mountEducationEditor },
];

const state = {
  config: DEFAULT_CONFIG,
  github: null,
  readOnly: false,
  activeTab: 'projects',
  mountedTabs: new Set(),
  mountingTabs: new Map(),
  ctx: null,
  sessionEpoch: 0,
};

/** Normalize a data path such as "../data/projects.json" or "/data/projects.json" to "data/projects.json". */
function normalizeRepoPath(path) {
  return String(path || '')
    .trim()
    .replace(/^(\.\.\/|\.\/|\/)+/, '');
}

/** Read saved credentials from sessionStorage or localStorage without throwing on restricted browsers. */
function readStoredAuth() {
  try {
    const sessionRaw = window.sessionStorage.getItem(STORAGE_KEY);
    if (sessionRaw) {
      const parsed = JSON.parse(sessionRaw);
      if (parsed && hasValue(parsed.token)) {
        return { ...parsed, remember: false };
      }
    }
  } catch {
    // Ignore storage access errors.
  }

  try {
    const localRaw = window.localStorage.getItem(STORAGE_KEY);
    if (localRaw) {
      const parsed = JSON.parse(localRaw);
      if (parsed && hasValue(parsed.token)) {
        return { ...parsed, remember: true };
      }
    }
  } catch {
    // Ignore storage access errors.
  }

  return null;
}

/** Persist credentials only in the user-selected browser storage scope. */
function writeStoredAuth({ token, owner, repo, branch, remember }) {
  const payload = JSON.stringify({ token, owner, repo, branch });
  clearStoredAuth();
  try {
    if (remember) {
      window.localStorage.setItem(STORAGE_KEY, payload);
    } else {
      window.sessionStorage.setItem(STORAGE_KEY, payload);
    }
  } catch {
    // Storage may be disabled in private browsing modes; in-memory session still works.
  }
}

/** Remove credentials from both sessionStorage and localStorage. */
function clearStoredAuth() {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

/**
 * Update the persistent live status banner.
 * @param {'info'|'success'|'error'} type
 * @param {string} message
 * @param {string|null} [commitUrl=null]
 */
function notify(type, message, commitUrl = null) {
  const banner = qs('#status-banner');
  if (!banner) return;

  const variant = type === 'success' || type === 'error' ? type : 'info';
  banner.className = `status-banner status-banner--${variant}`;

  const linkNode =
    hasValue(commitUrl) && /^https?:\/\//i.test(String(commitUrl).trim())
      ? el('a', {
          class: 'status-banner__link',
          href: String(commitUrl).trim(),
          target: '_blank',
          rel: 'noopener noreferrer',
          text: 'View commit on GitHub',
        })
      : null;

  const dismissBtn = el('button', {
    class: 'btn btn--ghost btn--sm',
    type: 'button',
    'aria-label': 'Dismiss status message',
    text: 'Dismiss',
    onClick: () => {
      banner.hidden = true;
    },
  });

  banner.replaceChildren(
    el('div', { class: 'status-banner__body' }, [
      el('span', { class: 'status-banner__text', text: String(message || '') }),
      linkNode,
    ]),
    dismissBtn,
  );
  banner.hidden = false;
}

function hideStatusBanner() {
  const banner = qs('#status-banner');
  if (banner) banner.hidden = true;
}

/** Build the shared context contract passed to every section editor. */
function createEditorContext() {
  return {
    github: state.github,
    readOnly: state.readOnly,
    config: state.config,
    notify,

    async loadJson(path) {
      const cleanPath = normalizeRepoPath(path);
      if (state.github && !state.readOnly) {
        const file = await state.github.getFile(cleanPath);
        if (!file) return { data: null, sha: null };
        return { data: file.data, sha: file.sha };
      }
      const data = await fetchJSON(`../${cleanPath}`);
      return { data, sha: null };
    },

    async saveJson(path, data, commitMessage, sha = null) {
      const cleanPath = normalizeRepoPath(path);
      if (state.readOnly || !state.github) {
        throw new Error('Sign in with a GitHub Personal Access Token to commit changes.');
      }
      const message = hasValue(commitMessage) ? String(commitMessage).trim() : `Update ${cleanPath}`;
      const res = await state.github.putJson(cleanPath, data, message, sha);
      notify(
        'success',
        `${message} — Committed. GitHub Pages typically updates the live site within 1–2 minutes.`,
        res.commitUrl,
      );
      return res.sha;
    },
  };
}

/** Update top header badge, subtitle, and workspace controls for the current session state. */
function syncHeaderAndViews(mode, repoLabel = '') {
  const badge = qs('#connection-badge');
  const signOutBtn = qs('#sign-out-btn');
  const loginView = qs('#login-view');
  const workspaceView = qs('#workspace-view');
  const workspaceActions = qs('#workspace-actions');
  const switchToTokenBtn = qs('#switch-to-token-btn');
  const subtitle = qs('#admin-subtitle');

  if (mode === 'connected') {
    badge.dataset.state = 'connected';
    badge.textContent = repoLabel || 'Connected';
    badge.title = `Connected to ${repoLabel}`;
    signOutBtn.hidden = false;
    loginView.hidden = true;
    workspaceView.hidden = false;
    workspaceActions.hidden = false;
    switchToTokenBtn.hidden = true;
    subtitle.textContent = `Connected to ${repoLabel}. Edits commit directly via the GitHub REST API.`;
    return;
  }

  if (mode === 'preview') {
    badge.dataset.state = 'preview';
    badge.textContent = 'Read-Only Preview';
    badge.title = 'Viewing local ../data/*.json files without a GitHub token';
    signOutBtn.hidden = false;
    loginView.hidden = true;
    workspaceView.hidden = false;
    workspaceActions.hidden = false;
    switchToTokenBtn.hidden = false;
    subtitle.textContent =
      'Read-only local preview mode. Inspect editors, validation, image compression, and previews safely; sign in with a token to commit changes.';
    return;
  }

  badge.dataset.state = 'disconnected';
  badge.textContent = 'Disconnected';
  badge.removeAttribute('title');
  signOutBtn.hidden = true;
  loginView.hidden = false;
  workspaceView.hidden = true;
  workspaceActions.hidden = true;
  switchToTokenBtn.hidden = true;
  subtitle.textContent =
    'Manage projects, profile details, technical skills, competitive programming statistics, experience, and education.';
}

/** Clear all mounted editor DOM nodes when switching sessions or signing out. */
function resetPanels() {
  state.mountedTabs.clear();
  state.mountingTabs.clear();
  for (const tab of TABS) {
    const panel = qs(`#panel-${tab.id}`);
    if (panel) panel.replaceChildren();
  }
}

/** Mount a single tab's editor lazily with isolated error handling. */
async function mountTab(tabId, { force = false } = {}) {
  const tab = TABS.find((item) => item.id === tabId);
  const panel = qs(`#panel-${tabId}`);
  if (!tab || !panel || !state.ctx) return;

  if (!force && state.mountedTabs.has(tabId)) return;
  if (!force && state.mountingTabs.has(tabId)) {
    await state.mountingTabs.get(tabId);
    return;
  }

  state.mountedTabs.delete(tabId);
  const epoch = state.sessionEpoch;
  panel.replaceChildren();

  const task = (async () => {
    try {
      await tab.mount(panel, state.ctx);
      if (state.sessionEpoch === epoch) {
        state.mountedTabs.add(tabId);
      }
    } catch (error) {
      if (state.sessionEpoch !== epoch) return;
      console.error(`Editor error in "${tab.id}":`, error);
      panel.replaceChildren(
        el('div', { class: 'notice notice--error', role: 'alert' }, [
          el('p', {
            text: `Could not load the ${tab.label} editor: ${error?.message || 'Unexpected error.'}`,
          }),
          el(
            'div',
            { style: 'margin-top: var(--space-3);' },
            el('button', {
              class: 'btn btn--outline btn--sm',
              type: 'button',
              text: 'Retry Editor',
              onClick: () => {
                mountTab(tabId, { force: true });
              },
            }),
          ),
        ]),
      );
    } finally {
      if (state.mountingTabs.get(tabId) === task) {
        state.mountingTabs.delete(tabId);
      }
    }
  })();

  state.mountingTabs.set(tabId, task);
  await task;
}

/** Activate a tab by ID, updating ARIA states and lazily mounting its editor. */
async function selectTab(tabId, { focusTab = false } = {}) {
  const target = TABS.find((item) => item.id === tabId) ? tabId : TABS[0].id;
  state.activeTab = target;

  const buttons = qsa('[role="tab"]', qs('#admin-tablist'));
  for (const btn of buttons) {
    const isSelected = btn.dataset.tab === target;
    btn.setAttribute('aria-selected', String(isSelected));
    btn.classList.toggle('is-active', isSelected);
    btn.tabIndex = isSelected ? 0 : -1;
    if (isSelected && focusTab) {
      btn.focus();
    }
  }

  for (const tab of TABS) {
    const panel = qs(`#panel-${tab.id}`);
    if (panel) {
      panel.hidden = tab.id !== target;
    }
  }

  if (state.ctx) {
    await mountTab(target);
  }
}

/** Enter the workspace in either authenticated GitHub mode or read-only local preview mode. */
async function enterWorkspace({ github = null, readOnly = false, repoLabel = '' }) {
  state.sessionEpoch += 1;
  resetPanels();
  state.github = github;
  state.readOnly = Boolean(readOnly);
  state.ctx = createEditorContext();

  syncHeaderAndViews(readOnly ? 'preview' : 'connected', repoLabel);
  await selectTab(state.activeTab);
}

/** Reset password field visibility back to masked mode. */
function resetPatToggle() {
  const patInput = qs('#pat-input');
  const toggleBtn = qs('#toggle-pat-btn');
  if (!patInput || !toggleBtn) return;
  patInput.type = 'password';
  toggleBtn.setAttribute('aria-pressed', 'false');
  toggleBtn.textContent = 'Show';
}

/** Sign out or exit local preview, clearing any saved token from browser storage. */
function signOut({ announce = true } = {}) {
  const wasReadOnly = state.readOnly;
  state.sessionEpoch += 1;
  state.github = null;
  state.readOnly = false;
  state.ctx = null;

  clearStoredAuth();
  resetPanels();
  resetPatToggle();

  const patInput = qs('#pat-input');
  if (patInput) patInput.value = '';

  syncHeaderAndViews('disconnected');

  if (announce) {
    notify(
      'info',
      wasReadOnly
        ? 'Exited read-only preview. Enter a Personal Access Token to connect to GitHub.'
        : 'Signed out. Your Personal Access Token has been cleared from browser storage.',
    );
  }
}

/** Wire up the PAT Show/Hide toggle button. */
function setupPatToggle() {
  const patInput = qs('#pat-input');
  const toggleBtn = qs('#toggle-pat-btn');
  if (!patInput || !toggleBtn) return;

  toggleBtn.addEventListener('click', () => {
    const willShow = patInput.type === 'password';
    patInput.type = willShow ? 'text' : 'password';
    toggleBtn.setAttribute('aria-pressed', String(willShow));
    toggleBtn.textContent = willShow ? 'Hide' : 'Show';
  });
}

/** Wire up accessible WAI-ARIA tab clicks and arrow/home/end keyboard navigation. */
function setupTabs() {
  const tablist = qs('#admin-tablist');
  if (!tablist) return;

  tablist.addEventListener('click', (event) => {
    const tabBtn = event.target.closest('[role="tab"]');
    if (!tabBtn || !tabBtn.dataset.tab) return;
    selectTab(tabBtn.dataset.tab);
  });

  tablist.addEventListener('keydown', (event) => {
    const currentBtn = event.target.closest('[role="tab"]');
    if (!currentBtn) return;

    const buttons = qsa('[role="tab"]', tablist);
    const currentIndex = buttons.indexOf(currentBtn);
    if (currentIndex === -1) return;

    let nextIndex = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % buttons.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = buttons.length - 1;
    }

    if (nextIndex !== -1) {
      event.preventDefault();
      const targetTab = buttons[nextIndex]?.dataset.tab;
      if (targetTab) {
        selectTab(targetTab, { focusTab: true });
      }
    }
  });
}

/** Wire up Login, Read-Only Preview, Reload from Repo, and Sign Out controls. */
function setupActions() {
  const loginForm = qs('#login-form');
  const patInput = qs('#pat-input');
  const ownerInput = qs('#repo-owner');
  const repoInput = qs('#repo-name');
  const branchInput = qs('#repo-branch');
  const rememberInput = qs('#remember-token');
  const repoDetails = qs('#repo-settings-details');
  const connectBtn = qs('#connect-btn');
  const previewBtn = qs('#preview-local-btn');
  const signOutBtn = qs('#sign-out-btn');
  const switchToTokenBtn = qs('#switch-to-token-btn');
  const reloadRepoBtn = qs('#reload-repo-btn');

  const setAuthBusy = (busy) => {
    connectBtn.disabled = busy;
    previewBtn.disabled = busy;
    connectBtn.textContent = busy ? 'Verifying Access...' : 'Connect to Repository';
  };

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const token = patInput.value.trim();
    const owner = ownerInput.value.trim();
    const repo = repoInput.value.trim();
    const branch = branchInput.value.trim() || 'main';
    const remember = Boolean(rememberInput.checked);

    if (!token) {
      notify('error', 'Enter a fine-grained Personal Access Token to connect.');
      patInput.focus();
      return;
    }

    if (!owner || !repo) {
      if (repoDetails) repoDetails.open = true;
      notify('error', 'Repository owner and repository name are required.');
      (owner ? repoInput : ownerInput).focus();
      return;
    }

    setAuthBusy(true);
    try {
      const client = new GitHubClient({ token, owner, repo, branch });
      const repoInfo = await client.verifyAccess();

      writeStoredAuth({ token, owner, repo, branch, remember });
      resetPatToggle();
      patInput.value = '';

      const repoLabel = `${repoInfo.fullName || `${owner}/${repo}`} (${branch})`;
      await enterWorkspace({ github: client, readOnly: false, repoLabel });
      notify(
        'success',
        `Connected to ${repoLabel}. Select any tab to edit content and commit changes.`,
      );
    } catch (error) {
      notify('error', error?.message || 'Could not authenticate with GitHub.');
    } finally {
      setAuthBusy(false);
    }
  });

  previewBtn.addEventListener('click', async () => {
    resetPatToggle();
    await enterWorkspace({ github: null, readOnly: true });
    notify(
      'info',
      'Read-only local preview active. Editors are loaded from ../data/*.json; sign in with a Personal Access Token to commit changes.',
    );
  });

  signOutBtn.addEventListener('click', () => {
    signOut({ announce: true });
  });

  switchToTokenBtn.addEventListener('click', () => {
    signOut({ announce: false });
    hideStatusBanner();
    patInput.focus();
  });

  reloadRepoBtn.addEventListener('click', async () => {
    if (!state.ctx) return;
    const activeTabObj = TABS.find((item) => item.id === state.activeTab) || TABS[0];
    reloadRepoBtn.disabled = true;
    try {
      await mountTab(activeTabObj.id, { force: true });
      notify(
        'info',
        state.readOnly
          ? `Reloaded ${activeTabObj.label} from local JSON files.`
          : `Reloaded ${activeTabObj.label} from ${state.github.owner}/${state.github.repo} (${state.github.branch}).`,
      );
    } finally {
      reloadRepoBtn.disabled = false;
    }
  });
}

/** Load ../data/config.json, apply the configured theme, and restore any saved session. */
async function init() {
  try {
    const loadedConfig = await fetchJSON('../data/config.json');
    if (loadedConfig && typeof loadedConfig === 'object') {
      state.config = {
        ...DEFAULT_CONFIG,
        ...loadedConfig,
        github: {
          ...DEFAULT_CONFIG.github,
          ...(loadedConfig.github || {}),
        },
      };
    }
  } catch (error) {
    console.warn('Using default admin configuration because ../data/config.json could not be fetched:', error);
  }

  applyTheme(state.config.theme || 'dark');

  const ownerInput = qs('#repo-owner');
  const repoInput = qs('#repo-name');
  const branchInput = qs('#repo-branch');
  const rememberInput = qs('#remember-token');

  const saved = readStoredAuth();
  ownerInput.value = saved?.owner || state.config.github?.owner || 'Emon-X';
  repoInput.value = saved?.repo || state.config.github?.repo || 'Emon-X.github.io';
  branchInput.value = saved?.branch || state.config.github?.branch || 'main';
  rememberInput.checked = Boolean(saved?.remember);

  setupPatToggle();
  setupTabs();
  setupActions();

  if (saved?.token) {
    const connectBtn = qs('#connect-btn');
    const previewBtn = qs('#preview-local-btn');
    connectBtn.disabled = true;
    previewBtn.disabled = true;
    notify('info', 'Restoring saved GitHub session...');

    try {
      const client = new GitHubClient({
        token: saved.token,
        owner: ownerInput.value.trim(),
        repo: repoInput.value.trim(),
        branch: branchInput.value.trim() || 'main',
      });
      const repoInfo = await client.verifyAccess();
      const repoLabel = `${repoInfo.fullName || `${client.owner}/${client.repo}`} (${client.branch})`;
      await enterWorkspace({ github: client, readOnly: false, repoLabel });
      notify('success', `Reconnected to ${repoLabel}.`);
    } catch (error) {
      clearStoredAuth();
      syncHeaderAndViews('disconnected');
      notify(
        'error',
        `Saved token could not be verified (${error?.message || 'Session expired'}). Please sign in again.`,
      );
    } finally {
      connectBtn.disabled = false;
      previewBtn.disabled = false;
    }
  }
}

await init();
