import { contextBridge, ipcRenderer } from 'electron';
import { STORE_METHODS } from './api';

contextBridge.exposeInMainWorld('store', Object.fromEntries(
  STORE_METHODS.map((m) => [m, (...args: unknown[]) => ipcRenderer.invoke(`store:${m}`, ...args)]),
));
contextBridge.exposeInMainWorld('desktop', {
  frame: (dark: boolean, background: string, bar: string, symbols: string) => ipcRenderer.send('frame', dark, background, bar, symbols),
  updatesItself: !process.windowsStore,
  autoUpdate: (on: boolean) => ipcRenderer.send('update:auto', on),
  installUpdate: () => ipcRenderer.send('update:install'),
  openLink: (url: string) => ipcRenderer.send('link', url),
  lookUp: (url: string) => ipcRenderer.invoke('lookup', url),
  onOpenFile: (open: (name: string, data: Uint8Array) => void) => {
    ipcRenderer.removeAllListeners('file:open');
    ipcRenderer.on('file:open', (_e, name: string, data: Uint8Array) => open(name, data));
    ipcRenderer.send('file:ready');
  },
  freeBooks: () => ipcRenderer.invoke('free:prepare'),
  findFree: (query: string) => ipcRenderer.invoke('free:search', query),
  freeShelves: () => ipcRenderer.invoke('free:shelves'),
  freeCover: (id: number) => ipcRenderer.invoke('free:cover', id),
  getFree: (id: number) => ipcRenderer.invoke('free:book', id),
  watchFolder: (found: (name: string, data: Uint8Array) => void) => {
    ipcRenderer.removeAllListeners('folder:file');
    ipcRenderer.on('folder:file', (_e, name: string, data: Uint8Array) => found(name, data));
    return ipcRenderer.invoke('folder:start');
  },
  chooseFolder: (title: string) => ipcRenderer.invoke('folder:choose', title),
  clearFolder: () => ipcRenderer.invoke('folder:clear'),
  onUpdate: (ready: (version: string) => void) => {
    const listen = (_e: unknown, version: string) => ready(version);
    ipcRenderer.on('update:ready', listen);
    return () => { ipcRenderer.off('update:ready', listen); };
  },
});
