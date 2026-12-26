---
name: "Token Analytics — Warm Editorial Dark"
version: "1.0.0"
colors:
  canvas: "#191816"
  surface-recessed: "#141311"
  surface-card: "#201F1C"
  surface-hover: "#272521"
  border-subtle: "rgba(243, 240, 228, 0.085)"
  border-strong: "rgba(243, 240, 228, 0.14)"
  ink-primary: "#F3F0E4"
  ink-secondary: "#C4BEB0"
  ink-muted: "#8E897B"
  accent-primary: "#D97757"
  accent-primary-soft: "rgba(217, 119, 87, 0.14)"
  viz-input: "#5B9BD5"
  viz-cache: "#6BB88A"
  viz-output: "#D97757"
  status-good: "#6BB88A"
  status-warn: "#DF9B57"
  status-error: "#E06B58"
typography:
  font-sans: "system-ui, 'Segoe UI', 'Microsoft YaHei UI', sans-serif"
  font-mono: "'Google Sans Code', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
  kpi-value:
    fontFamily: "{typography.font-sans}"
    fontSize: "26px"
    fontWeight: "600"
    lineHeight: "1.15"
    letterSpacing: "-0.025em"
  section-title:
    fontFamily: "{typography.font-sans}"
    fontSize: "13px"
    fontWeight: "600"
  label-meta:
    fontFamily: "{typography.font-sans}"
    fontSize: "11px"
    fontWeight: "500"
    letterSpacing: "0.02em"
spacing:
  page-x: "16px"
  page-y: "14px"
  card-pad: "14px 16px"
  grid-gap: "10px"
  control-gap: "6px"
roundedCorners:
  card: "10px"
  control: "8px"
  pill: "6px"
  heatmap-cell: "3px"
---

## Overview
Architectural Warm Minimalism tailored for high-density local telemetry inside Antigravity. Inspired by Claude's calm dark editorial palette (`#191816` canvas, `#201F1C` flat hairline cards, `#D97757` terracotta accent), eliminating GPU-heavy blurs and visual noise so data reads instantly.

## Color & Elevation Principles
- **Flat hairline elevation over shadows:** Separate `{colors.canvas}` (`#191816`), `{colors.surface-recessed}` (`#141311`), and `{colors.surface-card}` (`#201F1C`) with `1px` `{colors.border-subtle}` borders. Avoid `backdrop-filter: blur()` and heavy drop shadows inside embedded iframes for instant tab-switch responsiveness.
- **Restrained Accent:** `{colors.accent-primary}` (`#D97757`) is reserved for active primary selections, output series, and peak heatmap steps.
- **Balanced Data Viz Trio:** Input (`#5B9BD5`), Cache (`#6BB88A`), Output (`#D97757`) keep moderate saturation so 100% stacked bars stay legible in prolonged dark-room use.

## Typography & Numerals
- Use `{typography.font-sans}` with `font-variant-numeric: tabular-nums` on every metric, percentage, delta, and table cell so values align vertically without jitter during updates.
- Default primary KPI metric is **Total Tokens**, positioned first in the segmented metric switcher.

## Performance Guardrails
- Never block initial paint on synchronous SQLite scans: hydrate cached snapshot immediately (`< 5ms`) and revalidate in the background.
- Cache static assets in memory (invalidated by `mtimeMs`) and coalesce backend analytics calls with a short TTL cache (`2.5s`).
- Throttle focus/visibility metadata pings to `>= 30s` and keep CSS transitions GPU-cheap (`opacity`, `background-color`, `border-color`, `color`).
