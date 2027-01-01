# Inkdash

A desktop ebook reader built for reading fast. Add EPUB, PDF and TXT files to your library, then read them one to three words at a time with one letter coloured to hold your eye, or as normal pages.

Your books and everything about your reading stay on your computer. There is no account. The app asks GitHub whether there is a newer version, which you can turn off in the settings. If you open Free books, it fetches Project Gutenberg's list of books, the covers of the books you see and the books you add; what you search for stays on your computer. Nothing is looked up by itself: only when you press Look up does the selected word go to Wikipedia and Wiktionary, and only Search the web and Google Translate open your browser with it.

## Reading

**Fast** shows words in one fixed spot, so your eyes do not have to move. Set the speed from 100 to 1000 words a minute. When you pause, the text around your place appears, and clicking a word moves you there. Drag the word to put it where you like, or show the book page next to it.

**Pages** shows the book as text pages, or a PDF's original pages. Both modes share one place in the book, so you can switch at any time. Click a word in Pages to read on from there.

| Key | Fast | Pages |
| --- | --- | --- |
| Space | Play or pause | Next page |
| Left, Right | Back or forward one sentence | Previous or next page |
| Up, Down | Faster, slower | Previous or next page |
| 1, 2, 3 | Words at once | |
| P | Show the page next to the word | |
| S | Save the sentence | Save the sentence or selection |
| B | Bookmark | Bookmark |
| A D | Back or forward word by word (also , and .) | |
| Page Up, Page Down | Back or forward one page | Turn the page |
| Mouse wheel | Speed while playing, word by word while paused | Turn the page |
| L | Look up the word | Look up the selection |
| O | Ambient sounds on or off | Ambient sounds on or off |
| N | Show or hide the map of the book | Show or hide the map of the book |
| T | Keep the text visible while playing | |
| Ctrl+F | Search in the book | Search in the book |
| M | Switch mode | Switch mode |
| C | Contents | Contents |
| F | Full screen | Full screen |
| Esc | Pause, then back to the library | Back to the library |

Copy-protected (DRM) books cannot be opened. Scanned PDFs without text open in Pages only.

Saved sentences and bookmarks of all books are under Saved in the library. Stats shows words, speed and streaks.

## Pace

Fast mode spends more time on hard sentences and less on easy ones, measured against the rest of the same book, so the average stays at the speed you chose. Pausing opens the page with your sentence marked, and playing goes on from the start of that sentence. Both can be changed in the settings.

## Sounds and lookup

Rain, a fireplace, a café, waves, wind and soft noise can play while you read, one at a time or two mixed. They come with the app and fade out when you stop.

Select a word or a name, in the page or in the text below the word, to see what Wiktionary and Wikipedia say about it, or to search for it in your browser. The answer is in the language of the app, whatever the book is in: with the app in Turkish, an English word gets its Turkish meaning. When there is none, you get the entry in the book's language, and a button for Google Translate.

## Game controllers

Xbox, PlayStation, Switch Pro and 8BitDo controllers work once you press a button on them. Hold the right trigger to read: the harder you press, the faster the words come. The other buttons are shown at the bottom of the window and in the settings, with the names printed on your controller.

## Themes

Inkdash, Press, Marker, Paper and Night. They live in `src/tokens.css`, one block of colours each.

## Languages

English and Turkish. The app starts in the language of your computer, and you can pick one in the settings. All its text is in `src/text`; [CONTRIBUTING.md](CONTRIBUTING.md) says how to add a language.

## Development

You need Node.js 22 or newer.

```sh
npm install
npm start          # build and run
npm test
npm run typecheck
npm run dist       # Windows installer, in release/
npm run dist:store # Microsoft Store package, in release-store/ (on Windows)
```

No keys or environment files are needed.

To release, raise the version in `package.json`, then publish a release on GitHub with a new tag such as `v0.3.0`, or push the tag. GitHub builds the installer and attaches it, and installed copies update themselves from there.

The Microsoft Store has a copy of its own, set up in `electron-builder.store.yml`. It has no updater, because the Store updates it. Every build makes the package as `inkdash-store`, to be uploaded in Partner Center by hand. The Store does not take versions that start with 0. Windows keeps what this copy saves in the package's own folder and deletes it when the app is uninstalled. Where the normal copy already has a library, both copies use that one, and it stays.

| Folder | What is in it |
| --- | --- |
| `src/core` | File import, the book model and fast-mode timing. No Electron in here. |
| `src/ui` | The React interface |
| `src/text` | The app's text, one file per language |
| `src/platform` | The storage interface the app relies on |
| `src/tokens.css` | Colours, fonts and sizes |
| `electron` | The desktop window and file storage |
| `site` | The landing page, see [its notes](site/README.md) |

Every format is converted to one book model, and a place in a book is a single word number. Audio, sync and a phone app are planned to build on that.

## Licence

[AGPL-3.0-or-later](LICENSE). Bundled fonts (Gabarito, Atkinson Hyperlegible Next, Newsreader, Literata, EB Garamond, Lora, Inter, Lexend, OpenDyslexic) are under the SIL Open Font License. Where the sounds come from is in [src/sounds/CREDITS.md](src/sounds/CREDITS.md). What the lookup shows is from Wiktionary and Wikipedia, under CC BY-SA.
