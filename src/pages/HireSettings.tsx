import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { FIELD } from "@/components/hire/dashboard/formStyles";
import { useHireAccount } from "@/components/hire/dashboard/HireLayout";
import { WorkspaceSEO } from "@/components/hire/dashboard/WorkspaceSEO";

const HireSettings: React.FC = () => {
  const { user, companyName, displayName } = useHireAccount();
  const [company, setCompany] = useState(companyName);
  const [name, setName] = useState(displayName === user.email ? "" : displayName);
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    // The layout listens for the account change, so the sidebar updates by itself.
    const { error } = await supabase.auth.updateUser({ data: { company_name: company.trim(), full_name: name.trim() } });
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success("Settings saved");
  };

  return (
    <div className="mx-auto max-w-[1120px] px-5 py-8 sm:px-8">
      <WorkspaceSEO title="Settings" />
      <h1 className="font-serif text-4xl tracking-tight">Settings</h1>
      <form onSubmit={save} className="mt-6 max-w-xl space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6">
        <label className="block text-sm font-medium">Company name
          <input required minLength={2} maxLength={160} autoComplete="organization" value={company} onChange={(e) => setCompany(e.target.value)} className={FIELD} />
          <span className="mt-1.5 block text-xs font-normal text-zinc-500">Used on new jobs. Existing jobs keep their company name until you next edit them.</span>
        </label>
        <label className="block text-sm font-medium">Your name
          <input maxLength={120} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
        </label>
        <label className="block text-sm font-medium">Email
          <input value={user.email ?? ""} readOnly className={`${FIELD} bg-zinc-50 text-zinc-500`} />
        </label>
        <button type="submit" disabled={saving || company.trim().length < 2}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0F6B38] px-6 text-sm font-semibold text-white hover:bg-[#0B572D] disabled:opacity-60">
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save
        </button>
      </form>
    </div>
  );
};

export default HireSettings;
