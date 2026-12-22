const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("settings", {
  call: (op, value) => ipcRenderer.invoke("settings", op, value),
  listen: (fn) => ipcRenderer.on("data", (_, s) => fn(s)),
});
