const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("glass", {
  system: (cmd, value) => ipcRenderer.send("system", cmd, value),
  options: (fn) => ipcRenderer.on("options", (_, v) => fn(v)),
  onStats: (fn) => ipcRenderer.on("stats", (_, v) => fn(v)),
  onWidgets: (fn) => ipcRenderer.on("widgets", (_, v) => fn(v)),
  onLevels: (fn) => ipcRenderer.on("levels", (_, value) => fn(value)),
  onControls: (fn) => ipcRenderer.on("controls", (_, value) => fn(value)),
  onPinned: (fn) => ipcRenderer.on("pinned", (_, value) => fn(value)),
  onDockControl: (fn) => ipcRenderer.on("dock-control", (_, id) => fn(id)),
  command: (value) => ipcRenderer.send("command", value),
  bounds: (value) => ipcRenderer.send("card-bounds", value),
  drag: (value) => ipcRenderer.send("drag", value),
  onState: (fn) => ipcRenderer.on("state", (_, value) => fn(value)),
  onExpanded: (fn) => ipcRenderer.on("expanded", (_, value) => fn(value)),
  onMinimized: (fn) => ipcRenderer.on("minimized", (_, value) => fn(value)),
});
