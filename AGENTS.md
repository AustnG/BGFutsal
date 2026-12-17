# BGFutsal.com Project Guidelines

- **No Em Dashes**: Never use em dashes (U+2014) anywhere in code comments, UI copy, headings, labels, or documentation. Use commas, colons, parentheses, or standard hyphens instead.
- **Design System**: Crisp broadcast light theme (`#F8FAFC` canvas, `#FFFFFF` surface, `#0A1526` ink) using Pitch Emerald Green (`#059669`) for primary interactive accents and Division A, and League Blue (`#2563EB`) for Division B. Keep tabular numbers (`tabular-nums`) on all scores, times, and standings cells.
- **Data Source**: Live published CSV endpoints from the `BGFutsal Database` Google Sheet (`Seasons`, `Divisions`, `Teams`, `Season_Teams`, `Matches`, `Honors`, `News`), with `localStorage` caching and `src/data/fallbackSnapshot.json` fallback.
