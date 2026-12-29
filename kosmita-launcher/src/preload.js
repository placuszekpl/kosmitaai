const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("kosmita", {
  inspectGame: (dir) => ipcRenderer.invoke("game:inspect", dir),
  chooseFolder: () => ipcRenderer.invoke("game:choose-folder"),
  listProfiles: () => ipcRenderer.invoke("profiles:list"),
  createProfile: (data) => ipcRenderer.invoke("profiles:create", data),
  openExternal: (url) => ipcRenderer.invoke("open:external", url)
});
