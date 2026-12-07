# Md Solaiman Hossain Emon — Portfolio

Source repository for the personal portfolio website of **Md Solaiman Hossain Emon**, Computer Science and Engineering undergraduate at Mawlana Bhashani Science and Technology University (MBSTU), software developer, and competitive programmer.
**Aspiring Software Engineer | Competitive Programmer | CF Specialist**

Live site: [https://emon-x.github.io](https://emon-x.github.io)

---

## Overview

This repository hosts a static, modular portfolio built for GitHub Pages without frameworks, bundlers, or server-side dependencies. All portfolio text, project entries, technical skills, competitive programming records, work experience, and academic details are stored as structured JSON files in `/data` and rendered client-side using vanilla ES modules.

A browser-based content manager at `/admin` connects directly to the GitHub REST API over HTTPS using a repository-scoped fine-grained Personal Access Token, allowing projects, images, and section content to be updated and committed without editing source files locally.

---

## Technical Architecture

- **Static HTML5**: Semantic document shell (`index.html`), root-relative error page (`404.html`), and isolated administration interface (`admin/index.html`).
- **CSS Custom-Property Design System**: Centralized design tokens in `assets/css/themes.css` (dark charcoal palette `#1e2228` / `#2a3038` with teal accent `#14b8a6`, fluid type scale, spacing, and border radii) consumed by `base.css`, `layout.css`, and `components.css`.
- **Vanilla JavaScript (ES Modules)**: Modular section renderers, category filters, accessible modal `<dialog>` project viewer, lightweight safe Markdown parser, and progressive form validation with zero build step.
- **Structured JSON Content Layer**: Complete separation of presentation and data across seven JSON files in `/data`. Sections without entries are omitted automatically from both the page and navigation bar.
- **No-Code GitHub API Content Manager (`/admin`)**: Client-side editors for projects (with drag-and-drop and keyboard reordering, live card/Markdown preview, and HTML `<canvas>` WebP/JPEG image compression up to 1600 px) as well as profile, skills, competitive programming statistics, experience, and education.
- **Accessibility and Performance**: WCAG AA color contrast, single `<h1>` hierarchy, keyboard navigation with `:focus-visible` outlines, `prefers-reduced-motion` support, preloaded hero portrait, lazy-loaded project media, and no third-party runtime JavaScript libraries.

---

## Repository Structure

```text
.
├── .nojekyll                        # Disables Jekyll processing on GitHub Pages
├── index.html                       # Main portfolio entry point and SEO/Open Graph metadata
├── 404.html                         # Custom GitHub Pages 404 page (root-relative assets)
├── favicon.svg                      # 64x64 geometric SVG brand icon
├── robots.txt                       # Search crawler rules (disallows /admin/)
├── sitemap.xml                      # XML sitemap for search indexing
├── README.md                        # Repository overview and quick start
├── DOCS.md                          # Deployment, token setup, admin usage, and customization guide
├── admin/                           # Browser-based GitHub REST API content manager
│   ├── index.html                   # Admin interface (marked noindex, nofollow)
│   ├── admin.css                    # Admin layout and form styles
│   ├── admin.js                     # Admin shell, tab router, and session controller
│   ├── github.js                    # GitHub Contents API client and SHA conflict handling
│   ├── image.js                     # Client-side resize (max 1600 px) and WebP/JPEG compressor
│   └── editors/                     # Section-specific editors (projects, profile, skills, CP, etc.)
├── assets/
│   ├── css/
│   │   ├── themes.css               # Color, typography, spacing, radius, and motion tokens
│   │   ├── base.css                 # Reset, base elements, focus styles, reduced-motion rules
│   │   ├── layout.css               # Container, sticky header, hero, and responsive grids
│   │   └── components.css           # Cards, buttons, chips, timeline, modal dialog, and forms
│   ├── cv/
│   │   └── Emon_resume.pdf          # Downloadable curriculum vitae (PDF)
│   ├── img/
│   │   ├── profile.webp             # Hero portrait image
│   │   └── og-image.png             # 1200x630 Open Graph / social preview card
│   ├── js/
│   │   ├── main.js                  # Application bootstrap, JSON loader, and scroll reveal
│   │   ├── projects.js              # Project grid, category filtering, and detail dialog
│   │   ├── filters.js               # Accessible category filter bar state and counts
│   │   ├── markdown.js              # Safe subset Markdown renderer for project descriptions
│   │   ├── theme.js                 # Applies configured data-theme attribute
│   │   ├── icons.js                 # Inline stroke SVG icon registry
│   │   ├── utils.js                 # DOM creation, URL sanitization, and fetch helpers
│   │   └── sections/                # Individual section renderers
│   │       ├── nav.js
│   │       ├── hero.js
│   │       ├── about.js
│   │       ├── skills.js
│   │       ├── cp.js
│   │       ├── experience.js
│   │       ├── education.js
│   │       ├── contact.js
│   │       └── footer.js
│   └── projects/                    # Compressed project screenshots (WebP/JPEG)
└── data/
    ├── config.json                  # Site URL, active theme, Formspree endpoint, section order
    ├── profile.json                 # Name, roles, tagline, biography, CV path, contact, social links
    ├── projects.json                # Showcase projects, descriptions, tech tags, links, images
    ├── skills.json                  # Categorized technical skill groups
    ├── cp.json                      # Competitive programming metrics, platform ratings, contests
    ├── experience.json              # Work and mentoring experience entries
    └── education.json               # Academic degree, CGPA, and completed coursework groups
```

---

## Local Preview

Because the site loads ES modules (`<script type="module">`) and fetches `/data/*.json` over HTTP, opening `index.html` directly via the `file://` protocol is blocked by browser CORS restrictions. Serve the repository root over a local HTTP server instead:

```bash
python3 -m http.server 8000
```

Then open:

- Portfolio: `http://localhost:8000/`
- Content manager: `http://localhost:8000/admin/`

Alternative single-command static servers if Node.js is installed:

```bash
npx serve . -l 8000
```

No `npm install` or build command is required.

---

## Data Files Summary

| File | Purpose |
|---|---|
| `data/config.json` | Canonical `siteUrl`, active `theme` name, optional `formspreeEndpoint`, GitHub repository target (`owner`, `repo`, `branch`), and ordered `sections` visibility list. |
| `data/profile.json` | Full name, highlighted name token, short brand name, role titles, hero tagline, location, portrait metadata, CV path, biography paragraphs, core highlights, contact details, and social profile links. |
| `data/projects.json` | Ordered list of portfolio projects including title, short summary, Markdown long description, technology tags, filter category, live/source URLs, featured flag, date, and image paths. |
| `data/skills.json` | Skill categories (`Programming Languages`, `Core Concepts`, `Algorithmic Techniques`, `Databases`, `Tools`), associated icon keys, and item arrays. |
| `data/cp.json` | Competitive programming overview, aggregate problem/contest counts, online judge profile cards (Codeforces, CodeChef, AtCoder, LeetCode), regional/inter-university contest records, and judge list. |
| `data/experience.json` | Professional and mentoring roles, organization names, date ranges, `current` status flags, summaries, bullet points, and technologies. |
| `data/education.json` | University degree details, enrollment status, CGPA and semester note, and grouped academic coursework. |

---

## Documentation

Refer to [DOCS.md](DOCS.md) for complete operational instructions, including:

1. Deploying and configuring GitHub Pages (including custom domains).
2. Creating a repository-scoped fine-grained GitHub Personal Access Token.
3. Understanding the `/admin` security model and using every editor in `/admin`.
4. Connecting a Formspree contact endpoint (and how the `mailto:` fallback operates).
5. Customizing color palettes, fonts, and CSS design tokens in `assets/css/themes.css`.
6. Evaluating Decap CMS (GitHub backend) as an alternative no-code option.
7. Responsiveness, accessibility, Lighthouse verification checklist, and troubleshooting.
