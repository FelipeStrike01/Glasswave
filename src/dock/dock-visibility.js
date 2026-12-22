// Window frames are physical pixels. Edge detection uses desktop DIP coordinates,
// independent of the animation, so the travelling dock cannot reveal itself.
function obstructed(apps, monitor, bar) {
  return apps.some(({ frame, min, max }) => {
    if (min || !frame) return false;
    const [left, top, right, bottom] = frame;
    if (
      right <= monitor.x ||
      left >= monitor.right ||
      bottom <= monitor.y ||
      top >= monitor.bottom
    )
      return false;
    return (
      max ||
      (right > bar.x && left < bar.right && bottom > bar.y && top < bar.bottom)
    );
  });
}
function createVisibility() {
  let revealed = false,
    leaveAt = 0,
    travelUntil = 0;
  return ({ now, overlap, pointer, monitor, bounds, layout, hit, menu }) => {
    if (!overlap) {
      revealed = false;
      leaveAt = 0;
      travelUntil = 0;
      return true;
    }
    const bottom = monitor.y + monitor.height;
    const onScreen =
      pointer.x >= monitor.x &&
      pointer.x < monitor.x + monitor.width &&
      pointer.y >= monitor.y &&
      pointer.y < bottom;
    const edge = onScreen && pointer.y >= bottom - (layout.edge ?? 2);
    const x = pointer.x - bounds.x;
    const distance = bottom - pointer.y;
    const start = Math.min(layout.margin, hit?.x ?? Infinity);
    const end = Math.max(
      layout.margin + layout.base,
      hit ? hit.x + hit.width : 0,
    );
    const overIcons = x < end - layout.player - layout.pad;
    const near =
      onScreen &&
      x >= start - 10 &&
      x < end + 10 &&
      distance <= layout.bottom + layout.bar + (overIcons ? 34 : 8);
    // Extra time to reach the centered dock from a corner expires on arrival.
    if (edge || menu) {
      revealed = true;
      leaveAt = 0;
      travelUntil = near ? 0 : now + 650;
    } else if (revealed) {
      const travel =
        now < travelUntil && onScreen && distance <= layout.bottom + layout.bar;
      if (near) {
        leaveAt = 0;
        travelUntil = 0;
      } else if (!travel) {
        if (!leaveAt) leaveAt = now + (layout.delay ?? 120);
        else if (now >= leaveAt) {
          revealed = false;
          leaveAt = 0;
        }
      }
    }
    return revealed;
  };
}
// SPI_SETWORKAREA expects physical pixels. Keep a small gap above the glass.
function reservedHeight(prefs, scale) {
  return prefs.hide === "always" && !prefs.nativeBar
    ? Math.ceil((prefs.height + prefs.gap + 4) * scale)
    : 0;
}
module.exports = { obstructed, createVisibility, reservedHeight };
