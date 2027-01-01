import { contextBridge, ipcRenderer } from 'electron';

const METHODS = ['list', 'add', 'content', 'original', 'asset', 'update', 'remove', 'loadSettings', 'saveSettings'];
contextBridge.exposeInMainWorld('store', Object.fromEntries(
  METHODS.map((m) => [m, (...args: unknown[]) => ipcRenderer.invoke(`store:${m}`, ...args)]),
));
contextBridge.exposeInMainWorld('desktop', {
  frame: (dark: boolean, background: string) => ipcRenderer.send('frame', dark, background),
  autoUpdate: (on: boolean) => ipcRenderer.send('update:auto', on),
  installUpdate: () => ipcRenderer.send('update:install'),
  onUpdate: (ready: (version: string) => void) => {
    const listen = (_e: unknown, version: string) => ready(version);
    ipcRenderer.on('update:ready', listen);
    return () => { ipcRenderer.off('update:ready', listen); };
  },
});
