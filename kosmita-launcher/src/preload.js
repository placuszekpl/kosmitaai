const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("kosmita", {
  getSkLauncher: () => ipcRenderer.invoke("sklauncher:get"),
  chooseSkLauncher: () => ipcRenderer.invoke("sklauncher:choose"),
  openSkLauncher: () => ipcRenderer.invoke("sklauncher:open"),
  inspectGame: (dir) => ipcRenderer.invoke("game:inspect", dir),
  chooseFolder: () => ipcRenderer.invoke("game:choose-folder"),
  searchMods: (data) => ipcRenderer.invoke("mods:search", data),
  installMod: (data) => ipcRenderer.invoke("mods:install", data),
  openExternal: (url) => ipcRenderer.invoke("open:external", url)
});
