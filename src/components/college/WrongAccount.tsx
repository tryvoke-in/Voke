import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

/** Shown when an interview page can't open. Lets the person sign in with another email and come back to the same link. */
export default function WrongAccount({ message, onRetry }: { message: string; onRetry: () => unknown }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email || ""));
  }, []);

  const change = async () => {
    setBusy(true);
    const back = window.location.pathname + window.location.search;
    // Only this browser is signed out; other devices stay signed in.
    await supabase.auth.signOut({ scope: "local" }).catch(() => null);
    window.location.assign(`/auth?redirect=${encodeURIComponent(back)}`);
  };

  return (
    <main className="mx-auto flex min-h-[80vh] max-w-md items-center p-4">
      <section className="w-full space-y-5 rounded-2xl border bg-card p-6 text-center shadow-sm">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted"><UserRound className="h-6 w-6" /></span>
        <div className="space-y-2">
          <h1 className="text-xl font-bold">We could not open this interview</h1>
          <p role="alert" className="break-words text-sm text-muted-foreground">{message}</p>
        </div>
        <div className="space-y-2">
          <Button className="w-full" disabled={busy} onClick={change}>
            {busy ? "Please wait..." : email ? "Sign in with another email" : "Sign in"}
          </Button>
          <Button className="w-full" variant="ghost" disabled={busy} onClick={() => onRetry()}>Try again</Button>
        </div>
        <p className="text-xs text-muted-foreground">You come back to this interview after signing in.</p>
      </section>
    </main>
  );
}
