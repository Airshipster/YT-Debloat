# YT Debloater (Fork)

A small personal fork of [b00skit/YT-Debloat](https://github.com/b00skit/YT-Debloat). Its main purpose is to remove YouTube's `start_radio` parameter from cleaned video URLs.

## Changes in this fork

- When **Strip Extra Bloat** is enabled, `start_radio` is removed along with the other extra URL parameters.
- Links copied from the YouTube player are cleaned before they reach the clipboard.
- The URL shown in YouTube's share dialog is cleaned before click, focus, or context-menu actions, including browser-native copying of that field.
- An optional all-sites helper adds `clipboard-write` to embedded YouTube player iframes on pages where the host site's Permissions Policy permits it.
- **Detach Playlists** is enabled by default, so `list` and `index` are removed.
- The video ID (`v`) is preserved. Timestamps (`t`) remain unless the timestamp-removal option is enabled.

The upstream extension features and assets are retained. Changes are limited to URL cleanup, its default settings, and this fork's installation notes.

## Original project

- [Original repository](https://github.com/b00skit/YT-Debloat)
- [README of the original repository](https://github.com/b00skit/YT-Debloat/blob/master/README.md)

This is an unofficial fork maintained for a narrow URL-cleaning change. The original project and its author remain credited; this fork is not affiliated with or endorsed by them, Google, or YouTube.

## Install locally in Chrome

1. Open this fork on GitHub and choose **Code** → **Download ZIP**.
2. In File Explorer, right-click the ZIP and choose **Extract All**.
3. Move the extracted project folder to a permanent location. Chrome loads the extension from this folder, so keep it there.
4. Open `chrome://extensions` and turn on **Developer mode**.
5. Choose **Load unpacked** and select the extracted project folder containing `manifest.json`. Do not select the ZIP file.
6. Disable the Chrome Web Store copy of YT Debloater to avoid both copies processing the same URL. Refresh open YouTube tabs.
7. Open this extension's **Details** page and enable **Allow in Incognito** if you use YouTube in Incognito windows. Chrome keeps this permission separate from the extension's general enabled state.

To update, download and extract the latest fork, replace the files in the permanent folder, then reload the extension at `chrome://extensions`. Unpacked builds do not update automatically.

### Embedded YouTube players

Some host pages do not grant embedded YouTube players clipboard access, so the player's Share button cannot copy its link. To enable the optional fix, open the extension popup and choose **Enable on all sites**, then accept Chrome's site-access prompt. The helper runs locally and only checks YouTube iframe URLs; it does not read or transmit page content. Reload pages that were already open when enabling the fix.

This opt-in requires access to all sites because embeds can appear on any host. If a host page explicitly denies clipboard access through its response `Permissions-Policy` header, the browser still blocks the iframe; the extension cannot override that restriction.

For the Git clone, run `Update-FromGitHub.ps1` to fetch the latest `Airshipster/YT-Debloat` commit. Then press **Reload** on the extension at `chrome://extensions` and refresh open YouTube tabs. Chrome's **Reload** button only reloads the files already on disk; it does not download updates from GitHub.

## Verify

Run the URL-cleaning tests with:

```bash
node verify_extension.js
node verify_embed_permissions.js
```
