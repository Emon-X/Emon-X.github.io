# Operations and Customization Manual (`DOCS.md`)

This manual covers deployment, credential setup, day-to-day content management through `/admin`, contact form configuration, visual customization, CMS alternatives, verification standards, and troubleshooting for `https://emon-x.github.io`.

---

## 1. Deploying to GitHub Pages

The site requires no build pipeline, package manager, or static site generator. GitHub Pages serves the repository contents directly.

### 1.1 Repository and Branch Setup

1. Ensure the repository is named **`Emon-X.github.io`** under the GitHub account **`Emon-X`** (so GitHub Pages publishes it as a user site at the root origin `https://emon-x.github.io/`).
2. Push all repository files to the **`main`** branch. Confirm that the empty **`.nojekyll`** file is present at the repository root so GitHub Pages skips Jekyll processing and serves all directories and dotfiles verbatim.
3. On GitHub, open the repository and navigate to **Settings -> Pages**.
4. Under **Build and deployment**:
   - **Source**: Select **Deploy from a branch**.
   - **Branch**: Select **`main`** and folder **`/ (root)`**, then click **Save**.
5. Once the initial certificate is provisioned, verify that **Enforce HTTPS** is checked under **Settings -> Pages**.

### 1.2 Expected Deployment Delay

Whenever changes are pushed via Git or saved from the `/admin` panel, GitHub Pages queues a deployment workflow. Updates typically appear on the live site within **1 to 2 minutes** after the commit lands on `main`. You can monitor active deployments in the repository's **Actions** tab (`pages-build-deployment`).

### 1.3 Using a Custom Domain (Optional)

If you attach a custom domain (for example, `example.com`) in **Settings -> Pages -> Custom domain**:

1. Configure your DNS provider's `A`/`AAAA` or `CNAME` records according to GitHub's Pages DNS documentation, enable **Enforce HTTPS**, and commit the generated `CNAME` file at the repository root.
2. Update the canonical base URL in these four places so metadata and crawlers reference the new domain:
   - `data/config.json`: update `"siteUrl"` (no trailing slash, e.g., `"https://example.com"`).
   - `index.html`: update `<link rel="canonical">`, `<meta property="og:url">`, `<meta property="og:image">`, and `<meta name="twitter:image">`.
   - `robots.txt`: update the `Sitemap:` URL.
   - `sitemap.xml`: update the `<loc>` URL.

---

## 2. Creating a Fine-Grained Personal Access Token

The `/admin` panel authenticates with the GitHub REST API using a **fine-grained Personal Access Token (PAT)** restricted to this single repository. Do not use a classic `repo`-scoped token, as classic tokens grant access to all repositories on your account.

### 2.1 Step-by-Step Token Generation

1. Sign in to GitHub as **`Emon-X`**.
2. Click your profile avatar in the upper-right corner and navigate to:
   **Settings -> Developer settings -> Personal access tokens -> Fine-grained tokens**.
3. Click **Generate new token** (confirm your password or two-factor authentication if prompted).
4. Fill in the token configuration fields as follows:
   - **Token name**: Enter a clear label such as `Portfolio Admin (Emon-X.github.io)`.
   - **Resource owner**: Select **`Emon-X`**.
   - **Expiration**: Choose **30 days** or **90 days**. Short-lived tokens limit exposure and take under a minute to regenerate when they expire. Avoid selecting "No expiration".
   - **Description** (optional): `Content updates for Emon-X.github.io via /admin`.
5. Under **Repository access**:
   - Select **Only select repositories**.
   - Open the dropdown and select **`Emon-X/Emon-X.github.io`** exclusively.
6. Under **Permissions -> Repository permissions**:
   - **Contents**: Change from `No access` to **`Read and write`**.
   - **Metadata**: Automatically set to **`Read-only`** by GitHub (required for all repository tokens).
   - Leave every other repository permission and every account permission set to **`No access`**.
7. Click **Generate token** at the bottom of the page.
8. Copy the generated token (`github_pat_...`) immediately and store it only in your password manager if you wish to reuse it across sessions. GitHub will not display the token value again after you leave the page.

### 2.2 Strict Token Hygiene

- **Never commit a token** into any file in this repository (`data/*.json`, scripts, `.env` files, or documentation).
- Because `Emon-X.github.io` is a public repository, committing a token immediately exposes write access to the repository and triggers automatic revocation by GitHub Secret Scanning.
- If you suspect a token was pasted onto a shared machine or exposed accidentally, revoke it immediately under **Settings -> Developer settings -> Personal access tokens -> Fine-grained tokens -> Delete**.

---

## 3. Security Model of `/admin`

Because GitHub Pages hosts static files, `/admin/index.html`, `/admin/admin.css`, and `/admin/admin.js` are publicly readable source files. Security relies entirely on GitHub's server-side authentication and authorization, not on hiding the `/admin` URL:

1. **Search Engine Exclusion**:
   - `/admin/index.html` includes `<meta name="robots" content="noindex, nofollow">` so compliant search engines do not index the administration view or follow links from it.
   - `/robots.txt` includes `Disallow: /admin/` to prevent unnecessary crawler traffic.
2. **Inert to Unauthorized Visitors**:
   - Anyone who visits `https://emon-x.github.io/admin/` receives only static HTML, CSS, and JavaScript. No credentials, drafts, or private keys exist in the repository or client bundle.
   - Without your fine-grained Personal Access Token, no visitor can push commits, upload images, or alter any JSON file; `api.github.com` rejects unauthenticated or unauthorized write requests with HTTP `401` or `403`.
3. **Browser Storage Scoping**:
   - By default, pasting your token into `/admin` stores it exclusively in **`sessionStorage`**, which is isolated to that single browser tab and erased automatically as soon as the tab or browser window closes.
   - Only if you explicitly check **"Remember token on this device"** is the token stored in **`localStorage`** across browser restarts. Use that option only on a personal, password-protected device. Clicking **Sign out / Disconnect** clears the token from both `sessionStorage` and `localStorage` immediately.
4. **Direct HTTPS Transport**:
   - Every API call travels directly from your browser to `https://api.github.com` over TLS. No third-party backend, OAuth relay, or analytics script ever receives the token.

---

## 4. Using the `/admin` Panel

Open `https://emon-x.github.io/admin/` (or `http://localhost:8000/admin/` during local preview).

### 4.1 Signing In and Read-Only Local Preview Mode

- **Read-Only / Preview Mode**: When opened without a token, `/admin` loads the current `/data/*.json` files over HTTP so you can inspect existing content, test form layouts, and preview cards locally without authenticating. Saving to GitHub remains disabled until you connect a valid token.
- **Authenticated Mode**: Paste your fine-grained PAT (`github_pat_...`), confirm the repository settings (`Emon-X` / `Emon-X.github.io`, branch `main` — pre-filled from `data/config.json`), leave **Remember token** unchecked unless on trusted personal hardware, and click **Connect**. The panel verifies repository access against `https://api.github.com/repos/Emon-X/Emon-X.github.io` and loads the latest file SHAs from `main`.

### 4.2 Managing Showcase Projects

Select the **Projects** tab in `/admin`:

1. **Adding or Editing a Project**:
   - Click **New Project** (or **Edit** on an existing project row) to populate the editor form:
     - **Title** (required): Formal project name.
     - **Short Description** (required): Concise 1–2 sentence summary shown on the project card in the grid.
     - **Long Description (Markdown)**: Detailed overview rendered inside the project details modal. Supports headings (`##`, `###`), bold (`**text**`), inline code (`` `code` ``), fenced code blocks, bulleted lists (`- item`), paragraphs, and `[label](https://...)` links.
     - **Tech Stack**: Tag input for languages, libraries, and tools (for example, `Java`, `Java Swing`, `C`).
     - **Category**: Category label used automatically to generate filter chips on the portfolio (for example, `Desktop Application`, `Console Application`, `Web Application`).
     - **Live URL** & **GitHub URL**: Optional `https://` links validated before saving.
     - **Featured**: Marks the project with an accent `Featured` badge on its card.
     - **Display Order** & **Date**: Explicit numeric sort position and optional completion date (`YYYY` or `YYYY-MM`).
     - **Image Alt Text**: Accessible description of the project screenshot for screen readers.
2. **Uploading and Compressing Screenshots**:
   - Choose an image file (`PNG`, `JPEG`, or `WebP`) in the image upload control.
   - Before uploading, `/admin` decodes the image in the browser, scales it proportionally so neither width nor height exceeds **1600 px**, and compresses it via `<canvas>` to **WebP** (automatically falling back to **JPEG** if the browser cannot encode WebP).
   - On save, the compressed binary is base64-encoded and committed directly to `assets/projects/<slug>.webp` (or `.jpg`) via the GitHub Contents API, and its path is recorded in the project's `images` array in `data/projects.json`.
3. **Live Card and Markdown Preview**:
   - As you type in the form, the preview pane updates in real time using the portfolio's own card styles and Markdown renderer so you can verify line wrapping, tags, badges, and formatting before committing.
4. **Reordering and Deleting Projects**:
   - Drag project rows by their drag handle or use the accessible **Move Up** / **Move Down** keyboard buttons to change display order, then click **Save Order / Commit Changes**.
   - Click **Delete** on a project and confirm the prompt to remove it from `data/projects.json`.
5. **Saving and Deployment Timing**:
   - Clicking **Save** writes the updated JSON (fetching the latest blob `sha` to prevent stale overwrites) and displays progress, commit confirmation, or actionable error messages. Allow **1 to 2 minutes** for GitHub Pages to publish the commit to `https://emon-x.github.io/`.

### 4.3 Editing Profile, Skills, Competitive Programming, Experience, and Education

The remaining tabs in `/admin` provide structured editors for every other JSON file in `/data`:

- **Profile & Contact (`data/profile.json` + `data/config.json`)**: Edit your display name, highlighted name word (`nameHighlight`), roles, hero tagline, location, portrait path/alt text, CV path (`assets/cv/Emon_resume.pdf`), `about` paragraphs, core `highlights`, email address, phone number (`showPhone` toggle), social links, active theme, section visibility, and `formspreeEndpoint`.
- **Skills (`data/skills.json`)**: Add, rename, reorder, or remove skill categories (`Programming Languages`, `Core Concepts`, `Algorithmic Techniques`, `Databases`, `Tools`), select an icon key (`code`, `layers`, `chart`, `database`, `tool`, `terminal`), and manage the skill items within each group.
- **Competitive Programming (`data/cp.json`)**: Update the section introduction, aggregate metrics (`problemsSolved`, `contests`), online judge platform cards (name, handle, profile URL, rank/title such as `Specialist` or `3 Star`, `maxRating`, `currentRating`), contest achievements (`title`, `year`, `detail`), and the list of online judges.
- **Experience (`data/experience.json`)**: Add, edit, reorder, or remove work and mentoring entries (`role`, `organization`, `location`, `type`, `start`, `end`, `current` checkbox, `summary`, bullet `points`, and `tech` tags). Fields left blank (`null` or `[]`) are cleanly omitted on the public site rather than rendered as placeholders.
- **Education (`data/education.json`)**: Update degree title, institution, enrollment status, CGPA and semester note, and grouped academic course lists.

### 4.4 Setting Up Formspree for the Contact Form

The contact section (`assets/js/sections/contact.js`) supports two modes controlled by a single value — `formspreeEndpoint` in `data/config.json`:

1. **Default `mailto:` Fallback Mode (when `formspreeEndpoint` is `""`)**:
   - No external account is required.
   - Visitor inputs (Full Name, Email Address, optional Subject, and Message) are validated client-side with accessible error messages.
   - Submitting a valid form opens the visitor's default email client (`mailto:mdemonhossaince23013@gmail.com`) with the subject and formatted message pre-filled.
2. **Direct Submission Mode via Formspree**:
   - Create a free account at `https://formspree.io` and create a new form routed to your email address.
   - Copy the generated endpoint URL (formatted as `https://formspree.io/f/xxxxxxxx`).
   - Open `/admin` -> **Profile & Contact / Site Settings** (or edit `data/config.json` directly) and set:
     ```json
     "formspreeEndpoint": "https://formspree.io/f/xxxxxxxx"
     ```
   - Save and wait 1–2 minutes for GitHub Pages to redeploy.
   - Once set, the submit button automatically changes from **Send via Email** to **Send Message** and posts JSON directly to Formspree over HTTPS, including a hidden `_gotcha` honeypot field to filter automated spam. If a visitor's network blocks the request or Formspree returns an error, the status banner automatically provides a one-click `mailto:` fallback link containing their typed message.

---

## 5. Changing Colors, Fonts, and Theme Tokens

All visual design tokens live in a single stylesheet: **`assets/css/themes.css`**. Neither component stylesheets nor JavaScript modules hardcode hex colors or font names.

### 5.1 Modifying the Default Dark Palette

Open `assets/css/themes.css` and adjust the custom properties inside `:root, [data-theme="dark"]`:

```css
:root,
[data-theme="dark"] {
  color-scheme: dark;

  --color-bg: #1e2228;              /* Primary page background */
  --color-bg-alt: #23282f;          /* Alternating section band background */
  --color-surface: #2a3038;         /* Card and dialog surface */
  --color-surface-hover: #303741;   /* Interactive surface hover */
  --color-border: #3a414b;          /* Subtle card and divider border */
  --color-border-strong: #4a525e;   /* Input and emphasized control border */

  --color-text: #e8eaed;            /* Primary headings and body copy */
  --color-text-muted: #a9b1bb;      /* Secondary descriptions (WCAG AA >= 4.5:1) */
  --color-text-subtle: #8f98a3;     /* Metadata labels (WCAG AA >= 4.5:1) */

  --color-accent: #14b8a6;          /* Primary accent (buttons, active chips, heading highlight) */
  --color-accent-hover: #2dd4bf;    /* Accent hover state */
  --color-accent-soft: rgba(20, 184, 166, 0.12);
  --color-accent-border: rgba(20, 184, 166, 0.4);
  --color-on-accent: #0b1215;       /* Dark text placed on solid accent backgrounds */
  --color-focus: #5eead4;           /* Keyboard :focus-visible outline */
}
```

When changing `--color-accent` or `--color-bg`:

- Verify that `--color-text`, `--color-text-muted`, and `--color-text-subtle` maintain at least a **4.5:1** contrast ratio against both `--color-bg` and `--color-surface`, and that `--color-on-accent` maintains at least **4.5:1** against `--color-accent`.
- Optionally update `<meta name="theme-color" content="#1e2228">` in `index.html` and `404.html`, and the fill color in `favicon.svg`, if you want browser chrome and the tab icon to match the new palette.

### 5.2 Adding a New Theme Variant

1. Append a new `[data-theme="..."]` selector block at the bottom of `assets/css/themes.css` (for example, `[data-theme="slate"]` or `[data-theme="light"]` with `color-scheme: light;`) overriding the `--color-*` and `--shadow-*` variables.
2. In `data/config.json` (or in `/admin`), change `"theme": "dark"` to `"theme": "slate"`.
3. On page load, `assets/js/theme.js` sets `document.documentElement.dataset.theme` to that value.

### 5.3 Changing Fonts, Spacing, or Border Radius

1. **Fonts**:
   - Replace the Google Fonts `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=...">` tag in `index.html`, `404.html`, and `admin/index.html` (for example, switching from `Poppins` to `Inter`).
   - Update `--font-sans` (and `--font-mono` if desired) at the top of `assets/css/themes.css`:
     ```css
     --font-sans: "Inter", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
     ```
2. **Spacing, Fluid Type Scale, and Radii**:
   - Adjust `--fs-100` through `--fs-700`, `--space-1` through `--space-9`, `--radius-sm` through `--radius-pill`, or `--container-max` inside `:root` in `assets/css/themes.css`. Every section and component scales proportionally from those tokens.

---

## 6. Alternative No-Code Option: Decap CMS (GitHub Backend)

`PORTFOLIO_SPEC.md` specifies implementing the zero-dependency token-based `/admin` panel by default while documenting **Decap CMS** (formerly Netlify CMS) with the GitHub backend as an alternative no-code architecture.

### 6.1 How Decap CMS Works on GitHub Pages

Decap CMS is a single-page React application mounted at `/admin/index.html` and configured declaratively via `/admin/config.yml` (`backend.name: github`, `repo: Emon-X/Emon-X.github.io`, `branch: main`).

To sign users in through GitHub's standard OAuth web flow ("Login with GitHub"), GitHub requires exchanging an authorization code using a confidential OAuth App **`client_secret`**. Because GitHub Pages is static and cannot keep secrets private, Decap CMS **cannot** authenticate against GitHub on its own from GitHub Pages. Using Decap CMS on GitHub Pages therefore requires deploying an external OAuth proxy service — such as:

- A **Cloudflare Worker** OAuth bridge (for example, `decap-cms-github-oauth-provider`),
- A **Vercel / AWS Lambda** serverless function holding the GitHub OAuth `CLIENT_ID` and `CLIENT_SECRET`, or
- **Netlify Identity + Git Gateway** on an external Netlify account.

### 6.2 Trade-Off Comparison

| Dimension | Built-In GitHub REST API `/admin` (Implemented) | Decap CMS with GitHub Backend (Alternative) |
|---|---|---|
| **External Infrastructure** | None. Runs entirely on GitHub Pages and talks directly to `https://api.github.com`. | Requires registering a GitHub OAuth App plus hosting and maintaining an external OAuth proxy (Cloudflare Worker, Vercel, or Netlify). |
| **Authentication UX** | Paste a fine-grained PAT scoped only to `Emon-X/Emon-X.github.io` (`sessionStorage` by default). | OAuth popup login with GitHub username/password/2FA (convenient if multiple non-technical editors collaborate). |
| **Permission Granularity** | Fine-grained PAT restricted to a single repository and `Contents: Read and write` only. | Standard GitHub OAuth Apps grant broad `public_repo` or `repo` scope across all accessible repositories unless paired with a GitHub App installation backend. |
| **Client-Side Image Compression** | Built-in resize (max 1600 px) and automatic WebP/JPEG compression before commit. | Uploads raw files verbatim unless paid/external media libraries (Cloudinary, Uploadcare) are integrated. |
| **Live Preview Fidelity** | Uses the portfolio's exact CSS tokens, card markup, and Markdown renderer with zero extra weight. | Loads a ~1.5 MB bundled React CMS runtime; custom preview templates require writing React `createClass` / `h()` preview components. |
| **Long-Term Maintenance** | Pure browser standards (`fetch`, ES modules, `<canvas>`). Nothing to upgrade or redeploy externally. | External OAuth proxy worker and CDN script version must be kept operational. |

**Recommendation**: Keep the built-in `/admin` panel for a single-owner GitHub Pages portfolio. Consider migrating to Decap CMS only if you later need multi-user OAuth login without distributing Personal Access Tokens and are comfortable maintaining a Cloudflare Worker OAuth proxy.

---

## 7. Responsiveness, Accessibility, and Lighthouse Checklist

Use this checklist when auditing changes before or after deployment:

- [ ] **Responsive Breakpoints (`360px`, `768px`, `1024px`, `1440px`)**:
  - At `360px`: No horizontal scrollbar; sticky header collapses cleanly into the accessible hamburger menu; hero portrait stacks above copy; project cards, CP cards, and contact fields stack in a single column with >= 44 px tap targets.
  - At `768px` (`48em`): Two-column grids activate for skills, projects, and timeline rail indentation.
  - At `1024px` (`64em`) and `1440px` (`90em`): Full desktop navigation bar displays inline; hero two-column split (`1.25fr / 1fr`) and contact two-column split (`1fr / 1.35fr`) align within the `72rem` (`1152px`) container.
- [ ] **Semantic HTML and Landmarks**:
  - Skip link (`Skip to main content`) moves focus to `<main id="main">`.
  - Exactly one `<h1>` per page (`#hero-title` on `index.html`, `#not-found-title` on `404.html`).
  - Logical `<h2>` / `<h3>` hierarchy across every rendered section.
- [ ] **Keyboard and Screen Reader Accessibility**:
  - Visible `:focus-visible` ring (`2px solid #5eead4`) on all links, buttons, filter chips, and form controls.
  - Mobile navigation menu traps/releases focus cleanly, toggles `aria-expanded` and `inert`, and closes on `Escape`.
  - Project details modal uses native `<dialog>.showModal()`, closes on `Escape` or close button, and restores focus to the triggering element.
  - Contact form defers error styling until after user interaction, synchronizes `aria-invalid` and `aria-describedby`, and announces validation errors politely.
- [ ] **Contrast and Motion**:
  - Text and interactive states meet WCAG 2.1 AA contrast ratios (>= 4.5:1 normal text, >= 3:1 large text and UI components).
  - `@media (prefers-reduced-motion: reduce)` disables smooth scrolling, scroll-reveal transitions, and hover lifts.
- [ ] **Performance and SEO (Lighthouse 95+ Target Across All Four Categories)**:
  - Hero portrait (`assets/img/profile.webp`) is preloaded with `fetchpriority="high"` and explicit `width`/`height` to prevent Cumulative Layout Shift (CLS).
  - Below-the-fold project thumbnails use `loading="lazy"` and `decoding="async"` inside fixed `16 / 9` aspect-ratio containers.
  - Complete `<title>`, `<meta name="description">`, `<link rel="canonical">`, `<link rel="icon">`, Open Graph (`1200x630` `og-image.png`), Twitter Card, `robots.txt`, and `sitemap.xml` are present.

---

## 8. Troubleshooting

### 8.1 "The site content could not be loaded" When Opening `index.html` Locally

- **Cause**: You double-clicked `index.html` from your file manager (`file:///.../index.html`). Modern browsers block `fetch('data/profile.json')` and `<script type="module">` over `file://` due to Cross-Origin Resource Sharing (CORS) security rules.
- **Fix**: Run a local HTTP server from the repository root (`python3 -m http.server 8000`) and open `http://localhost:8000/`.

### 8.2 `401 Unauthorized` or `403 Forbidden` in `/admin`

- **Cause**: The Personal Access Token is expired, revoked, pasted with leading/trailing spaces, generated under a different account, not granted access to `Emon-X/Emon-X.github.io`, or missing **`Contents: Read and write`** permission.
- **Fix**: Verify the token in GitHub under **Settings -> Developer settings -> Personal access tokens -> Fine-grained tokens**. Ensure **Repository access** includes `Emon-X/Emon-X.github.io` and **Repository permissions -> Contents** is set to **Read and write** (not `Read-only`), or generate a fresh token following Section 2.

### 8.3 `409 Conflict` (SHA Mismatch) When Saving in `/admin`

- **Cause**: GitHub's Contents API requires the exact current Git blob `sha` of any file being updated. A `409 Conflict` (or `422` stale SHA error) occurs if a commit was pushed from `git` or saved in a second browser tab after `/admin` loaded its copy of the file.
- **Fix**: Copy any unsaved text if needed, click **Reload / Refresh from GitHub** in `/admin` (or refresh the page and reconnect) so `/admin` fetches the latest file contents and `sha` from `main`, reapply your edit, and save again.

### 8.4 Saved Changes Do Not Appear Immediately on `https://emon-x.github.io`

- **Cause**: GitHub Pages takes 1 to 2 minutes to deploy a new commit, and browsers may cache previous JSON or image responses briefly.
- **Fix**: Check the repository's **Actions** tab on GitHub until the `pages-build-deployment` run shows a green checkmark, then perform a hard refresh in your browser (`Ctrl + Shift + R` on Linux/Windows or `Cmd + Shift + R` on macOS).

### 8.5 Image Upload Fails or Produces Large Commits

- **Cause**: Selecting an extremely high-resolution RAW/TIFF file or a corrupt image file that the browser cannot decode onto an HTML `<canvas>`, or uploading dozens of large images in rapid succession.
- **Fix**: Upload standard `PNG`, `JPEG`, or `WebP` screenshots under 15 MB. The `/admin` compressor automatically downscales dimensions to a maximum of `1600 px` and encodes to WebP (with JPEG fallback), typically producing 40–200 KB output files well within GitHub REST API payload limits.

### 8.6 Contact Form Opens an Email Client Instead of Sending Directly

- **Cause**: `formspreeEndpoint` in `data/config.json` is empty (`""`), so the contact form intentionally operates in `mailto:` fallback mode.
- **Fix**: Follow Section 4.4 to add your `https://formspree.io/f/...` URL to `data/config.json` (and complete Formspree's initial confirmation email on the first test submission if prompted by Formspree).
