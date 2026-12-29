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
function profilesRoot() { return path.join(app.getPath("userData"), "profiles"); }
function listProfiles() {
  const root = profilesRoot();
  fs.mkdirSync(root, { recursive: true });
  return fs.readdirSync(root, { withFileTypes: true }).filter(x => x.isDirectory()).map(x => {
    const file = path.join(root, x.name, "profile.json");
    try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return { id: x.name, name: x.name, invalid: true }; }
  });
}
function createProfile(input) {
  const name = String(input?.name || "").trim();
  const version = String(input?.version || "").trim();
  const loader = String(input?.loader || "Vanilla");
  if (!name || name.length > 32 || !/^[\p{L}\p{N} _.-]+$/u.test(name)) throw new Error("Nazwa profilu może mieć maksymalnie 32 znaki: litery, cyfry, spacje, kropki i myślniki.");
  if (!version || version.length > 32 || !/^[\w.-]+$/.test(version)) throw new Error("Podaj poprawny identyfikator wersji Minecraft.");
  if (!["Vanilla", "Fabric", "Forge", "NeoForge"].includes(loader)) throw new Error("Nieobsługiwany loader.");
  const id = name.normalize("NFKD").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "profil";
  const root = profilesRoot();
  fs.mkdirSync(root, { recursive: true });
  let folder = id, n = 2;
  while (fs.existsSync(path.join(root, folder))) folder = id + "-" + n++;
  const gameDir = path.join(root, folder, "game");
  fs.mkdirSync(gameDir, { recursive: true });
  const profile = { id: folder, name, version, loader, gameDir, createdAt: new Date().toISOString(), status: "created" };
  fs.writeFileSync(path.join(root, folder, "profile.json"), JSON.stringify(profile, null, 2), "utf8");
  return profile;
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
ipcMain.handle("profiles:list", () => listProfiles());
ipcMain.handle("profiles:create", (_event, input) => createProfile(input));
ipcMain.handle("open:external", (_event, url) => { if (typeof url === "string" && /^https:\/\//.test(url)) shell.openExternal(url); });
