const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("settings", {
  call: (op, value) => ipcRenderer.invoke("settings", op, value),
  onWidgets: (fn) => ipcRenderer.on("show-widgets", () => fn()),
  onUpdates: (fn) => ipcRenderer.on("show-updates", () => fn()),
  listen: (fn) => ipcRenderer.on("data", (_, s) => fn(s)),
});
