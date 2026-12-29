/** Fraction of the run up to the window, or of the escape route still left. */
export function shipFlybyScale(fromFarEnd: number): number {
  // Keep the last quarter nearest the ship at full size. Avoid singular world matrices.
  const t = Math.max(0, Math.min(1, fromFarEnd / .75));
  return Math.max(.001, t * t * (3 - 2 * t));
}
