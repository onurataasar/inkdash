# Inkdash landing page

Plain HTML, CSS and JavaScript, with no build step. It loads nothing from other sites, and has no cookies. Visits are counted by Vercel Web Analytics. Meant for https://inkdash.onurata.com.

To look at it, run `npx serve site` in the repository's main folder.

## Putting it online
On Vercel, import this repository as a new project, set **Root Directory** to `site` and **Framework Preset** to Other. Then add the domain `inkdash.onurata.com` under Settings, Domains. Vercel shows the DNS record to add.

## Keeping it up to date
- **A new version:** change the version, file size and both download links in `index.html`, and the version and size in `lang.js`. Old links keep working, and installed copies update themselves. Only describe what is in the released version.
- **Privacy:** `privacy/index.html` has both languages in the page. The Microsoft Store links to it. Change it when the app starts to send or keep something else.
- **Stores:** store badges and logos may only be used once the app is in that store, so the page names the stores and uses plain device icons. When Inkdash is in a store, swap in its official badge with the link.
- **Themes:** `tokens.css` is a copy of `src/tokens.css`.
- **Screenshots:** `img/` has pictures of versions 0.6.0 and 0.7.0. The covers in the library pictures are our own designs, some for free classics and a few for modern titles; do not use publishers' covers. A language with `pictures: true` in `lang.js` has its own, such as `library-tr.webp`.

## Visitor numbers
Both pages load Vercel's own script from `/_vercel/insights/`. That address only exists once Web Analytics is enabled for the project in the Vercel dashboard, and the site has been deployed after that. Anywhere else, such as on your computer, the script is not found and nothing is counted. The numbers are under Analytics in the dashboard.

`privacy/index.html` says what is collected. If you add events, such as clicks on a button, or change the service, change that text in both languages. This is only about the website: the app has no analytics.

## Languages
English is the text in `index.html`. Other languages are in `lang.js`, which lists each English text with its translation, so **a change to the English text needs the same change there**. The browser console names texts without a translation.

To add a language, copy the `tr` block in `lang.js`, and add a `hreflang` line in `index.html`. Visitors get their browser's language, and the page remembers a choice they make. `?lang=tr` opens a language directly.

## The coloured letter in the demo
`data-colour` on `#player` in `index.html` sets the demo's word style. To drop the one-letter style, set it to `all` and delete the two Colour buttons. Then replace `img/share.png`, the picture shown when the page is shared, which has the same style.
