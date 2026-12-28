# Meridian — Date Range Console

> A fixed-dimension machined-glass date-range and booking console featuring an elastic SVG selection ribbon, timezone-safe calendar math, live pricing telemetry, and optical lock confirmation.

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)

---

## Overview

Meridian pairs an interactive 6×7 calendar matrix with a recessed Stay Summary console inside an `820 × 510px` machined-glass chassis (collapsing cleanly to a single column below `860px`). Selecting dates stretches a spring-animated SVG ribbon across week rows while updating check-in/check-out readouts, nightly rate breakdowns, guest scaling, and a reservation lock-in workflow across dark obsidian and light alabaster themes.

## Features

- **Continuous Elastic SVG Ribbon** — `ElasticRibbonEngine` animates 6 independent-corner SVG row paths and glowing start/end caps with damped springs for live date selection, pointer hover previews, and keyboard roving previews.
- **Timezone-Safe Calendar Math** — Uses `Temporal.PlainDate` when available (falling back to `Date.UTC` epoch-day arithmetic) and UTC-anchored `Intl.DateTimeFormat` / `Intl.NumberFormat` formatters across a 12-month horizon (current month through `+11` months).
- **Availability Rules & Dynamic Pricing** — Blocks past dates and deterministic blackout dates (fixed offsets plus hashed bookings beyond 48 days) with an inline error, assertive `role="alert"`, and horizontal shake. Computes `$240` weekday / `$285` Fri–Sat rates, `$35` per extra guest above 2 (`1`–`6` guests), and a `$45` Studio Service fee.
- **Smart Quick Presets** — `Weekend` (next open Friday–Sunday), `5 Nights`, and `14 Nights` presets automatically skip blackout conflicts to select the next available span.
- **Optical Lock & Reservation Code** — Clicking **Lock Dates** runs a `340ms` verification state, sweeps an optical scan across the console, pulses the ribbon seal, and scrambles in a copyable `MRD-XXXX` reservation code chip with a **Modify** button to unlock.
- **Dual Themes & Accessibility** — Persists dark obsidian + amber-gold (default) and light alabaster + brushed-bronze themes in `localStorage` (`meridian-theme`) with cross-tab `storage` sync, cursor glare (`--mx`/`--my`, `--gx`/`--gy`), SVG `feTurbulence` grain, `prefers-reduced-motion`, and `forced-colors: active` support.

## Controls & Interactions

| Input / Control | Action |
| :--- | :--- |
| Click / tap dates | Sets check-in, completes the stay range, or re-anchors start when picking an earlier/same date |
| Hover date (with check-in set) | Previews the elastic ribbon span, nightly breakdown, and any blackout conflict live |
| `Today` / `←` / `→` buttons | Jumps back to the current month or steps between months within the 12-month window |
| `Weekend` / `5 Nights` / `14 Nights` | Finds and selects the next open preset span without blackout dates |
| `Clear` | Resets the selected dates and active preset |
| Guest `−` / `+` stepper | Adjusts guest count between `1` and `6` and recalculates nightly pricing |
| `Lock Dates` / `Modify` | Verifies and locks the stay with an optical scan sweep, or unlocks to edit |
| Reservation code chip (`MRD-XXXX`) | Copies the generated confirmation code to the clipboard when locked |
| `Light` / `Dark` theme pill | Switches between dark obsidian and light alabaster themes and persists to `localStorage` (`meridian-theme`) |
| `Arrow` keys / `Home` / `End` / `PageUp` / `PageDown` | Navigates days, weeks, row boundaries, and months across the ARIA grid with roving preview |
| `Escape` | Unlocks a confirmed reservation, or clears the active selection when unlocked |

## Project Structure

```text
meridian-date-range/
├── index.html   # Top bar, 6×7 calendar chamber, SVG ribbon defs, Stay Summary panel, and grain filter
├── style.css    # Dark/light custom properties, machined glass, roll/scan/shake keyframes, and responsive rules
├── script.js    # UTC/Temporal date math, availability/pricing engine, ElasticRibbonEngine, and UI controller
└── README.md    # Project documentation
```

## Getting Started

No build step or package installation required.

1. **Open directly**: Open `index.html` in any modern browser.
2. **Local server** (optional, from this folder):
   ```bash
   python -m http.server 8000
   ```
   Then open `http://localhost:8000`.

## Tech Stack

- **HTML5** — ARIA `role="grid"` / `role="row"` / `role="gridcell"` calendar matrix, inline SVG ribbon and `feTurbulence` grain filter, polite/assertive live regions, and Google Fonts (`Plus Jakarta Sans`, `JetBrains Mono`).
- **CSS3** — Dark/light CSS custom properties, `backdrop-filter` glass console, keyframe roll/slide/scan/shake animations, `@media (max-width: 860px)` and `400px` breakpoints, `prefers-reduced-motion`, and `forced-colors: active`.
- **JavaScript (ES6+)** — `ElasticRibbonEngine` spring physics, `Temporal.PlainDate` / `Date.UTC` calendar math, `Intl` formatters, `ResizeObserver`, Clipboard API, and `localStorage` persistence.
