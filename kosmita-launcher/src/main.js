const { app, BrowserWindow, ipcMain, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");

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
function offlineAccountFile() { return path.join(app.getPath("userData"), "offline-account.json"); }
function skLauncherConfigFile() { return path.join(app.getPath("userData"), "sklauncher.json"); }
function getSkLauncherPath() {
  try {
    const saved = JSON.parse(fs.readFileSync(skLauncherConfigFile(), "utf8")).exePath;
    if (saved && fs.existsSync(saved) && fs.statSync(saved).isFile()) return saved;
  } catch {}
  if (process.platform === "win32") {
    const candidates = [
      path.join(process.env.LOCALAPPDATA || "", "Programs", "SKlauncher", "SKlauncher.exe"),
      path.join(process.env.LOCALAPPDATA || "", "SKlauncher", "SKlauncher.exe"),
      path.join(process.env.PROGRAMFILES || "C:\\\\Program Files", "SKlauncher", "SKlauncher.exe"),
      path.join(process.env["PROGRAMFILES(X86)"] || "C:\\\\Program Files (x86)", "SKlauncher", "SKlauncher.exe")
    ];
    const found = candidates.find(p => p && fs.existsSync(p));
    if (found) return found;
  }
  return null;
}
async function chooseSkLauncher() {
  const { canceled, filePaths } = await require("electron").dialog.showOpenDialog({
    title: "Wybierz plik SKlauncher.exe",
    properties: ["openFile"],
    filters: [{ name: "SKLauncher", extensions: ["exe"] }]
  });
  if (canceled || !filePaths[0]) return null;
  const exePath = filePaths[0];
  if (path.basename(exePath).toLowerCase() !== "sklauncher.exe") throw new Error("Wybierz plik SKlauncher.exe.");
  fs.writeFileSync(skLauncherConfigFile(), JSON.stringify({ exePath, updatedAt: new Date().toISOString() }, null, 2), "utf8");
  return { exePath, detected: false };
}
async function openSkLauncher() {
  const exePath = getSkLauncherPath();
  if (!exePath) throw new Error("Nie znaleziono SKlauncher.exe. Kliknij „Wybierz SKLauncher.exe” i wskaż plik launchera.");
  const error = await shell.openPath(exePath);
  if (error) throw new Error("Nie udało się otworzyć SKLaunchera: " + error);
  return { exePath, opened: true };
}
function makeOfflineUuid(username) {
  const bytes = crypto.createHash("md5").update("OfflinePlayer:" + username, "utf8").digest();
  bytes[6] = (bytes[6] & 0x0f) | 0x30;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
}
function getOfflineAccount() {
  const file = offlineAccountFile();
  if (!fs.existsSync(file)) return null;
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; }
}
function setOfflineAccount(input) {
  const username = String(input?.username || "").trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) throw new Error("Nick musi mieć od 3 do 16 znaków: litery A–Z, cyfry i podkreślenie.");
  const account = { type: "offline", username, uuid: makeOfflineUuid(username), updatedAt: new Date().toISOString() };
  const file = offlineAccountFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(account, null, 2), "utf8");
  return account;
}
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
ipcMain.handle("sklauncher:get", () => { const exePath = getSkLauncherPath(); return exePath ? { exePath, detected: true } : null; });
ipcMain.handle("sklauncher:choose", () => chooseSkLauncher());
ipcMain.handle("sklauncher:open", () => openSkLauncher());
ipcMain.handle("game:inspect", (_event, customPath) => inspectGameDir(typeof customPath === "string" && customPath.trim() ? customPath : getDefaultGameDir()));
ipcMain.handle("game:choose-folder", async () => {
  const { dialog } = require("electron");
  const result = await dialog.showOpenDialog({ properties: ["openDirectory"] });
  return result.canceled ? null : result.filePaths[0];
});
ipcMain.handle("profiles:list", () => listProfiles());
ipcMain.handle("account:offline:get", () => getOfflineAccount());
ipcMain.handle("account:offline:set", (_event, input) => setOfflineAccount(input));
ipcMain.handle("profiles:create", (_event, input) => createProfile(input));
ipcMain.handle("profiles:install", (_event, id) => installFabricProfile(id));
ipcMain.handle("mods:search", (_event, data) => searchModrinth(data.query, data.version, data.loader));
ipcMain.handle("mods:install", (_event, data) => installModrinthVersion(data.profileId, data.projectId));
ipcMain.handle("open:external", (_event, url) => { if (typeof url === "string" && /^https:\/\//.test(url)) shell.openExternal(url); });

function profileFile(id) {
  if (typeof id !== "string" || !/^[a-z0-9_-]+$/.test(id)) throw new Error("Nieprawidłowy profil.");
  const root = profilesRoot();
  const file = path.join(root, id, "profile.json");
  if (!fs.existsSync(file)) throw new Error("Nie znaleziono profilu.");
  return { file, profile: JSON.parse(fs.readFileSync(file, "utf8")) };
}
function runProcess(command, args, options = {}) {
  const { spawn } = require("node:child_process");
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true, ...options });
    let stdout = "", stderr = "";
    child.stdout?.on("data", d => stdout += d.toString());
    child.stderr?.on("data", d => stderr += d.toString());
    child.on("error", reject);
    child.on("close", code => code === 0 ? resolve({ stdout, stderr }) : reject(new Error(stderr || stdout || command + " zakończył się kodem " + code)));
  });
}
async function installFabricProfile(id) {
  const { file, profile } = profileFile(id);
  if (profile.loader !== "Fabric") throw new Error("Automatyczna instalacja obsługuje obecnie Fabric. Vanilla, Forge i NeoForge dodamy później.");
  const java = process.platform === "win32" ? "java.exe" : "java";
  let javaOutput;
  try { javaOutput = await runProcess(java, ["-version"]); } catch { throw new Error("Nie znaleziono Java. Zainstaluj wersję wymaganą przez wybraną wersję Minecraft i uruchom ponownie launcher."); }
  const javaText = (javaOutput.stdout || "") + "\n" + (javaOutput.stderr || "");
  const javaMatch = javaText.match(/version\s+"?(\d+)(?:\.|")/i);
  const javaMajor = javaMatch ? Number(javaMatch[1]) : 0;
  const mc = profile.version.match(/^(\d+)\.(\d+)(?:\.(\d+))?/);
  let requiredJava = 8;
  if (mc) {
    const major = Number(mc[1]), minor = Number(mc[2]), patch = Number(mc[3] || 0);
    if (major >= 26) requiredJava = 25;
    else if (major > 1 || (major === 1 && (minor > 20 || (minor === 20 && patch >= 5)))) requiredJava = 21;
    else if (major === 1 && minor >= 18) requiredJava = 17;
  }
  if (!javaMajor || javaMajor < requiredJava) throw new Error("Minecraft " + profile.version + " wymaga Java " + requiredJava + " lub nowszej. Wykryto: " + (javaMajor || "nieznana wersja") + ".");
  fs.mkdirSync(profile.gameDir, { recursive: true });
  const loaderResponse = await fetch("https://meta.fabricmc.net/v2/versions/loader/" + encodeURIComponent(profile.version));
  if (!loaderResponse.ok) throw new Error("Fabric nie obsługuje wersji Minecraft " + profile.version + ".");
  const loaderData = await loaderResponse.json();
  const latestLoader = loaderData.find(x => x.loader?.version && x.loader?.stable) || loaderData[0];
  if (!latestLoader?.loader?.version) throw new Error("Nie znaleziono kompatybilnego loadera Fabric.");
  const loaderVersion = latestLoader.loader.version;
  const installerVersion = "1.0.3";
  const installerUrl = "https://maven.fabricmc.net/net/fabricmc/fabric-installer/" + installerVersion + "/fabric-installer-" + installerVersion + ".jar";
  const installerPath = path.join(app.getPath("temp"), "fabric-installer-" + installerVersion + ".jar");
  const response = await fetch(installerUrl);
  if (!response.ok) throw new Error("Nie udało się pobrać instalatora Fabric (" + response.status + ").");
  fs.writeFileSync(installerPath, Buffer.from(await response.arrayBuffer()));
  profile.status = "installing";
  fs.writeFileSync(file, JSON.stringify(profile, null, 2));
  try {
    const args = ["-jar", installerPath, "client", "-dir", profile.gameDir, "-mcversion", profile.version, "-downloadMinecraft"];
    args.push("-loader", loaderVersion);
    await runProcess(java, args);
    profile.status = "installed";
    profile.installedAt = new Date().toISOString();
    fs.writeFileSync(file, JSON.stringify(profile, null, 2));
    return profile;
  } catch (error) {
    profile.status = "error";
    profile.lastError = error.message;
    fs.writeFileSync(file, JSON.stringify(profile, null, 2));
    throw error;
  } finally { try { fs.unlinkSync(installerPath); } catch {} }
}
async function searchModrinth(query, version, loader) {
  const q = String(query || "").trim();
  if (!q) throw new Error("Wpisz nazwę moda.");
  const facets = JSON.stringify([["project_type:mod"], ["versions:" + version], ["categories:" + String(loader || "fabric").toLowerCase()]]);
  const url = "https://api.modrinth.com/v2/search?query=" + encodeURIComponent(q) + "&limit=12&facets=" + encodeURIComponent(facets);
  const response = await fetch(url, { headers: { "User-Agent": "KosmitaLauncher/0.2 (launcher)" } });
  if (!response.ok) throw new Error("Modrinth nie odpowiada (" + response.status + ").");
  const data = await response.json();
  return (data.hits || []).map(x => ({ id:x.project_id, slug:x.slug, title:x.title, description:x.description, downloads:x.downloads, icon:x.icon_url, url:"https://modrinth.com/mod/" + x.slug }));
}
async function installModrinthVersion(profileId, projectId) {
  const { profile } = profileFile(profileId);
  if (profile.loader !== "Fabric") throw new Error("Instalowanie modów Modrinth jest obecnie dostępne dla profili Fabric.");
  const detailsResponse = await fetch("https://api.modrinth.com/v2/project/" + encodeURIComponent(projectId) + "/version?game_versions=" + encodeURIComponent(JSON.stringify([profile.version])) + "&loaders=" + encodeURIComponent(JSON.stringify(["fabric"])), { headers: { "User-Agent": "KosmitaLauncher/0.2 (launcher)" } });
  if (!detailsResponse.ok) throw new Error("Nie udało się pobrać wersji moda.");
  const versions = await detailsResponse.json();
  const release = versions.find(v => v.files?.some(f => f.primary)) || versions[0];
  if (!release) throw new Error("Brak wersji tego moda zgodnej z Minecraft " + profile.version + " i Fabric.");
  const chosen = release.files.find(f => f.primary) || release.files[0];
  if (!chosen || !chosen.url || !chosen.filename.endsWith(".jar")) throw new Error("Modrinth nie udostępnia prawidłowego pliku JAR.");
  const response = await fetch(chosen.url);
  if (!response.ok) throw new Error("Pobieranie moda nie powiodło się.");
  const fileBuffer = Buffer.from(await response.arrayBuffer());
  if (chosen.hashes?.sha512) {
    const actualHash = crypto.createHash("sha512").update(fileBuffer).digest("hex");
    if (actualHash.toLowerCase() !== chosen.hashes.sha512.toLowerCase()) throw new Error("Weryfikacja sumy SHA-512 moda nie powiodła się. Plik nie został zapisany.");
  }
  const modsDir = path.join(profile.gameDir, "mods");
  fs.mkdirSync(modsDir, { recursive: true });
  const safeName = path.basename(chosen.filename).replace(/[^a-zA-Z0-9._-]/g, "_");
  const target = path.join(modsDir, safeName);
  fs.writeFileSync(target, fileBuffer);
  return { filename: safeName, path: target };
}
