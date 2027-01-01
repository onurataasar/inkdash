# Contributing

Bug reports and ideas are welcome as issues. For a bug with a book, say which format it is and what went wrong. Do not attach copyrighted books.

The terms for code contributions are still being written. Until they are here, please open an issue before you send a pull request.

Run `npm run typecheck` and `npm test` before you push. Changes to file import should come with a test that uses a small made-up file.

## Adding a language

1. Copy `src/text/en.ts` to a file named after the language code, such as `de.ts`, and make it look like `tr.ts`: `export const de: Text = { … }`.
2. Translate the texts. Some are small functions, so that each language can put amounts and names where they belong and use its own plurals. Set `name` to the language's own name and `code` to its code, which also picks the format of dates and numbers.
3. List it in `LANGUAGES` in `src/text/index.ts`.

`npm run typecheck` tells you what is missing. The installer picks the language of Windows by itself; sentences that electron-builder does not have in your language can go in `scripts/installer-text.mjs`.
