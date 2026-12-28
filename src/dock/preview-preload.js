const { ipcRenderer } = require("electron");
let id;
const send = (op) => ipcRenderer.send("preview-action", op, id);
window.addEventListener("DOMContentLoaded", () => {
  let inside = false;
  const enter = () => { if (!inside) { inside = true; send("enter"); } };
  window.addEventListener("pointerenter", enter);
  window.addEventListener("pointerleave", () => { inside = false; send("exit"); });
  document.addEventListener("pointermove", enter, { passive: true });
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
    : "Prévia indisponível · Clique para abrir";
});
