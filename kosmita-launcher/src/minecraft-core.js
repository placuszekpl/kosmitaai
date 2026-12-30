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

module.exports = {
  VERSION_MANIFEST_URL,
  assertVersionId,
  getVersionManifest,
  getVersionMetadata,
  getInstancesRoot,
  createInstanceDirectory,
  detectJava
};
