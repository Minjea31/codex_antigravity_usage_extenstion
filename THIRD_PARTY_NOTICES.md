# Third-party notices

## MIT-licensed source

This project adapts the source of:

- **[DCAM1/codex-usage-extension](https://github.com/DCAM1/codex-usage-extension)**, the direct source of the GNOME 42 port and Korean interface. This adaptation starts from revision `c3ba2c8`. [MIT license at that revision](https://github.com/DCAM1/codex-usage-extension/blob/c3ba2c8/LICENSE).
- **kevinpita/codex-usage-extension**, revision
  `7db16662f37f20c2215ff6526d2e3487c51e2824`:
  <https://github.com/kevinpita/codex-usage-extension>
  - License at that revision:
    <https://github.com/kevinpita/codex-usage-extension/blob/7db16662f37f20c2215ff6526d2e3487c51e2824/LICENSE>
  - Preserved copyright notices:
    - Copyright (c) 2026 Haletran (original claude-usage-extension)
    - Copyright (c) 2026 Kevin Pita (openai-usage-extension fork)
- **Haletran/claude-usage-extension**, the upstream project identified by that fork:
  <https://github.com/Haletran/claude-usage-extension>
  - Upstream license checked on 2026-11-04:
    <https://github.com/Haletran/claude-usage-extension/blob/main/LICENSE>
  - Additional upstream notice preserved:
    - Copyright (c) 2026 Baptiste-Pasquier

The complete MIT permission and warranty notice is included in `LICENSE`.
Modifications in this distribution are also provided under the MIT license.
No upstream copyright or permission notice has been removed.

## UI inspiration credited by the upstream fork

The upstream README credits Dennis van der Stelt's **Claude Code Usage Monitor**
(<https://github.com/dvdstelt/ClaudeCodeUsage>) as UI inspiration and identifies
its license as GPL-2.0-or-later. That acknowledgement is preserved here.

No code, images, or other assets were imported from that GPL project as part of
this adaptation. This acknowledgement does not claim to relicense that project's
code or assets under MIT. Importing material from it would require a separate
license review and compliance with its applicable terms.

## Icon and product names

The bundled `codex-icon-22.png` is the Codex product icon used by the upstream
extension. It is included as a product identifier and remains subject to its
respective owner’s trademark and asset rights; it is not distributed under the
repository's MIT license.

The bundled `gemini-icon.png` is a PNG rendering of Google's Gemini product icon.
Wikimedia Commons lists the icon as public domain and identifies it as a trademark.
It appears here to identify the Gemini quota. [Icon source](https://commons.wikimedia.org/wiki/File:Google_Gemini_icon_2025.svg).

Codex, OpenAI, Gemini, and Antigravity belong to their respective owners.
This project does not claim affiliation, endorsement, or trademark rights.

## System libraries

GNOME Shell, GJS, GLib, GTK, libadwaita and libsoup are supplied by the operating
system. Their implementations and binaries are not bundled in this repository;
their own licenses continue to apply to those system components.

## Review scope

The publication review checked the upstream license notices, the files included
in this distribution and changes made for this adaptation. It is not an
independent authorship audit of every historical upstream contribution and does
not provide a guarantee about unknown third-party claims.
