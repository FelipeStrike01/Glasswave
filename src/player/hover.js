// Keep the handle and the entire path to the controls live during expansion.
// Mouse interception is narrower and follows only the rendered card.
module.exports = function hover(
  point,
  card,
  minimized,
  expanded,
  details = false,
) {
  const { x, y } = point;
  const anchor = minimized
    ? Math.abs(x - 210) < 52 && y >= 0 && y < 24
    : Math.abs(x - 210) < 130 && y >= 10 && y < 66;
  const inCard =
    x >= card.x &&
    x < card.x + card.width &&
    y >= card.y &&
    y < card.y + card.height;
  const openArea = expanded && x >= 16 && x <= 404 && y >= 0 && y < 566;
  const reach = details && x >= 390 && x < 748 && y >= 0 && y < 566;
  const bar = Math.abs(x - 210) < 53 && y >= 0 && y < 25;
  return {
    inside: anchor || bar || inCard || openArea || reach,
    intercept:
      inCard || bar || (reach && x >= 409 && x < 738 && y >= 10 && y < 558),
  };
};
