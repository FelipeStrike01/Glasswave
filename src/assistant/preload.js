const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("assistant", {
  send: (op, value) => ipcRenderer.send("assistant", op, value),
  listen: (fn) => ipcRenderer.on("view", (_, data) => fn(data)),
});
