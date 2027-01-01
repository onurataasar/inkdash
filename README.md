# Inkdash

A desktop ebook reader built for reading fast. Add EPUB, PDF and TXT files to your library, then read them one to three words at a time with a coloured focus letter, or as normal pages.

Everything stays on your computer. There is no account, and the app sends nothing anywhere.

## Reading

**Fast** shows words in one fixed spot, so your eyes do not have to move. Set the speed from 100 to 1000 words a minute. When you pause, the text around your place appears, and clicking a word moves you there.

**Pages** shows the book as text pages, or a PDF's original pages. Both modes share one place in the book, so you can switch at any time.

| Key | Fast | Pages |
| --- | --- | --- |
| Space | Play or pause | Next page |
| Left, Right | Back or forward one sentence | Previous or next page |
| Up, Down | Faster, slower | Previous or next page |
| 1, 2, 3 | Words at once | |
| M | Switch mode | Switch mode |
| C | Contents | Contents |
| F | Full screen | Full screen |
| Esc | Pause, then back to the library | Back to the library |

Copy-protected (DRM) books cannot be opened. Scanned PDFs without text open in Pages only.

## Development

You need Node.js 22 or newer.

```sh
npm install
npm start          # build and run
npm test
npm run typecheck
npm run dist       # Windows installer, in release/
```

No keys or environment files are needed.

| Folder | What is in it |
| --- | --- |
| `src/core` | File import, the book model and fast-mode timing. No Electron in here. |
| `src/ui` | The React interface |
| `src/platform` | The storage interface the app relies on |
| `electron` | The desktop window and file storage |

Every format is converted to one book model, and a place in a book is a single word number. Audio, sync and a phone app are planned to build on that.

## Licence

[AGPL-3.0-or-later](LICENSE). Bundled fonts (Atkinson Hyperlegible Next, Literata) are under the SIL Open Font License.
