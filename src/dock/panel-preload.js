const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("panels", {
  listen: (fn) =>
    ipcRenderer.on("panel-data", (_, kind, value) => fn(kind, value)),
  volume: (id, v) => ipcRenderer.send("panel-action", "volume", id, v),
  action: (op, id) => ipcRenderer.send("panel-action", op, id),
});
