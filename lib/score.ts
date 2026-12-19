export const MAX_SCORE = 100;
export const MAX_STARS = 5;

export function clampScore(score: number) {
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(MAX_SCORE, score));
}

export function scoreToStars(score: number) {
  return Math.round((clampScore(score) / MAX_SCORE) * MAX_STARS * 10) / 10;
}

export function starFill(score: number, index: number) {
  const stars = scoreToStars(score);
  const fill = stars - index;
  if (fill >= 1) return 1;
  if (fill <= 0) return 0;
  return fill;
}
