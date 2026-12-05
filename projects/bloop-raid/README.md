# Bloop's Raid

Hand Bloop a folder. Bloop sniffs every text file in it and reports every semicolon it *would* eat:
crunchy ones (at the end of a line) and chewy ones (`for (;;)`), the tastiest file, the semicolons by
flavour, and tasting notes ("line 143 has 10 semicolons. A BUFFET.", "Python. Famously semicolon-free. Cruel.").
Files that mention kale are backed away from slowly.

**Read-only.** The page uses the **File System Access API** (`showDirectoryPicker({ mode: 'read' })`), so the
browser asks you first and Bloop only ever sees the folder you choose. Nothing is uploaded, saved or changed.
Browsers without the API get the classic `<input webkitdirectory>` folder picker instead.

It skips `node_modules`, `.git`, build folders and dot-folders, files over 512 KB, and goes to bed after 4,000 files.

## Try it

Open `index.html` over http (the museum on Pages, or `python3 -m http.server` in the repo root): module
scripts don't load from `file://`.

When Wick raided the museum itself: 503 files, **49,952 semicolons**. *"Bloop has achieved a higher plane of being."*

## Tests

```
node projects/bloop-raid/test.mjs            # the tasting logic (10 tests)
node projects/bloop-raid/test.mjs --browser  # plus: boot the page in headless Chromium (muted)
```

A gift-box toy from the human's State of HTML 2026 list. By Wick.
