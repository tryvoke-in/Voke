/** Pages that open in light mode: the whole college module and the student sign-in. Keep in step with index.html. */
const LIGHT_BY_DEFAULT = /^\/(college|auth)(\/|$)/;

/** Whether a page opens dark: the home page always, otherwise the visitor's own choice, otherwise the page's default. */
export function opensDark(path: string): boolean {
  if (path === "/") return true;
  let chosen: string | null = null;
  try { chosen = localStorage.getItem("theme"); } catch { /* storage is blocked: use the default */ }
  if (chosen === "light" || chosen === "dark") return chosen === "dark";
  return !LIGHT_BY_DEFAULT.test(path);
}
