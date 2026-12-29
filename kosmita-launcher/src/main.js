const { app, BrowserWindow, ipcMain, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

function getDefaultGameDir() {
  if (process.platform === "win32") return path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), ".minecraft");
  if (process.platform === "darwin") return path.join(os.homedir(), "Library", "Application Support", "minecraft");
  return path.join(os.homedir(), ".minecraft");
}
function inspectGameDir(dir) {
  try {
    const exists = fs.existsSync(dir) && fs.statSync(dir).isDirectory();
    if (!exists) return { exists: false, path: dir, versions: [], mods: [], worlds: [] };
    const folders = (name) => {
      const p = path.join(dir, name);
      return fs.existsSync(p) ? fs.readdirSync(p, { withFileTypes: true }).filter(x => x.isDirectory()).map(x => x.name) : [];
    };
    const files = (name, ext) => {
      const p = path.join(dir, name);
      return fs.existsSync(p) ? fs.readdirSync(p).filter(x => x.toLowerCase().endsWith(ext)) : [];
    };
    return { exists: true, path: dir, versions: folders("versions"), mods: files("mods", ".jar"), worlds: folders("saves") };
  } catch (e) { return { exists: false, path: dir, error: e.message, versions: [], mods: [], worlds: [] }; }
}
function createWindow() {
  const win = new BrowserWindow({ width: 1180, height: 760, minWidth: 900, minHeight: 620, backgroundColor: "#111019", title: "Kosmita Launcher", webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false } });
  win.loadFile(path.join(__dirname, "index.html"));
}
app.whenReady().then(() => { createWindow(); app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); }); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
ipcMain.handle("game:inspect", (_event, customPath) => inspectGameDir(typeof customPath === "string" && customPath.trim() ? customPath : getDefaultGameDir()));
ipcMain.handle("game:choose-folder", async () => {
  const { dialog } = require("electron");
  const result = await dialog.showOpenDialog({ properties: ["openDirectory"] });
  return result.canceled ? null : result.filePaths[0];
});
ipcMain.handle("open:external", (_event, url) => { if (typeof url === "string" && /^https:\/\//.test(url)) shell.openExternal(url); });
