import { useSyncExternalStore } from "react";

const watch = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
};
const read = () => document.documentElement.classList.contains("dark");

/** Whether the site is in dark mode. Follows the site's own setting, not the computer's. */
export const useIsDark = () => useSyncExternalStore(watch, read, () => true);
