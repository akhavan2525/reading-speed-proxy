import { app, BrowserWindow, ipcMain, Menu, net, protocol, screen, session, shell, type IpcMainInvokeEvent } from 'electron';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SaveFiles, isName } from './saves';

const ROOT = path.join(__dirname, 'app'), ORIGIN = 'app://sepehr';
app.commandLine.appendSwitch('force_high_performance_gpu');                      // کارت گرافیک مجزا در اولویت
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
if (process.env.SEPEHR_USERDATA && !app.isPackaged) app.setPath('userData', process.env.SEPEHR_USERDATA);
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();

let win: BrowserWindow | null = null;
const CSP = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function serve() {
  protocol.handle('app', async req => {
    const u = new URL(req.url); if (u.host !== 'sepehr') return new Response('', { status: 404 });
    const f = path.normalize(path.join(ROOT, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)));
    if (!f.startsWith(ROOT + path.sep)) return new Response('', { status: 403 });              // بیرون از پوشهٔ بازی خوانده نمی‌شود
    try { const r = await net.fetch(pathToFileURL(f).toString()), h = new Headers(r.headers); h.set('Content-Security-Policy', CSP); h.set('X-Content-Type-Options', 'nosniff'); return new Response(r.body, { status: r.status, headers: h }); }
    catch { return new Response('', { status: 404 }); }
  });
}
/** فقط صفحهٔ خود بازی اجازهٔ صدا زدن این کانال‌ها را دارد */
function handle(channel: string, fn: (...a: any[]) => unknown) {
  ipcMain.handle(channel, (e: IpcMainInvokeEvent, ...a: unknown[]) => { if (!e.senderFrame || !e.senderFrame.url.startsWith(ORIGIN + '/') || e.senderFrame.parent) throw new Error('forbidden'); return fn(...a); });
}
function applyWindow(o: { mode?: unknown; width?: unknown; height?: unknown }) {
  if (!win) return; const full = o.mode !== 'window';
  if (full) { win.setFullScreen(true); return; }
  const w = Math.min(7680, Math.max(960, Number(o.width) || 1280)), h = Math.min(4320, Math.max(540, Number(o.height) || 720)), a = screen.getDisplayMatching(win.getBounds()).workAreaSize;
  const set = () => { win!.setContentSize(Math.round(Math.min(w, a.width)), Math.round(Math.min(h, a.height - 30))); win!.center(); };
  if (win.isFullScreen()) { win.once('leave-full-screen', set); win.setFullScreen(false); } else set();
}
function create() {
  const windowed = process.argv.includes('--windowed');
  win = new BrowserWindow({ width: 1280, height: 720, minWidth: 960, minHeight: 540, useContentSize: true, fullscreen: !windowed, show: false, backgroundColor: '#020406', autoHideMenuBar: true, title: 'سپهر: جنگ آسمان‌ها', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, nodeIntegrationInWorker: false, sandbox: true, webSecurity: true, webviewTag: false, spellcheck: false, backgroundThrottling: false, devTools: !app.isPackaged } });
  win.once('ready-to-show', () => win?.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', e => e.preventDefault()); win.webContents.on('will-attach-webview', e => e.preventDefault());
  win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.alt && i.key === 'Enter') { e.preventDefault(); win?.webContents.send('window:toggle'); } else if ((i.control && ['r', 'w', '+', '-', '0', '='].includes(i.key.toLowerCase())) || i.key === 'F5') e.preventDefault(); });
  win.on('page-title-updated', e => e.preventDefault()); win.on('closed', () => { win = null; });
  void win.loadURL(ORIGIN + '/');
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
void app.whenReady().then(() => {
  Menu.setApplicationMenu(null); serve();
  session.defaultSession.setPermissionRequestHandler((_w, p, cb) => cb(p === 'pointerLock' || p === 'fullscreen')); session.defaultSession.setPermissionCheckHandler((_w, p) => (p as string) === 'pointerLock' || (p as string) === 'fullscreen');
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: /^(https?|wss?|ftp):/.test(d.url) }));                  // کاملاً آفلاین
  const saves = new SaveFiles(path.join(app.getPath('userData'), 'saves')), need = (n: unknown) => { if (!isName(n)) throw new Error('bad name'); return n; };
  handle('save:read', n => saves.read(need(n))); handle('save:write', (n, d) => saves.write(need(n), d)); handle('save:remove', n => saves.remove(need(n)));
  handle('save:folder', () => shell.openPath(saves.dir)); handle('window:apply', o => applyWindow(o && typeof o === 'object' ? o : {})); handle('app:quit', () => app.quit());
  handle('app:info', () => { const d = screen.getPrimaryDisplay(); return { dev: !app.isPackaged, version: app.getVersion(), width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor), hz: d.displayFrequency }; });
  create();
});
