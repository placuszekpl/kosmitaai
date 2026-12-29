const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("kosmita", {
  inspectGame: (dir) => ipcRenderer.invoke("game:inspect", dir),
  chooseFolder: () => ipcRenderer.invoke("game:choose-folder"),
  openExternal: (url) => ipcRenderer.invoke("open:external", url)
});
