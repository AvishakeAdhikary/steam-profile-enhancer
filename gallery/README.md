# Community gallery

Each folder here is one design shown on the site's **Gallery** page.

```
gallery/<slug>/
  entry.json     title, author, tool, tags, description, licence, date
  project.spe    the project, exported from the Library
  preview.png    optional (gif, png, jpg or webp, up to 4 MB); otherwise the project's thumbnail is used
```

`entry.json`:

```json
{
  "title": "Neon night",
  "author": "your-name",
  "tool": "designer",
  "tags": ["neon", "purple"],
  "description": "Up to 280 characters.",
  "license": "CC0-1.0",
  "added": "2026-12-10"
}
```

- **slug**: 2–48 characters of `a–z`, `0–9` and `-`.
- **tool**: `designer`, `character`, `workshop`, `artwork`, `featured`, `screenshot`, `video-showcase` or `guide-cover`. It must match the tool the project was made in.
- **license**: `CC0-1.0` or `CC-BY-4.0`.
- **project.spe**: up to 15 MB. It may hold only images and video.

## Sharing a design

1. In the app, save your work with **save to library**.
2. Open **Gallery → share yours**, fill in the form and download the submission zip.
3. Open the GitHub issue form from the same dialog and drag the zip into it.

A maintainer reviews the issue. Adding the `gallery:approved` label runs `.github/workflows/gallery.yml`, which unpacks the zip, validates it and opens a pull request. When the pull request is merged, the site redeploys with the new design.

Contributors can also open a pull request that adds a folder directly. The **Gallery** workflow validates every pull request that touches `gallery/`.

## For maintainers

- `npm run gallery:check` validates every entry; `node scripts/build-gallery.mjs --check gallery/<slug>` checks one.
- The bot needs **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests** turned on, and the labels `gallery` and `gallery:approved` to exist.
- Before approving, open the preview and the project, and check that the submitter could have made it: no copyrighted art they don't own, no personal information.
