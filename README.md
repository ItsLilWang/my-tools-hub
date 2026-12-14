# 🛠️ My Tools Hub

A collection of personal utility tools and mini-applications built to optimize workflows. Designed with a consistent **Dark Neumorphism** UI for a clean, modern, and distraction-free experience.

## 🌟 Available Tools

### 1. [FontLab](./tools/font-lab/index.html)

A lightning-fast font tester designed for creators and UI/UX designers.

- Real-time typography preview.
- Supports Google Fonts and custom fonts.
- Neumorphic controls for font size, weight, and ratio testing.
- Export font combinations easily.

### 2. [Ratio Calculator](./tools/ratio-calculator/index.html)

Quickly calculate missing values for A:B = C:D ratios. Perfect for resizing and scaling.

- Calculate missing values instantly from 3 inputs.
- Quick action with 'Enter' key support.
- Smart error handling (prevents division by zero).
- Clean Neumorphic input fields and result highlight.

### 3. [Case Converter](./tools/case-converter/index.html)

Convert any text between common casing styles in one click.

- Sentence case, lower case, UPPER CASE, Capitalized Case, Title Case.
- Fun formats: aLtErNaTiNg cAsE and InVeRsE CaSe.
- Live re-conversion as you type, with char/word counter.
- One-click Copy button with instant feedback.

### 4. [URL Extractor](./tools/url-extractor/index.html)

Extract every URL from plain text in seconds.

- Detects `http://`, `https://`, `ftp://`, and `www.` links automatically.
- Strips trailing punctuation and normalizes `www.` URLs.
- Optional deduplication toggle with live extraction as you type.
- Copy all results in one click.

### 5. [Password Generator](./tools/password-generator/index.html)

Create strong random passwords with full control over length and character types.

- Adjustable length from 4 to 128 characters.
- Toggle uppercase, lowercase, numbers, and symbols.
- Uses `crypto.getRandomValues` for secure randomness.
- Strength estimate, show/hide toggle, and one-click copy.

### 6. [Prompt Library](./tools/prompt-library/index.html)

Collect and manage creative prompts in a small personal library.

- Browse prompt cards with preview images, tags, and pins.
- Add, edit, duplicate, and delete prompt entries.
- Export/import JSON backups (merge or replace).

### 7. [Story Builder](./tools/story-builder/index.html)

Create structured story briefs and AI prompts for short fiction.

- Build character cards, plot beats, and emotional arcs.
- Live AI-ready prompt, one-click Copy Prompt / Copy Brief.
- Uses the shared Dark Neumorphism theme for consistent UI.

### 8. [Read Aloud](./tools/read-aloud/index.html)

Distraction-free reader for TTS plus a Vietnamese → English practice mode.

- Reader mode shows only your text, so Edge Read Aloud skips UI labels.
- Translate Vietnamese ⇄ English with a flag switch. With a Gemini API key (stored only in your browser) translations are natural, with Casual / Neutral versions and short notes; without a key or on AI errors it falls back to Google (then MyMemory).
- Quick clear buttons, so no more Ctrl+A → Delete.
- Vietnamese shorthand (t, m, ko, đc…) is expanded before Google translation; built-in key/model check in settings.
- Mimic (shadowing) practice: English split into short chunks, listen → your turn → next, with repeat and pause controls.
- Click any word to see its IPA (built-in ~40k-word US dictionary, works offline) plus a short definition when online.
- Speak with browser voices (Edge Natural voices preferred), adjustable speed.
- Recent translation history, click to replay.

### 9. [MyMark](./tools/mymark/index.html)

Private bookmark board, ported from a Next.js app to a single static tool.

- Masonry grid (up to 5 columns) with thumbnails, tags, search, Newest / Most viewed sorting.
- Vietnamese-friendly tag autocomplete (type without accents, Enter picks the top suggestion).
- Password lock: data is encrypted with AES-GCM (PBKDF2 key) in localStorage — forgetting the password means resetting all bookmarks.
- Change password (min 8 chars). Export = encrypted `vault.dat` backup; import accepts hand-written `.json` or `.dat` (merge, skips duplicate URLs; asks for the file's password if it differs).
- Auto-sync via a Cloudflare Worker + KV (`mymark-sync`): the password also derives a separate access token (PBKDF2, salt `mymark-sync-auth-v1`) — the Worker only stores its SHA-256 hash (`AUTH_HASH` secret) and only ever sees the encrypted vault. Pull on unlock / tab focus, debounced push after each change; newest `savedAt` wins, and the Worker keeps the previous copy as `vault_prev`. A fresh/incognito browser only needs the password.
- Paste a URL in the add form → the Worker's `/meta` route fetches the page and fills title + thumbnail (og/twitter tags, YouTube thumbnail direct); fields typed by hand are never overwritten.
- Worker source lives in `tools/mymark/worker/`: `worker.js` (paste into the Cloudflare dashboard; bindings: KV `VAULT_KV`, secret `AUTH_HASH`) and `mymark-hash-helper.html` (makes `AUTH_HASH` from a password, runs locally — needed again after changing the password).
- Duplicate warning: typing/pasting a URL that's already saved (ignoring http/https, www, trailing slash, #hash, utm_/fbclid/si params; youtu.be = youtube.com) shows a warning with a link to edit the old one; saving anyway asks first. Import uses the same rule.
- Find & replace (menu): bulk replace text in URL / thumbnail / title, case-insensitive, with a preview — e.g. a domain that changed its TLD.
- `mymark_decode.py`: decode a `.dat` back to plain JSON offline (`pip install cryptography`).

### 10. [Idea Bank](./tools/idea-bank/index.html)

Collect episode ideas from memes and funny posts.

- Each idea card holds one or more source links (auto icon for X, Reddit, TikTok, YouTube…) plus a quick memo.
- Tick ideas to copy only those, or copy every active idea as one formatted block for Claude.
- Mark ideas as Used to archive them; autosaves in localStorage with JSON export/import.

_(More tools coming soon...)_

## 🧩 Chrome Extensions

### [GitHub Watch](./extensions/github-watch/)

One-click popup for the `TT-Imex/oneflow` repo.

- Open PRs with per-workflow test status and a Merge button (with confirmation).
- Running Actions with current job/step, elapsed time and progress bar, plus recent runs.
- Org billing for the month, split by product, with month navigation.
- Icon badge shows running runs (yellow) or a failed last run (red).
- Install: `chrome://extensions` → Developer mode → Load unpacked → `extensions/github-watch`. Setup in its [README](./extensions/github-watch/README.md).

## 🎨 UI/UX DNA: Dark Neumorphism

This hub uses a shared design language across all tools:

- **Base Color:** Deep Dark `#18181b`
- **Accent Color:** Vibrant Red `#ef4444`
- **Component Style:** Flat, Pressed, and Floating soft shadows.

## 🚀 How to Add a New Tool

To maintain the design consistency, a Master Template is provided.

1. Copy the folder `template/` into `tools/` and rename it (e.g., `tools/new-tool/`).
2. Rename `index-template.html` to `index.html` (paths are already set for `tools/<name>/`).
3. Create `script.js`, then uncomment the `<script src="script.js">` line.
4. Add a card for the tool in the root `index.html`.

## 💻 Tech Stack

- HTML5 / CSS3 / JavaScript (Vanilla)
- [Tailwind CSS](https://tailwindcss.com/) via CDN (for rapid layout styling)
- [FontAwesome 6](https://fontawesome.com/) (Icons)

---

_Coded with ☕ and ❤️_
