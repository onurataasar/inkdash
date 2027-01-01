// Starts a packaged build with an empty library, adds a book and opens it.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';

const dir = mkdtempSync(path.join(tmpdir(), 'inkdash-'));
const book = path.join(dir, 'sample.txt');
writeFileSync(book, 'Chapter 1\n\nOne two three four five.\n\nSix seven eight.\n');
const opened = path.join(dir, 'opened.txt');
writeFileSync(opened, 'Opened with the app.\n');
const app = await _electron.launch({
  executablePath: path.resolve(process.argv[2]), args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), opened],
  env: { ...process.env, INKDASH_NO_UPDATE: '1', INKDASH_DATA_DIR: path.join(dir, 'data') },
});
try {
  const page = await app.firstWindow();
  page.setDefaultTimeout(20000);
  // A file given on the command line, as a double click does, opens by itself.
  await page.getByText('opened', { exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await page.setInputFiles('[data-testid=files]', book);
  await page.getByRole('button', { name: 'Open sample' }).click();
  await page.locator('.here').waitFor();
  await page.keyboard.press('Space');
  await page.waitForFunction(() => document.querySelector('[data-testid=word]')?.textContent?.includes('three'));
  await page.keyboard.press('m');
  await page.getByTestId('flow').getByText('eight.').waitFor();
  console.log('Packaged app works');
} finally {
  await app.close();
}
