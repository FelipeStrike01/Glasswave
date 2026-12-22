const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("panels", {
  listen: (fn) =>
    ipcRenderer.on("panel-data", (_, kind, value) => fn(kind, value)),
  action: (op, id) => ipcRenderer.send("panel-action", op, id),
});
