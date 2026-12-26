import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { HIRE_DATA_CHANGED, WorkspaceCounts, hireJobsService } from "@/services/hireJobsService";

/** Counts for the sidebar badges. Reloads when a job or application changes, and on navigation. */
export const useWorkspaceCounts = (enabled: boolean): WorkspaceCounts | null => {
  const { pathname } = useLocation();
  const [counts, setCounts] = useState<WorkspaceCounts | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    // Badges are a nicety: if they can't load, the pages themselves say what is wrong.
    const load = () => void hireJobsService.counts().then((c) => active && setCounts(c)).catch(() => {});
    load();
    window.addEventListener(HIRE_DATA_CHANGED, load);
    return () => { active = false; window.removeEventListener(HIRE_DATA_CHANGED, load); };
  }, [enabled, pathname]);
  return counts;
};
