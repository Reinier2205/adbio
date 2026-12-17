---
inclusion: manual
name: adbio-sync
description: Use when the user says "adbio sync" or asks to add new apps/folders to the adbio home page (index.html) or TravelGames index. Scans for files changed since the last run date and adds cards for anything new.
---

# ADBio Sync — Add New Apps to Home Page and TravelGames

When triggered, scan the repo for new apps and HTML files added since the **last sync date** stamped below, then add cards for them in the correct index file.

---

## Last sync: 2025-07-18

---

## Scope

Two index files to keep up to date:

| Index | Path | Covers |
|-------|------|--------|
| **ADBio home** | `index.html` (repo root) | Top-level app folders and standalone HTML files at root |
| **TravelGames** | `TravelGames/index.html` | HTML files inside `TravelGames/` |

---

## Step 1 — Find what's new

Run the following to find files changed or added since the last sync date:

```bash
git log --since="LAST_SYNC_DATE" --diff-filter=A --name-only --pretty=format: -- "*.html" "*/index.html"
```

Replace `LAST_SYNC_DATE` with the date on the **Last sync** line above.

Also check for new top-level folders:

```bash
git log --since="LAST_SYNC_DATE" --diff-filter=A --name-only --pretty=format: | grep -E "^[^/]+/index\.html$"
```

Skip files that match any of these patterns — they are templates, prototypes, or internal pages:
- `gamestyle.html` — template
- `mygames.html` — duplicate index
- `grokttt.html`, `bjack.html` — superseded by a newer version already linked
- `404.html`
- Any file already linked in the target index

---

## Step 2 — ADBio home page cards

Add a card to `index.html` for:
- Any new **top-level folder** that has an `index.html` or a named entry file
- Any new **standalone `.html` file** at the repo root (except `404.html`)

**Do not add** to the home page:
- Files inside `TravelGames/` — those go in TravelGames/index.html instead (the home page has one card for TravelGames as a whole)
- Cloudflare Worker deployments that don't serve from `adbio.pages.dev` — link to their actual domain with `target="_blank" rel="noopener"`

### Home page card structure

```html
<!-- [AppName] -->
<a href="[URL]" class="app-card" role="listitem" aria-label="[AppName] — [one-line description]">
  <div class="app-card-icon">
    <img src="images/[name].svg" alt="" aria-hidden="true" onerror="this.src='https://placehold.co/56x56/[bg]/[fg]?text=[Initials]'">
  </div>
  <div class="app-card-body">
    <div class="app-card-name">[AppName]</div>
    <div class="app-card-tag">[Short subtitle]</div>
    <span class="cat-pill cat-[category]">[Category]</span>
    <p class="app-card-desc">[1–2 sentence description]</p>
  </div>
  <span class="app-card-chevron" aria-hidden="true">›</span>
</a>
```

**Category pills** — pick one:
- `cat-games` / `Games`
- `cat-tools` / `Tools`
- `cat-platform` / `Platform`
- `cat-service` / `Service`
- `cat-fitness` / `Fitness`

**Icon SVGs** go in `images/` at repo root. Size: `viewBox="0 0 56 56"`, `rx="13"`. Palette: forest green `#2C5F4F` / `#1F4438`, gold `#F4C753` / `#d4af37`, cream `#FAF9F6`. Use a diagonal `linearGradient` for the background, gold border stroke, meaningful iconography, short label at bottom in Arial Black `font-size="5"–"6"`.

After adding cards, **update the hero stat** (currently `15`) to the new total count of `.app-card` elements.

---

## Step 3 — TravelGames cards

Add a card to `TravelGames/index.html` for each new `.html` file in `TravelGames/` (excluding `index.html` and the skip list above).

### Section placement

| Section | id | What goes here |
|---------|----|----------------|
| Games | `id="games"` | Dice, cards, board games, strategy, competitive play |
| Tools | `id="tools"` | Timers, speed monitors, levelling tools, calculators, recipe managers, navigation/compass |

If a file is a vanity page, animation, or non-interactive experience with no clear game/tool purpose, use Tools as the fallback.

### TravelGames card structure

```html
<a href="https://adbio.pages.dev/TravelGames/[filename].html" class="game-card">
  <img src="./images/[name].[ext]" alt="[Title] — [one-line description]" class="game-card-image" onerror="this.src='https://placehold.co/100x100/0a4821/d4af37?text=[Fallback]'">
  <button class="info-btn" aria-label="Show game info" type="button">?</button>
  <h3>[Title]</h3>
  <p>[Short tagline]</p>
  <div class="game-card-description" role="dialog" aria-modal="true" aria-label="[Title] details">
    <button class="close-desc" aria-label="Close">&times;</button>
    <span>[Full description — 1–2 sentences for the info overlay]</span>
  </div>
</a>
```

**Icon SVGs** go in `TravelGames/images/`. Size: `viewBox="0 0 100 100"`, `rx="12"–"14"`. Palette: deep forest green `#0a4821`, dark burgundy `#2a1a1f`, gold `#d4af37` / `#ffd700`, cream `#fff8e1`. Use a diagonal `linearGradient`, gold border, meaningful iconography, short label at bottom around `y="95"` in Cinzel or Arial Black `font-size="7"–"10"` `fill="#d4af37"`. Prefer `.svg`; fall back to existing `.png` if one already matches.

---

## Step 4 — Encoding rules

When writing or editing either index file:
- Use `&times;` for × in close buttons, never the raw character
- Use `—` for em dashes in text, never `—` or the raw character
- Emoji in HTML text must use HTML decimal entities (e.g. `&#127922;` for 🎲), not raw emoji — raw emoji corrupt on some editors

---

## Step 5 — Update the last sync date

After completing all additions, update the **Last sync** line at the top of this file to today's date in `YYYY-MM-DD` format.
