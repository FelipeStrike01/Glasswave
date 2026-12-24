const fs = require("node:fs");
const path = require("node:path");
const { dialog } = require("electron");

function directory() { return path.join(require("electron").app.getPath("userData"), "desktop-fonts"); }
function valid(bytes) {
  return bytes.length >= 12 && bytes.length <= 5 * 1024 * 1024 &&
    (bytes.subarray(0, 4).equals(Buffer.from([0, 1, 0, 0])) || bytes.toString("ascii", 0, 4) === "OTTO");
}
function read() {
  const result = {};
  for (const name of ["Anurati", "Aquatico"]) {
    try {
      const bytes = fs.readFileSync(path.join(directory(), name + ".font"));
      if (valid(bytes)) result[name] = "data:font/otf;base64," + bytes.toString("base64");
    } catch {}
  }
  return result;
}
async function choose(win) {
  const selection = await dialog.showMessageBox(win, {
    type: "question", buttons: ["Anurati", "Aquatico", "Cancelar"], cancelId: 2,
    message: "Qual fonte licenciada deseja adicionar?",
  });
  const name = ["Anurati", "Aquatico"][selection.response];
  if (!name) return false;
  const result = await dialog.showOpenDialog(win, { properties: ["openFile"], filters: [{ name: "Fontes", extensions: ["otf", "ttf"] }] });
  if (result.canceled || !result.filePaths[0]) return false;
  const file = result.filePaths[0];
  if (fs.statSync(file).size > 5 * 1024 * 1024) throw Error("Fonte muito grande");
  const bytes = fs.readFileSync(file);
  if (!valid(bytes)) throw Error("Arquivo de fonte inválido");
  fs.mkdirSync(directory(), { recursive: true });
  fs.writeFileSync(path.join(directory(), name + ".font"), bytes);
  return true;
}
module.exports = { read, choose };
