export function computeLayout(canvasWidth, canvasHeight, logicalWidth, logicalHeight) {
  const scaleX = canvasWidth / logicalWidth;
  const scaleY = canvasHeight / logicalHeight;
  const scale = Math.min(scaleX, scaleY);
  const offsetX = (canvasWidth - logicalWidth * scale) / 2;
  const offsetY = (canvasHeight - logicalHeight * scale) / 2;
  return { scale, offsetX, offsetY };
}
