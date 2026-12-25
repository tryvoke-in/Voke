export function scoreColor(score: number) {
  if (score >= 80) return "text-green-700 dark:text-green-500";
  if (score >= 60) return "text-amber-700 dark:text-yellow-500";
  return "text-red-700 dark:text-red-500";
}
