const { ipcRenderer, contextBridge } = require("electron");
contextBridge.exposeInMainWorld("dock", {
  listen: (render, point, track, command, reveal) => {
    ipcRenderer.on("reveal", (_, value) => reveal(value));
    ipcRenderer.on("icons", (_, rows, layout) => render(rows, layout));
    ipcRenderer.on("rest", () => point(null));
    ipcRenderer.on("enter", (_, p) => point(p.x, p.y));
    ipcRenderer.on("track", (_, s) => track(s));
    ipcRenderer.on("media-command", (_, id) => command(id));
  },
  options: (fn) => ipcRenderer.on("options", (_, v) => fn(v)),
  surface: (b) => ipcRenderer.send("dock-surface", b),
  media: (id) => ipcRenderer.send("dock-media", id),
  peek: (i, x) => ipcRenderer.send("dock-preview", i, x),
  action: (i, right = false) => ipcRenderer.send("dock-action", i, right),
  attached: (fn) => ipcRenderer.on("attached", (_, v) => fn(v)),
  onDismiss: (fn) => ipcRenderer.on("dismiss-player", () => fn()),
  beat: () => ipcRenderer.send("dock-beat"),
});
