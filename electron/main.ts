import { app, BrowserWindow, dialog, Menu, ipcMain, nativeTheme, net, protocol, screen, session, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { STORE_METHODS } from './api';
import { WatchedFolder } from './folder';
import { Gutenberg } from './gutenberg';
import { getLookup } from './lookup';
import { FileStore } from './store';
import { setUpUpdates } from './updates';

const DEV_URL = process.env.INKDASH_DEV_URL;
if (process.env.INKDASH_DATA_DIR) app.setPath('userData', process.env.INKDASH_DATA_DIR);

// The page is served from its own origin: file:// pages cannot start module workers.
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

const dist = path.join(__dirname, '..', 'dist');
let win: BrowserWindow | null = null;
let background = '#2b0f19';
// The app's own bar is the title bar. Windows still draws its real buttons on it.
const ownBar = process.platform !== 'darwin';
let controls = { color: '#421a29', symbolColor: '#f8e4e4', height: 60 };
// Books belong to a profile. There is one local profile until accounts exist.
const store = new FileStore(path.join(app.getPath('userData'), 'profiles', 'local'));
const agent = `Inkdash/${app.getVersion()} (+https://github.com/onurataasar/inkdash)`;
const free = new Gutenberg(path.join(app.getPath('userData'), 'gutenberg', 'catalog.csv.gz'), agent, undefined, process.env.INKDASH_GUTENBERG);
// The path stays out of the synced settings: it belongs to this computer, and only the folder dialog can set it.
const folder = new WatchedFolder(path.join(app.getPath('userData'), 'folder.json'), (name, data) => win?.webContents.send('folder:file', name, data));
const boundsFile = path.join(app.getPath('userData'), 'window.json');

/** Book files the system asked the app to open, until the page can take them. */
const toOpen: string[] = [];
let pageReady = false;
function openFiles(files: string[]) {
  toOpen.push(...files);
  if (!pageReady || !win) return;
  for (const file of toOpen.splice(0)) {
    fs.promises.readFile(file).then((data) => win?.webContents.send('file:open', path.basename(file), data), (e) => console.error(e));
  }
}
const booksIn = (args: string[], cwd: string) => args.filter((a) => !a.startsWith('-') && /\.(?:epub|pdf|txt)$/i.test(a)).map((a) => path.resolve(cwd, a));

function savedBounds() {
  try {
    const b = JSON.parse(fs.readFileSync(boundsFile, 'utf8'));
    const a = screen.getDisplayMatching(b).workArea;
    const visible = b.x < a.x + a.width - 100 && b.x + b.width > a.x + 100 && b.y >= a.y - 10 && b.y < a.y + a.height - 100;
    return visible ? b : { dark: b.dark, background: b.background, controls: b.controls };
  } catch { return {}; }
}

function createWindow() {
  const saved = savedBounds();
  nativeTheme.themeSource = saved.dark === false ? 'light' : 'dark';
  background = saved.background ?? background;
  controls = { ...controls, ...saved.controls };
  win = new BrowserWindow({
    width: 1240, height: 820, ...saved, minWidth: 720, minHeight: 540, title: 'Inkdash', show: false,
    backgroundColor: background,
    ...(ownBar && { titleBarStyle: 'hidden', titleBarOverlay: controls }),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  if (saved.maximized) win.maximize();
  win.once('ready-to-show', () => win?.show());
  win.on('close', () => {
    if (win) fs.writeFileSync(boundsFile, JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized(), dark: nativeTheme.themeSource === 'dark', background, controls }));
  });
  win.on('closed', () => { win = null; pageReady = false; folder.stop(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  void win.loadURL(DEV_URL ?? 'app://reader/index.html');
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, args, cwd) => { if (win?.isMinimized()) win.restore(); win?.focus(); openFiles(booksIn(args.slice(1), cwd)); });
  app.on('open-file', (e, file) => { e.preventDefault(); openFiles([file]); });
  openFiles(booksIn(process.argv.slice(1), process.cwd()));

  void app.whenReady().then(() => {
    if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
    session.defaultSession.setSpellCheckerLanguages([]); // It would download dictionaries from Google.
    session.defaultSession.setPermissionRequestHandler((_wc, permission, done) => done(['fullscreen', 'local-fonts', 'screen-wake-lock'].includes(permission)));
    protocol.handle('app', (req) => {
      const file = path.normalize(path.join(dist, decodeURIComponent(new URL(req.url).pathname)));
      if (!file.startsWith(dist + path.sep)) return new Response('Not found', { status: 404 });
      return net.fetch(pathToFileURL(file).href);
    });

    const api = store as unknown as Record<string, (...a: unknown[]) => unknown>;
    for (const m of STORE_METHODS) {
      ipcMain.handle(`store:${m}`, (_e, ...args) => api[m](...args));
    }
    ipcMain.on('frame', (_e, dark: unknown, colour: unknown, bar: unknown, symbols: unknown) => {
      const ok = (c: unknown): c is string => typeof c === 'string' && /^#(?:[0-9a-f]{3}){1,2}$/i.test(c);
      if (!ok(colour) || !ok(bar) || !ok(symbols)) return;
      nativeTheme.themeSource = dark === true ? 'dark' : 'light';
      background = colour;
      win?.setBackgroundColor(colour);
      controls = { ...controls, color: bar, symbolColor: symbols };
      if (ownBar) win?.setTitleBarOverlay(controls);
    });
    ipcMain.on('file:ready', () => { pageReady = true; openFiles([]); });
    ipcMain.on('link', (_e, url: unknown) => { if (typeof url === 'string' && /^(?:https?:\/\/|mailto:)/i.test(url)) void shell.openExternal(url); });
    ipcMain.handle('lookup', (_e, url: unknown) => getLookup(url, agent));
    ipcMain.handle('free:prepare', () => free.prepare());
    ipcMain.handle('free:search', (_e, query: string) => free.search(query));
    ipcMain.handle('free:shelves', () => free.shelves());
    ipcMain.handle('free:cover', (_e, id: number) => free.cover(id));
    ipcMain.handle('free:book', (_e, id: number) => free.book(id));
    ipcMain.handle('folder:start', async () => { await folder.start(); return folder.path; });
    ipcMain.handle('folder:clear', () => folder.clear());
    ipcMain.handle('folder:choose', async (_e, title: unknown) => {
      const { filePaths } = await dialog.showOpenDialog(win!, { title: String(title), defaultPath: folder.path ?? app.getPath('downloads'), properties: ['openDirectory'] });
      if (filePaths[0]) await folder.choose(filePaths[0]);
      return folder.path;
    });
    setUpUpdates(() => win);
    createWindow();
    app.on('activate', () => { if (!win) createWindow(); });
  });

  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  let saved = false;
  app.on('before-quit', (e) => {
    if (saved) return;
    // Let a reading position that was just sent reach the disk.
    e.preventDefault();
    saved = true;
    setTimeout(() => void store.idle().then(() => app.quit()), 50);
  });
}
