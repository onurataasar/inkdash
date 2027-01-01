import { contextBridge, ipcRenderer } from 'electron';

const METHODS = ['list', 'add', 'content', 'original', 'asset', 'update', 'remove', 'loadSettings', 'saveSettings'];
contextBridge.exposeInMainWorld('store', Object.fromEntries(
  METHODS.map((m) => [m, (...args: unknown[]) => ipcRenderer.invoke(`store:${m}`, ...args)]),
));
