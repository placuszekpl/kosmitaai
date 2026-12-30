const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const minecraftCore = require("./minecraft-core");

function defaultGameDir() {
  if (process.platform === "win32") return path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), ".minecraft");
  if (process.platform === "darwin") return path.join(os.homedir(), "Library", "Application Support", "minecraft");
  return path.join(os.homedir(), ".minecraft");
}
function configFile() { return path.join(app.getPath("userData"), "sklauncher.json"); }
function readConfig() {
  try { return JSON.parse(fs.readFileSync(configFile(), "utf8")); } catch { return {}; }
}
function writeConfig(data) {
  fs.mkdirSync(path.dirname(configFile()), { recursive: true });
  fs.writeFileSync(configFile(), JSON.stringify({ ...readConfig(), ...data, updatedAt: new Date().toISOString() }, null, 2), "utf8");
}
function getSkLauncherPath() {
  const saved = readConfig().exePath;
  if (saved && fs.existsSync(saved) && fs.statSync(saved).isFile()) return saved;
  if (process.platform === "win32") {
    const roots = [process.env.LOCALAPPDATA, process.env.APPDATA, process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"]].filter(Boolean);
    const candidates = roots.flatMap(root => [
      path.join(root, "Programs", "SKlauncher", "SKlauncher.exe"),
      path.join(root, "SKlauncher", "SKlauncher.exe"),
      path.join(root, "sklauncher", "SKlauncher.exe")
    ]);
    const found = candidates.find(p => fs.existsSync(p));
    if (found) return found;
  }
  return null;
}
function getSkLauncherInfo() {
  const workDir = readConfig().workDir || defaultGameDir();
  return { exePath: getSkLauncherPath(), workDir, gameDir: readConfig().gameDir || workDir, detected: !!getSkLauncherPath() };
}
async function chooseSkLauncher() {
  const result = await dialog.showOpenDialog({ title: "Wybierz SKlauncher.exe", properties: ["openFile"], filters: [{ name: "SKLauncher", extensions: ["exe"] }] });
  if (result.canceled || !result.filePaths[0]) return null;
  const exePath = result.filePaths[0];
  if (path.basename(exePath).toLowerCase() !== "sklauncher.exe") throw new Error("Wybierz plik SKlauncher.exe.");
  writeConfig({ exePath });
  return getSkLauncherInfo();
}
async function chooseWorkDir() {
  const result = await dialog.showOpenDialog({ title: "Wybierz folder danych SKLauncher", properties: ["openDirectory", "createDirectory"] });
  if (result.canceled || !result.filePaths[0]) return null;
  const workDir = result.filePaths[0];
  writeConfig({ workDir });
  return getSkLauncherInfo();
}
async function chooseGameDir() {
  const result = await dialog.showOpenDialog({ title: "Wybierz folder gry używany przez SKLauncher", properties: ["openDirectory", "createDirectory"] });
  if (result.canceled || !result.filePaths[0]) return null;
  const workDir = result.filePaths[0];
  writeConfig({ gameDir: workDir });
  return { workDir, gameDir: workDir, scan: inspectGameDir(workDir) };
}
function autoDetectGameDir() {
  const config = readConfig();
  const candidates = [
    config.gameDir,
    config.workDir,
    defaultGameDir(),
    process.platform === "win32" ? path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), ".minecraft") : null
  ].filter(Boolean);
  const unique = [...new Set(candidates.map(p => path.resolve(p)))];
  const scored = unique.map(candidate => {
    try {
      if (!fs.existsSync(candidate) || !fs.statSync(candidate).isDirectory()) return null;
      const has = name => fs.existsSync(path.join(candidate, name)) && fs.statSync(path.join(candidate, name)).isDirectory();
      const score = (has("versions") ? 4 : 0) + (has("mods") ? 3 : 0) + (has("saves") ? 2 : 0) + (has("assets") ? 1 : 0);
      return { path: candidate, score };
    } catch { return null; }
  }).filter(Boolean).sort((a, b) => b.score - a.score);
  const found = scored.find(item => item.score > 0);
  if (!found) return { detected: false, candidates: unique, scan: inspectGameDir(defaultGameDir()) };
  writeConfig({ gameDir: found.path });
  return { detected: true, gameDir: found.path, score: found.score, scan: inspectGameDir(found.path) };
}
function inspectGameDir(dir) {
  try {
    const gameDir = dir || readConfig().gameDir || readConfig().workDir || defaultGameDir();
    const workDir = readConfig().workDir || defaultGameDir();
    const exists = fs.existsSync(gameDir) && fs.statSync(gameDir).isDirectory();
    const versionsPath = path.join(gameDir, "versions");
    const versions = fs.existsSync(versionsPath) ? fs.readdirSync(versionsPath, { withFileTypes: true }).filter(x => x.isDirectory()).map(x => x.name) : [];
    if (!exists) return { exists: false, path: gameDir, versions, mods: [], worlds: [] };
    const folders = name => { const p = path.join(gameDir, name); return fs.existsSync(p) ? fs.readdirSync(p, { withFileTypes: true }).filter(x => x.isDirectory()).map(x => x.name) : []; };
    const files = (name, ext) => { const p = path.join(gameDir, name); return fs.existsSync(p) ? fs.readdirSync(p).filter(x => x.toLowerCase().endsWith(ext)) : []; };
    return { exists: true, path: gameDir, versions, mods: files("mods", ".jar"), worlds: folders("saves") };
  } catch (e) { return { exists: false, path: dir, error: e.message, versions: [], mods: [], worlds: [] }; }
}
function openSkLauncher() {
  const exePath = getSkLauncherPath();
  if (!exePath) throw new Error("Najpierw wybierz plik SKlauncher.exe.");
  const workDir = readConfig().workDir || defaultGameDir();
  if (!path.isAbsolute(workDir)) throw new Error("Folder gry musi być ścieżką bezwzględną.");
  return new Promise((resolve, reject) => {
    const child = spawn(exePath, ["--workDir", workDir], { cwd: path.dirname(exePath), detached: true, stdio: "ignore", windowsHide: false });
    child.once("error", error => reject(new Error("Nie udało się uruchomić SKLaunchera: " + error.message)));
    child.once("spawn", () => { child.unref(); resolve({ opened: true, exePath, workDir }); });
  });
}
async function searchModrinth(query, version, loader) {
  const q = String(query || "").trim();
  const mcVersion = String(version || "").trim();
  const modLoader = String(loader || "").toLowerCase();
  if (!q) throw new Error("Wpisz nazwę moda.");
  if (!/^\d+\.\d+(?:\.\d+)?(?:[-\w.]*)?$/.test(mcVersion)) throw new Error("Wpisz poprawną wersję Minecraft, np. 1.21.1.");
  if (!["fabric", "forge", "neoforge", "quilt"].includes(modLoader)) throw new Error("Wybierz obsługiwany loader.");
  const facets = JSON.stringify([["project_type:mod"], ["versions:" + mcVersion], ["categories:" + modLoader]]);
  const url = "https://api.modrinth.com/v2/search?query=" + encodeURIComponent(q) + "&limit=15&facets=" + encodeURIComponent(facets);
  const response = await fetch(url, { headers: { "User-Agent": "KosmitaLauncher/0.3 (launcher)" } });
  if (!response.ok) throw new Error("Modrinth nie odpowiada (" + response.status + ").");
  const data = await response.json();
  return (data.hits || []).map(x => ({ id: x.project_id, slug: x.slug, title: x.title, description: x.description, downloads: x.downloads, icon: x.icon_url, url: "https://modrinth.com/mod/" + x.slug }));
}
async function installModrinthVersion(projectId, version, loader) {
  const workDir = readConfig().gameDir || readConfig().workDir || defaultGameDir();
  const mcVersion = String(version || "").trim();
  const modLoader = String(loader || "").toLowerCase();
  if (!fs.existsSync(workDir) || !fs.statSync(workDir).isDirectory()) throw new Error("Wybrany folder gry nie istnieje. Wybierz folder używany przez SKLauncher.");
  const params = new URLSearchParams({ game_versions: JSON.stringify([mcVersion]), loaders: JSON.stringify([modLoader]) });
  const details = await fetch("https://api.modrinth.com/v2/project/" + encodeURIComponent(projectId) + "/version?" + params, { headers: { "User-Agent": "KosmitaLauncher/0.3 (launcher)" } });
  if (!details.ok) throw new Error("Nie udało się pobrać wersji moda.");
  const versions = await details.json();
  const release = versions.find(v => v.version_type === "release" && v.files?.some(f => f.primary)) || versions.find(v => v.files?.some(f => f.primary)) || versions[0];
  if (!release) throw new Error("Brak wersji zgodnej z Minecraft " + mcVersion + " i " + modLoader + ".");
  const chosen = release.files?.find(f => f.primary) || release.files?.[0];
  if (!chosen?.url || !String(chosen.filename).toLowerCase().endsWith(".jar")) throw new Error("Modrinth nie udostępnia prawidłowego pliku JAR.");
  const response = await fetch(chosen.url);
  if (!response.ok) throw new Error("Pobieranie moda nie powiodło się (" + response.status + ").");
  const buffer = Buffer.from(await response.arrayBuffer());
  if (chosen.hashes?.sha512) {
    const hash = crypto.createHash("sha512").update(buffer).digest("hex");
    if (hash.toLowerCase() !== chosen.hashes.sha512.toLowerCase()) throw new Error("Weryfikacja SHA-512 nie powiodła się. Plik nie został zapisany.");
  }
  const modsDir = path.join(workDir, "mods");
  fs.mkdirSync(modsDir, { recursive: true });
  const base = path.basename(chosen.filename).replace(/[^a-zA-Z0-9._-]/g, "_");
  const ext = path.extname(base), stem = path.basename(base, ext);
  let target = path.join(modsDir, base), n = 2;
  while (fs.existsSync(target)) target = path.join(modsDir, stem + "-" + n++ + ext);
  fs.writeFileSync(target, buffer, { flag: "wx" });
  return { filename: path.basename(target), path: target, workDir };
}

async function searchCurseForge(query) {
  const q = String(query || "").trim();
  if (!q) throw new Error("Wpisz nazwę moda.");
  const url = new URL("https://www.curseforge.com/minecraft/search");
  url.searchParams.set("class", "mc-mods");
  url.searchParams.set("search", q);
  await shell.openExternal(url.toString());
  return { opened: true, url: url.toString() };
}
async function importCurseForgeJar() {
  const result = await dialog.showOpenDialog({ title: "Wybierz pobrany plik moda CurseForge (.jar)", properties: ["openFile"], filters: [{ name: "Minecraft mod JAR", extensions: ["jar"] }] });
  if (result.canceled || !result.filePaths[0]) return null;
  const source = result.filePaths[0];
  const gameDir = readConfig().gameDir || readConfig().workDir || defaultGameDir();
  if (!fs.existsSync(gameDir) || !fs.statSync(gameDir).isDirectory()) throw new Error("Najpierw wybierz istniejący folder Game Directory tej instalacji.");
  const buffer = fs.readFileSync(source);
  if (buffer.length < 4 || buffer.subarray(0, 2).toString() !== "PK") throw new Error("Wybrany plik nie wygląda na archiwum JAR.");
  const modsDir = path.join(gameDir, "mods");
  fs.mkdirSync(modsDir, { recursive: true });
  const base = path.basename(source).replace(/[^a-zA-Z0-9._-]/g, "_");
  const ext = path.extname(base), stem = path.basename(base, ext);
  let target = path.join(modsDir, base), n = 2;
  while (fs.existsSync(target)) target = path.join(modsDir, stem + "-" + n++ + ext);
  fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
  return { filename: path.basename(target), path: target, gameDir };
}

function createWindow() {
  const win = new BrowserWindow({ width: 1180, height: 760, minWidth: 900, minHeight: 620, backgroundColor: "#111019", title: "Kosmita Launcher", webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false } });
  win.loadFile(path.join(__dirname, "index.html"));
}
app.whenReady().then(() => { createWindow(); app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); }); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
ipcMain.handle("sklauncher:get", () => getSkLauncherInfo());
ipcMain.handle("sklauncher:choose", () => chooseSkLauncher());
ipcMain.handle("sklauncher:open", () => openSkLauncher());
ipcMain.handle("game:choose-folder", () => chooseGameDir());
ipcMain.handle("game:auto-detect", () => autoDetectGameDir());
ipcMain.handle("game:choose-workdir", () => chooseWorkDir());
ipcMain.handle("game:inspect", (_event, customPath) => inspectGameDir(typeof customPath === "string" && customPath.trim() ? customPath : (readConfig().gameDir || readConfig().workDir || defaultGameDir())));
ipcMain.handle("mods:search", (_event, data) => searchModrinth(data.query, data.version, data.loader));
ipcMain.handle("mods:install", (_event, data) => installModrinthVersion(data.projectId, data.version, data.loader));
ipcMain.handle("curseforge:search", (_event, query) => searchCurseForge(query));
ipcMain.handle("curseforge:import-jar", () => importCurseForgeJar());
ipcMain.handle("open:external", (_event, url) => { if (typeof url === "string" && /^https:\/\//.test(url)) shell.openExternal(url); });

// Standalone engine foundation: official version catalog and isolated instances.
ipcMain.handle("minecraft:versions", async () => minecraftCore.getVersionManifest());
ipcMain.handle("minecraft:prepare-instance", (_event, data) => {
  const name = String(data?.name || "").trim();
  const version = minecraftCore.assertVersionId(data?.version);
  return minecraftCore.createInstanceDirectory(app.getPath("userData"), name || version);
});
ipcMain.handle("minecraft:java", () => minecraftCore.detectJava());

ipcMain.handle("minecraft:install-vanilla", (_event, data) => minecraftCore.installVanillaVersion(app.getPath("userData"), String(data?.name || ""), String(data?.version || "")));


// Local offline profile metadata. This does not issue Minecraft authentication tokens.
ipcMain.handle("profile:get", () => {
  const profile = readConfig().launcherProfile;
  return profile && profile.mode === "offline" ? profile : null;
});
ipcMain.handle("profile:save-offline", (_event, rawUsername) => {
  const username = String(rawUsername || "").trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) {
    throw new Error("Nick musi mieć 3–16 znaków: litery A–Z, cyfry lub podkreślenie.");
  }
  const profile = { mode: "offline", username, createdAt: new Date().toISOString() };
  writeConfig({ launcherProfile: profile });
  return profile;
});
