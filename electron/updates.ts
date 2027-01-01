import { app, type BrowserWindow, ipcMain } from 'electron';
import { autoUpdater } from 'electron-updater';

const HOURS = 6;

/**
 * Looks for a newer release on GitHub at start and every few hours, and
 * downloads it in the background. It is installed when the app closes, or at
 * once when the reader asks for it. Nothing is checked while the setting is off.
 * The copy from the Microsoft Store never looks: the Store updates it.
 */
export function setUpUpdates(window: () => BrowserWindow | null) {
  let timer: ReturnType<typeof setInterval> | undefined;
  let ready = '';
  autoUpdater.logger = null;
  const check = () => void autoUpdater.checkForUpdates().catch((e) => console.log('Update check failed:', (e as Error).message));
  autoUpdater.on('error', () => undefined); // Being offline is normal.
  autoUpdater.on('update-downloaded', ({ version }) => { ready = version; window()?.webContents.send('update:ready', version); });

  ipcMain.on('update:auto', (_e, on: unknown) => {
    clearInterval(timer);
    timer = undefined;
    autoUpdater.autoInstallOnAppQuit = on === true;
    if (on !== true || !app.isPackaged || process.windowsStore || process.env.INKDASH_NO_UPDATE) return;
    check();
    timer = setInterval(check, HOURS * 3600_000);
  });
  ipcMain.on('update:install', () => { if (ready) autoUpdater.quitAndInstall(true, true); });
}
