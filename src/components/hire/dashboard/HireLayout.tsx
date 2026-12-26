import React, { Suspense } from "react";
import { Outlet, useOutletContext } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { HireAccount, HireAccountGate } from "./HireAccountGate";

/** Shell for every /hire/workspace page: signs people in once, and keeps the sidebar in place between pages. */
const HireLayout: React.FC = () => (
  <HireAccountGate>
    {(account) => (
      <Suspense fallback={<div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-zinc-400" /></div>}>
        <Outlet context={account} />
      </Suspense>
    )}
  </HireAccountGate>
);

// eslint-disable-next-line react-refresh/only-export-components
export const useHireAccount = () => useOutletContext<HireAccount>();

export default HireLayout;
