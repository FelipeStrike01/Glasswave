// Hover includes the path from the handle to the buttons. Only visible glass
// receives mouse input. Transparent corners and the path stay click-through.
module.exports = function hover(
  { x, y },
  card,
  minimized,
  expanded,
  details = false,
  floating = false,
) {
  const r = Math.min(card.radius || 0, card.width / 2, card.height / 2);
  const dx = Math.max(
    0,
    Math.abs(x - card.x - card.width / 2) - (card.width / 2 - r),
  );
  const dy = Math.max(
    0,
    Math.abs(y - card.y - card.height / 2) - (card.height / 2 - r),
  );
  const inCard = dx * dx + dy * dy <= r * r;
  const handle =
    minimized && !expanded && Math.abs(x - 210) <= 34 && y >= 2 && y < 10;
  const edge = minimized && Math.abs(x - 210) <= 34 && y >= 0 && y < 10;
  const openArea = expanded && x >= 16 && x <= 404 && y >= 0 && y < 566;
  const reach = details && x >= 390 && x < 748 && y >= 0 && y < 566;
  const corridor =
    !minimized && floating && Math.abs(x - 210) < 126 && y >= 0 && y < 54;
  return {
    // The renderer reports animated bounds asynchronously. Once collapsed,
    // those bounds can still describe the old card and must not hold it open.
    inside: floating && minimized && !expanded
      ? edge
      : edge || corridor || inCard || openArea || reach,
    intercept:
      (inCard && !(floating && minimized && !expanded)) ||
      (handle && !floating) ||
      (reach && x >= 409 && x < 738 && y >= 10 && y < 558),
  };
};
