# chuanban-antigravity-theme-patch (Patched Edition)

[![Upstream](https://img.shields.io/badge/Upstream-Anarcadia%2Fchuanban--antigravity--theme--patch-blue?logo=github)](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)
[![Version](https://img.shields.io/badge/version-6.3.17-3D6470.svg)](https://github.com/dontblameitonme/chuanban-antigravity-theme-patch)
[![Antigravity](https://img.shields.io/badge/Antigravity-2.40.1%2B-3F6E7A.svg)](https://github.com/dontblameitonme/chuanban-antigravity-theme-patch)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

> This repository is a custom patched edition of [chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch), preserving native Antigravity fonts (`Google Sans Flex` / `Google Sans Code`), defaulting to the English UI, restoring native input box styling, simplifying the context metrics pill, and adjusting the `claude-warm` dark palette.

## Installation

### Manual

```bash
git clone https://github.com/dontblameitonme/chuanban-antigravity-theme-patch.git
cd chuanban-antigravity-theme-patch
node install.mjs install
node install.mjs verify
```

### AI Agent Prompt

```text
Clone https://github.com/dontblameitonme/chuanban-antigravity-theme-patch.git, read SKILL.md, then run `node install.mjs install` and `node install.mjs verify`.
```

## Differences from Upstream

| Component | Upstream Default | Patched Edition | Override |
| :--- | :--- | :--- | :--- |
| UI Language | Chinese (1,965 i18n keys) | English (`Token Analytics` label preserved) | `user/config.json`: `"modules.i18n": false`, `"installedLocale": "none"` |
| Typography | Anthropic Serif + Sarasa Mono Slab | Native `Google Sans Flex` & `Google Sans Code` | `user/custom.js`: `cleanFontFaces()`, `stripCustomOverrides()` |
| Input Box | 2px wax-seal border | Native composer styling | `user/config.json`: `"modules.composerWaxSeal": false`, stripped in `user/custom.js` |
| Metrics Pill | Left divider + theme font | No left divider, `12px` `system-ui` font | `user/custom.css`: `border-left: none !important; font-family: system-ui` |
| Dark Palette | `onyx` + 2px left bar | `claude-warm` (`#191816` / `#131210`) | `user/config.json`: `"darkPreset": "claude-warm"`, `user/custom.css` |

## Upstream Features & Screenshots

Retains upstream theme presets (`morandi`, `absolutely`, `claude-warm`, `onyx`, `native`), SQLite context metrics across split panes / `/btw` / subagent tabs, read-only token analytics in Settings, and the Windows keep-alive scheduled task.

- Morandi Workbench: ![Morandi Workbench](assets/preview-morandi-workbench.png)
- Theme & Language Switcher: ![Theme & Language Switcher](assets/preview-theme-lang-switcher.png)
- Absolutely! Workbench: ![Absolutely! Workbench](assets/preview-absolutely-workbench.png)
- Dark Workbench: ![Dark Workbench](assets/preview-dark-workbench.png)

## Documentation

- [PATCHES.md](PATCHES.md): Custom patch notes and upstream merge checklist.
- [SKILL.md](SKILL.md): Architecture, CLI commands (`doctor`, `install`, `verify`, `relaunch`, `rollback`, `uninstall`), and customization options.
- [CHANGELOG.md](CHANGELOG.md): Upstream changelog.

## License

[MIT License](LICENSE)
