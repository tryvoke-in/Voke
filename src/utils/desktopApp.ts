// Helpers for the Voke desktop app (Tauri). In a normal browser every helper does nothing.

type TauriGlobal = {
  core?: { invoke: (command: string) => Promise<unknown> };
};

declare global {
  interface Window {
    __VOKE_DESKTOP__?: boolean;
    __TAURI__?: TauriGlobal;
  }
}

/** True only when the page runs inside the Voke desktop app window. */
export const isDesktopApp = (): boolean =>
  typeof window !== "undefined" && window.__VOKE_DESKTOP__ === true;

/** Asks the desktop app to quit. Call it only after the result, video and feedback are saved. */
export const finishDesktopInterview = async (): Promise<void> => {
  if (!isDesktopApp()) return;
  try {
    await window.__TAURI__?.core?.invoke("finish_interview");
  } catch (err) {
    console.warn("Could not close the desktop app:", err);
  }
};
