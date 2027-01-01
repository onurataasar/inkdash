// Changes the size of a packaged build's window in every way and checks that nothing ends up under the window buttons.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';

const linux = process.platform === 'linux';
let failed = 0;
for (const scale of [1, 1.25]) {
  const dir = mkdtempSync(path.join(tmpdir(), 'inkdash-')), data = path.join(dir, 'data');
  const book = path.join(dir, 'sample.txt');
  writeFileSync(book, `Chapter 1\n\n${'One two three four five. '.repeat(400)}\n`);
  mkdirSync(path.join(data, 'profiles', 'local'), { recursive: true });
  writeFileSync(path.join(data, 'profiles', 'local', 'settings.json'), JSON.stringify({ language: 'tr' }));
  const start = async () => {
    const app = await _electron.launch({
      executablePath: path.resolve(process.argv[2]), args: [...(linux ? ['--no-sandbox', ...process.argv.slice(3)] : []), `--force-device-scale-factor=${scale}`],
      env: { ...process.env, INKDASH_NO_UPDATE: '1', INKDASH_DATA_DIR: data },
    });
    const page = await app.firstWindow();
    page.setDefaultTimeout(20000);
    await page.locator('.libbar').waitFor();
    // What 0.8.0 did, which only listened to this event: shown next to the result, to see whether it would have gone wrong.
    await page.evaluate(() => {
      const bar = navigator.windowControlsOverlay, old = () => { window.before = bar.visible ? Math.max(0, innerWidth - bar.getTitlebarAreaRect().right) : 0; };
      old(); bar.addEventListener('geometrychange', old);
    });
    return { app, page, win: (f, arg) => app.evaluate(({ BrowserWindow, screen }, [f, arg]) => new Function('w', 'area', 'arg', f)(BrowserWindow.getAllWindows()[0], screen.getPrimaryDisplay().workArea, arg), [f, arg]) };
  };
  let { app, page, win } = await start();
  const check = async (name, full = false) => {
    await page.waitForTimeout(700);
    const r = await page.evaluate(() => {
      // In full screen Windows does not draw the buttons, though it still says that they are visible.
      const bar = navigator.windowControlsOverlay, edge = bar?.visible && !document.fullscreenElement ? bar.getTitlebarAreaRect().right : innerWidth;
      const last = Math.max(...[...document.querySelectorAll(':is(.libbar, .bar-top) :is(button, label)')].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect()).filter((b) => b.top < 46).map((b) => b.right));
      return { width: innerWidth, visible: bar?.visible, edge, last: Math.round(last), room: parseFloat(document.documentElement.style.getPropertyValue('--controls')), before: window.before };
    });
    const ok = r.last <= r.edge + 1 && (full ? r.last <= r.width && r.room === 0 : r.last <= r.width - 138);
    if (!ok) failed++;
    console.log(ok ? 'ok  ' : 'FAIL', `${scale * 100}%`, name, JSON.stringify(r));
  };
  const sizes = async (where) => {
    await check(`${where}: start`);
    const before = await page.evaluate(() => innerWidth);
    await win('w.maximize()'); await check(`${where}: maximized`);
    if (!linux && await page.evaluate(() => innerWidth) === before) throw new Error('The window did not maximize');
    await win('w.unmaximize()'); await check(`${where}: restored`);
    for (let x = 1200; x >= 720; x -= 40) { await win('w.setBounds({ x: 20, y: 20, width: arg, height: 620 })', x); await page.waitForTimeout(16); }
    await check(`${where}: dragged narrow`);
    await win('w.maximize()'); await check(`${where}: maximized from narrow`);
    await win('w.unmaximize()'); await win('w.maximize()'); await win('w.unmaximize()'); await win('w.maximize()'); await check(`${where}: maximized in a hurry`);
    await win('w.unmaximize()'); await win('w.setBounds({ ...area, width: Math.max(720, Math.round(area.width / 2)) })'); await check(`${where}: half the screen`);
    await win('w.minimize()'); await page.waitForTimeout(300); await win('w.restore()'); await check(`${where}: back from the taskbar`);
    await win('w.setBounds({ x: 20, y: 20, width: 1100, height: 700 })'); await check(`${where}: 1100 wide`);
  };
  try {
    await page.setInputFiles('[data-testid=files]', book);
    await page.locator('.grid .bare').first().waitFor();
    await sizes('library');
    await page.locator('.grid .bare').first().click();
    await page.locator('.bar-top').waitFor();
    await sizes('book');
    await page.locator('[data-do=full]').click(); await check('book: full screen', true);
    await page.evaluate(() => document.exitFullscreen()); await check('book: after full screen');
    await win('w.maximize()'); await page.locator('[data-do=full]').click(); await check('book: full screen from maximized', true);
    await page.evaluate(() => document.exitFullscreen()); await check('book: maximized after full screen');
    await app.close();
    ({ app, page, win } = await start());
    await check('library: started maximized');
    await win('w.unmaximize()'); await check('library: restored after that');
  } finally { await app.close(); }
}
if (failed) { console.error(`${failed} sizes with something under the window buttons`); process.exit(1); }
console.log('Nothing under the window buttons');
