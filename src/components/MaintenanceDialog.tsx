import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";

/** True when Supabase has blocked the project (for example, a quota limit). */
export const isServiceRestricted = (message: unknown): boolean =>
  typeof message === "string" && /service for this project is restricted|exceed_\w+_quota/i.test(message);

/** Asks the database once; used before Google/GitHub sign-in, which leaves the page. */
export const checkServiceRestricted = async (): Promise<boolean> => {
  const { error } = await supabase.from("profiles").select("id").limit(1);
  return isServiceRestricted(error?.message);
};

export const MaintenanceDialog = ({ open, onClose }: { open: boolean; onClose: () => void }) => (
  <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
    <DialogContent className="max-w-md rounded-3xl text-center">
      <DialogHeader className="items-center sm:text-center">
        <div className="text-5xl" aria-hidden="true">🛠️</div>
        <DialogTitle className="text-2xl">Voke is under maintenance</DialogTitle>
        <DialogDescription className="text-base leading-relaxed">
          Sign-in and interviews are not working right now. We are fixing it and will be back soon. Your account does
          not need any action from you. Sorry for the trouble.
        </DialogDescription>
      </DialogHeader>
      <DialogFooter className="sm:justify-center">
        <Button onClick={onClose} className="rounded-xl bg-[#0F6B38] px-10 text-white hover:bg-[#0B572D]">
          Got it
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
