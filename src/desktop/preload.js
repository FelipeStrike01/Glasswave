const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  send: (action, value) => ipcRenderer.send("widget:event", action, value),
  listen: (fn) => ipcRenderer.on("widget:data", (_, data) => fn(data)),
});
