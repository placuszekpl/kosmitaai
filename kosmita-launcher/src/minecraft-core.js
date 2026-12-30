const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const VERSION_MANIFEST_URL = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const USER_AGENT = "KosmitaLauncher/0.4 (+https://github.com/placuszekpl/kosmitaai)";

function assertVersionId(value) {
  const id = String(value || "").trim();
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(id)) throw new Error("Nieprawidłowy identyfikator wersji Minecraft.");
  return id;
}

async function fetchJson(url) {
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) throw new Error("Pobieranie danych Minecraft nie powiodło się (HTTP " + response.status + ").");
  return response.json();
}

async function getVersionManifest() {
  const manifest = await fetchJson(VERSION_MANIFEST_URL);
  if (!Array.isArray(manifest.versions)) throw new Error("Manifest Minecraft ma nieprawidłowy format.");
  return {
    latest: manifest.latest || {},
    versions: manifest.versions.map(v => ({
      id: v.id,
      type: v.type,
      url: v.url,
      releaseTime: v.releaseTime,
      time: v.time
    }))
  };
}

async function getVersionMetadata(versionId, manifest) {
  const id = assertVersionId(versionId);
  const source = manifest || await getVersionManifest();
  const entry = source.versions.find(v => v.id === id);
  if (!entry || !/^https:\/\//.test(entry.url)) throw new Error("Nie znaleziono oficjalnych danych dla wersji " + id + ".");
  const metadata = await fetchJson(entry.url);
  if (metadata.id !== id || !metadata.downloads || !metadata.assetIndex) {
    throw new Error("Metadane wersji " + id + " są niekompletne.");
  }
  return metadata;
}

function getInstancesRoot(userDataPath) {
  if (!userDataPath || !path.isAbsolute(userDataPath)) throw new Error("Brak prawidłowego folderu danych Kosmita Launcher.");
  return path.join(userDataPath, "instances");
}

function createInstanceDirectory(userDataPath, instanceName) {
  const name = assertVersionId(instanceName);
  const root = getInstancesRoot(userDataPath);
  const target = path.resolve(root, name);
  if (!target.startsWith(root + path.sep)) throw new Error("Nieprawidłowa ścieżka instancji.");
  fs.mkdirSync(target, { recursive: true });
  for (const folder of ["game", "mods", "logs"]) fs.mkdirSync(path.join(target, folder), { recursive: true });
  return { name, root, path: target, gameDir: path.join(target, "game"), modsDir: path.join(target, "mods") };
}

function detectJava(executable = process.platform === "win32" ? "java.exe" : "java") {
  return new Promise(resolve => {
    let output = "";
    let settled = false;
    const finish = result => { if (!settled) { settled = true; resolve(result); } };
    let child;
    try {
      child = spawn(executable, ["-version"], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    } catch (error) {
      finish({ available: false, executable, error: error.message });
      return;
    }
    child.stdout.on("data", chunk => { output += chunk.toString(); });
    child.stderr.on("data", chunk => { output += chunk.toString(); });
    child.once("error", error => finish({ available: false, executable, error: error.message }));
    child.once("close", code => {
      const match = output.match(/version\s+"([^"]+)"/i);
      finish({ available: code === 0, executable, version: match ? match[1] : null, output: output.trim(), exitCode: code });
    });
  });
}


function isAllowedLibrary(library) {
  const rules = Array.isArray(library.rules) ? library.rules : [];
  if (!rules.length) return true;
  let allowed = false;
  const osName = process.platform === "win32" ? "windows" : process.platform === "darwin" ? "osx" : "linux";
  for (const rule of rules) {
    const matches = !rule.os || rule.os.name === osName;
    if (matches) allowed = rule.action === "allow";
  }
  return allowed;
}
function safeJoin(root, relative) {
  const target = path.resolve(root, relative);
  const base = path.resolve(root) + path.sep;
  if (!target.startsWith(base)) throw new Error("Niebezpieczna ścieżka w metadanych Minecraft.");
  return target;
}
async function downloadFile(url, destination, expectedSha1) {
  if (typeof url !== "string" || !url.startsWith("https://")) throw new Error("Odrzucono niebezpieczny adres pobierania.");
  if (fs.existsSync(destination) && expectedSha1) {
    const existing = require("node:crypto").createHash("sha1").update(fs.readFileSync(destination)).digest("hex");
    if (existing.toLowerCase() === expectedSha1.toLowerCase()) return false;
  }
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) throw new Error("Pobieranie pliku Minecraft nie powiodło się (HTTP " + response.status + ").");
  const buffer = Buffer.from(await response.arrayBuffer());
  if (expectedSha1) {
    const actual = require("node:crypto").createHash("sha1").update(buffer).digest("hex");
    if (actual.toLowerCase() !== expectedSha1.toLowerCase()) throw new Error("Nie zgadza się suma SHA-1 pobranego pliku.");
  }
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const temp = destination + ".part";
  fs.writeFileSync(temp, buffer);
  fs.renameSync(temp, destination);
  return true;
}
async function mapLimit(items, limit, task) {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      await task(items[index], index);
    }
  });
  await Promise.all(workers);
}
async function installVanillaVersion(userDataPath, instanceName, versionId) {
  const instance = createInstanceDirectory(userDataPath, instanceName);
  const metadata = await getVersionMetadata(versionId);
  const gameDir = instance.gameDir;
  const versionDir = path.join(gameDir, "versions", metadata.id);
  fs.mkdirSync(versionDir, { recursive: true });
  const versionJsonPath = path.join(versionDir, metadata.id + ".json");
  fs.writeFileSync(versionJsonPath, JSON.stringify(metadata, null, 2), "utf8");
  const client = metadata.downloads?.client;
  if (!client?.url) throw new Error("Ta wersja nie udostępnia oficjalnego pliku klienta.");
  await downloadFile(client.url, path.join(versionDir, metadata.id + ".jar"), client.sha1);
  const artifacts = (metadata.libraries || [])
    .filter(isAllowedLibrary)
    .map(lib => lib.downloads?.artifact)
    .filter(a => a?.url && a?.path);
  await mapLimit(artifacts, 8, async artifact => {
    const target = safeJoin(path.join(gameDir, "libraries"), artifact.path);
    await downloadFile(artifact.url, target, artifact.sha1);
  });
  const index = metadata.assetIndex;
  if (!index?.url || !index.id) throw new Error("Metadane indeksu zasobów są niekompletne.");
  const assetIndex = await fetchJson(index.url);
  const indexPath = path.join(gameDir, "assets", "indexes", index.id + ".json");
  fs.mkdirSync(path.dirname(indexPath), { recursive: true });
  fs.writeFileSync(indexPath, JSON.stringify(assetIndex), "utf8");
  const objects = Object.values(assetIndex.objects || {});
  await mapLimit(objects, 12, async object => {
    if (!object.hash || !/^[a-f0-9]{40}$/i.test(object.hash)) throw new Error("Nieprawidłowy hash zasobu Minecraft.");
    const prefix = object.hash.slice(0, 2);
    const target = path.join(gameDir, "assets", "objects", prefix, object.hash);
    await downloadFile("https://resources.download.minecraft.net/" + prefix + "/" + object.hash, target, object.hash);
  });
  return { ...instance, version: metadata.id, versionDir, downloadedLibraries: artifacts.length, downloadedAssets: objects.length, installed: true };
}

module.exports = {
  VERSION_MANIFEST_URL,
  assertVersionId,
  getVersionManifest,
  getVersionMetadata,
  getInstancesRoot,
  createInstanceDirectory,
  detectJava,
  installVanillaVersion,
  downloadFile
};
