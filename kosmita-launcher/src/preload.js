const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("kosmita", {
  inspectGame: (dir) => ipcRenderer.invoke("game:inspect", dir),
  chooseFolder: () => ipcRenderer.invoke("game:choose-folder"),
  listProfiles: () => ipcRenderer.invoke("profiles:list"),
  getOfflineAccount: () => ipcRenderer.invoke("account:offline:get"),
  setOfflineAccount: (data) => ipcRenderer.invoke("account:offline:set", data),
  createProfile: (data) => ipcRenderer.invoke("profiles:create", data),
  installProfile: (id) => ipcRenderer.invoke("profiles:install", id),
  searchMods: (data) => ipcRenderer.invoke("mods:search", data),
  installMod: (data) => ipcRenderer.invoke("mods:install", data),
  openExternal: (url) => ipcRenderer.invoke("open:external", url)
});
