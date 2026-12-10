# matthisphotography.co.za

A static portfolio site fed straight from darktable. No build step: the page reads
`site.json` (your words) and `photos/manifest.json` (written by darktable).

## Everyday use

1. **Tag** photos in darktable with `website|<gallery name>`, for example
   `website|Birds` or `website|02 Big cats`. A leading number sets the gallery order
   and is hidden on the site. A photo can be in several galleries.
2. Tag your best few `website|featured`: one of them is the big photo on the home page.
3. **Poems:** in the metadata editor, the **title** is the poem's title and the
   **description** is the poem. Press **Ctrl+Enter** for a new line, then click **apply**.
   A photo with a poem gets a facing page; one without is shown on its own.
   Optional: a `places|<somewhere>` tag is typed under the print as its location.
   Optional chapter intro: add a few lines under `intros` in `site.json`.
4. **Select** the photos (tip: in the collections module, collect by tag `website`),
   open the **export** module, set *target storage* to **publish to website**, format
   **JPEG**, quality about 85, then **export**.

darktable copies the JPEGs into `photos/img/`, rebuilds the manifest from every
website-tagged photo in your library, deletes photos you have untagged, then commits
and pushes. The live site updates about a minute later.

Changed only tags, titles or captions? Click **rebuild & push without exporting** in
the export module instead (no re-export needed). Removing a photo from the site =
remove its `website|...` tag, then rebuild.

## Change the words

Edit `site.json` (headline, tagline, chapter intros, about paragraphs, email, links), save, then click
**rebuild & push without exporting** in darktable, or commit and push with Git.

## One-time setup (Windows)

1. Install Git: `winget install --id Git.Git -e` (or from git-scm.com).
2. Clone this repo, e.g. `git clone https://github.com/TimMatthis/matthisphotography-.git "%USERPROFILE%\Documents\matthisphotography"`.
3. Right-click `setup.ps1` > **Run with PowerShell**. It installs the darktable script to
   `%LOCALAPPDATA%\darktable\lua`, registers it in `luarc` and checks GitHub access.
4. Restart darktable. In the export module pick **publish to website** and set the
   site folder to the cloned folder.
5. Privacy tip for wildlife: in the export module's preferences (the cog > *preferences*),
   untick **geo tags** so GPS positions are not published.

## Hosting

GitHub Pages serves the `main` branch at the domain in `CNAME`. DNS for
`matthisphotography.co.za` lives at Afrihost:

| Host | Type  | Value                 |
|------|-------|-----------------------|
| @    | A     | 185.199.108.153       |
| @    | A     | 185.199.109.153       |
| @    | A     | 185.199.110.153       |
| @    | A     | 185.199.111.153       |
| www  | CNAME | timmatthis.github.io. |

Remove any old records pointing at Adobe Portfolio for `@` and `www`.
