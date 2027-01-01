# Inkdash landing page

Plain HTML, CSS and JavaScript, with no build step. It loads nothing from other sites and has no tracking. Meant for https://inkdash.onurata.com.

To look at it, run `npx serve site` in the repository's main folder.

## Putting it online
On Vercel, import this repository as a new project, set **Root Directory** to `site` and **Framework Preset** to Other. Then add the domain `inkdash.onurata.com` under Settings, Domains. Vercel shows the DNS record to add.

## Keeping it up to date
- **A new version:** change the version, file size and both download links in `index.html`. Old links keep working, and installed copies update themselves. Only describe what is in the released version.
- **Themes:** `tokens.css` is a copy of `src/tokens.css`.
- **Screenshots:** `img/` has pictures of version 0.4.0, showing public domain books.

## The coloured letter in the demo
`data-colour` on `#player` in `index.html` sets the demo's word style. To drop the one-letter style, set it to `all` and delete the two Colour buttons. Then replace `img/share.png`, the picture shown when the page is shared, which has the same style.
