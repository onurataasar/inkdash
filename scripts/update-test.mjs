// Windows only. Installs the built version, offers it a newer one from a local
// server and checks that the app updates itself, restarts and keeps the library.
// Usage: node scripts/update-test.mjs <folder with this version> <folder with the newer one>
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';

const [current, newer] = process.argv.slice(2).map((d) => path.resolve(d));
const setup = path.join(current, readdirSync(current).find((f) => /^Inkdash-Setup-.*\.exe$/.test(f)));
const next = /^version: (.+)$/m.exec(readFileSync(path.join(newer, 'latest.yml'), 'utf8'))[1].trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const powershell = (command) => execFileSync('powershell', ['-NoProfile', '-Command', command], { encoding: 'utf8' }).trim();

const server = createServer((req, res) => {
  const file = path.join(newer, path.basename(new URL(req.url, 'http://x').pathname));
  if (!existsSync(file)) { res.writeHead(404).end(); return; }
  createReadStream(file).pipe(res);
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));

execFileSync(setup, ['/S', '/currentuser'], { timeout: 180000 });
const programs = path.join(process.env.LOCALAPPDATA, 'Programs');
const exe = readdirSync(programs).map((d) => path.join(programs, d, 'Inkdash.exe')).find(existsSync);
if (!exe) throw new Error('The installer did not install the app');
const version = () => { try { return powershell(`(Get-Item '${exe}').VersionInfo.ProductVersion`); } catch { return ''; } };
console.log('Installed', version());
const command = powershell("(Get-ItemProperty 'HKCU:\\Software\\Classes\\Inkdash.Book\\shell\\open\\command').'(default)'");
if (!command.includes('Inkdash.exe')) throw new Error(`EPUB files are not set up: ${command}`);
writeFileSync(path.join(path.dirname(exe), 'resources', 'app-update.yml'),
  `provider: generic\nurl: http://127.0.0.1:${server.address().port}\nupdaterCacheDirName: inkdash-updater\n`);

const book = path.join(mkdtempSync(path.join(tmpdir(), 'inkdash-')), 'sample.txt');
writeFileSync(book, 'One two three four five.\n');
const open = async () => {
  const app = await _electron.launch({ executablePath: exe });
  const page = await app.firstWindow();
  page.setDefaultTimeout(120000);
  return { app, page };
};
const { page } = await open();
await page.setInputFiles('[data-testid=files]', book);
await page.getByRole('button', { name: 'Open sample' }).waitFor();
await page.locator('.update', { hasText: next }).waitFor();
console.log('Offered', next);
await page.locator('.update button').first().click({ noWaitAfter: true });

const running = () => powershell("(Get-Process Inkdash -ErrorAction SilentlyContinue | Measure-Object).Count") !== '0';
const until = Date.now() + 180000;
while (!(version().startsWith(next) && running())) {
  if (Date.now() > until) throw new Error(`Still at ${version()}, running: ${running()}`);
  await sleep(2000);
}
console.log('Updated to', version(), 'and restarted');
await sleep(3000);
powershell('Stop-Process -Name Inkdash -Force -ErrorAction SilentlyContinue');
await sleep(2000);

const after = await open();
await after.page.getByRole('button', { name: 'Open sample' }).waitFor({ timeout: 30000 });
console.log('The library is still there');
await after.app.close();
server.close();
process.exit(0);
