const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("settings", {
  call: (op, value) => ipcRenderer.invoke("settings", op, value),
  onAssistant: (fn) => ipcRenderer.on("show-assistant", () => fn()),
  onWidgets: (fn) => ipcRenderer.on("show-widgets", () => fn()),
  onDesktop: (fn) => ipcRenderer.on("show-desktop", () => fn()),
  onUpdates: (fn) => ipcRenderer.on("show-updates", () => fn()),
  listen: (fn) => ipcRenderer.on("data", (_, s) => fn(s)),
});
