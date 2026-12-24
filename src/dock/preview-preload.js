const { ipcRenderer } = require("electron");
let id;
const send = (op) => ipcRenderer.send("preview-action", op, id);
window.addEventListener("DOMContentLoaded", () => {
  document.onmouseenter = () => send("enter");
  document.onmouseleave = () => send("exit");
  document.onpointermove = () => {
    if (!document.body.dataset.over) {
      send("enter");
      document.body.dataset.over = "1";
    }
  };
  document.onpointerleave = () => {
    delete document.body.dataset.over;
    send("exit");
  };
  document
    .querySelectorAll("button")
    .forEach((b) => (b.onclick = () => send(b.id)));
  document.querySelector("span").onclick = () => send("activate");
});
ipcRenderer.on("preview-data", (_, data) => {
  id = data.id;
  const many = data.total > 1;
  document.querySelector("span").textContent =
    (many ? data.index + 1 + "/" + data.total + " · " : "") + data.title;
  for (const op of ["prev", "next"]) document.getElementById(op).hidden = !many;
  document.getElementById("activate").textContent = data.live
    ? ""
    : "Mostrar janela";
});
