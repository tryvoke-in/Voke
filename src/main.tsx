import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { isStaleAssetError, recoverFromStaleAssets } from "./lib/staleAssets";

// A new release can leave this tab asking for files that are gone or badly cached.
window.addEventListener("vite:preloadError", (event) => {
  recoverFromStaleAssets((event as Event & { payload?: unknown }).payload);
});

window.addEventListener("unhandledrejection", (event) => {
  if (isStaleAssetError(event.reason)) recoverFromStaleAssets(event.reason);
});

const container = document.getElementById("root")!;
createRoot(container).render(<App />);
