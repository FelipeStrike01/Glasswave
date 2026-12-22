function outputBadge(btn, device) {
  const paths = {
    speaker:
      '<rect x="5" y="2" width="14" height="20" rx="3"/><circle cx="12" cy="14" r="4"/><path d="M11.5 6h1"/>',
    phones:
      '<path d="M3 15v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="12" width="5" height="9" rx="2"/><rect x="16" y="12" width="5" height="9" rx="2"/>',
    headset:
      '<path d="M3 14v-3a9 9 0 0 1 18 0v5q0 6-8 6M11 22h2"/><rect x="3" y="11" width="5" height="8" rx="2"/><rect x="16" y="11" width="5" height="8" rx="2"/>',
  };
  btn.innerHTML =
    '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">' +
    (paths[device?.kind] || paths.speaker) +
    "</svg>";
  const svg = btn.firstChild;
  svg.classList.add("outputIcon");
  btn.title = (device?.name || "Saída padrão") + " · Preferências";
  btn.setAttribute("aria-label", btn.title);
}
