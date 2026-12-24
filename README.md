# Plainsight

**A Chrome extension for the last hour before a site goes live. It shows you what's wrong, on the page, element by element.**

Generated websites often look finished and aren't: pale grey text, buttons that go nowhere, a tab still called "Vite + React". Plainsight finds those on the page you're looking at, scrolls you to each one and says what to change.

[**Try it on a broken page, no install needed**](https://abhigyanchaturvedi02.github.io/plainsight/)

![A finding in the panel, with the matching text ringed on the page](docs/screenshot.png)

## What it checks

| | |
| --- | --- |
| **Reading** | Contrast (with the nearest colour that passes), very small text |
| **Using** | Tap targets under 24px, fields without labels, nameless buttons and links, missing image descriptions, heading order |
| **Launching** | Links that go nowhere, placeholder text, starter titles, missing description, language, viewport or share image, sideways scrolling, oversized images |

**Copy report** turns the results into a Markdown checklist you can send to a client.

## Install

1. [Download the zip](https://abhigyanchaturvedi02.github.io/plainsight/plainsight.zip) and unpack it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and pick the folder.
4. Open any site and click the toolbar button, or press `Alt+Shift+P`.

## Privacy

It uses `activeTab`, so it can read only the tab you click it on. It has no host permissions and makes no network requests.

## Details worth a look

- **It measures the rendered page, not the source.** Contrast comes from computed colours, blending see-through layers down to the first solid one.
- **It says when it doesn't know.** Text over a picture or gradient is counted as "check by eye" instead of being guessed at.
- **The suggested colour is the smallest change that passes**, found by bisection towards black or white.
- **One colour pair, one finding.** Twenty grey labels are one problem, because one CSS change fixes them all.
- **Sideways scrolling names a culprit**: the outermost element sticking out, not everything inside it.

## Architecture

```
src/audit/colour.ts  contrast and colour maths
src/audit/audit.ts   the checks and the Markdown report
src/audit/inject.ts  runs in the page and draws the ring
src/panel.ts         the results list, shared by the extension and the demo
extension/           manifest, toolbar button and side panel
site/                demo site with a deliberately broken page
```

The panel talks to a small `Host` interface. The extension implements it with `chrome.scripting`, and the demo with an iframe, so both run the same code.

## Develop

```bash
npm install
npm run check    # lint, 12 tests, type check and build
```

Load `dist/extension` in Chrome. The unit tests use a simulated DOM with no layout, so sizes and overflow were checked in a real browser instead.

## Limits

Automated checks catch only part of what makes a page accessible. Try it with a keyboard and a screen reader too. It checks the page as it is now, so open menus and dialogs before checking them.

## Licence

MIT
