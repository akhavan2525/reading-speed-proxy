import { contextBridge, ipcRenderer } from 'electron';
/** تنها پل بین بازی و سیستم‌عامل. بازی به fs، process یا ipcRenderer دسترسی مستقیم ندارد. */
const api = {
  read: (name: string) => ipcRenderer.invoke('save:read', name), write: (name: string, data: unknown) => ipcRenderer.invoke('save:write', name, data), remove: (name: string) => ipcRenderer.invoke('save:remove', name),
  openFolder: () => ipcRenderer.invoke('save:folder'), applyWindow: (o: { mode: string; width: number; height: number }) => ipcRenderer.invoke('window:apply', o), quit: () => ipcRenderer.invoke('app:quit'), info: () => ipcRenderer.invoke('app:info'),
  onToggleWindow: (fn: () => void) => { ipcRenderer.on('window:toggle', () => fn()); },
};
export type NativeApi = typeof api;
contextBridge.exposeInMainWorld('sepehr', api);
