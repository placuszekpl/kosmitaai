const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("kosmita", {
  getMinecraftVersions: () => ipcRenderer.invoke("minecraft:versions"),
  getLauncherProfile: () => ipcRenderer.invoke("profile:get"),
  saveOfflineProfile: (username) => ipcRenderer.invoke("profile:save-offline", username),
  prepareMinecraftInstance: (data) => ipcRenderer.invoke("minecraft:prepare-instance", data),
  installVanillaVersion: (data) => ipcRenderer.invoke("minecraft:install-vanilla", data),
  detectJava: () => ipcRenderer.invoke("minecraft:java"),
  getSkLauncher: () => ipcRenderer.invoke("sklauncher:get"),
  chooseSkLauncher: () => ipcRenderer.invoke("sklauncher:choose"),
  openSkLauncher: () => ipcRenderer.invoke("sklauncher:open"),
  inspectGame: (dir) => ipcRenderer.invoke("game:inspect", dir),
  autoDetectGame: () => ipcRenderer.invoke("game:auto-detect"),
  chooseFolder: () => ipcRenderer.invoke("game:choose-folder"),
  chooseWorkDir: () => ipcRenderer.invoke("game:choose-workdir"),
  searchMods: (data) => ipcRenderer.invoke("mods:search", data),
  installMod: (data) => ipcRenderer.invoke("mods:install", data),
  searchCurseForge: (query) => ipcRenderer.invoke("curseforge:search", query),
  importCurseForgeJar: () => ipcRenderer.invoke("curseforge:import-jar"),
  openExternal: (url) => ipcRenderer.invoke("open:external", url)
});
