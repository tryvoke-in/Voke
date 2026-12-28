import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { opensDark } from "@/utils/theme";

/** Sets light or dark mode whenever the visitor moves to another page. */
export default function PageTheme() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", opensDark(pathname));
  }, [pathname]);
  return null;
}
