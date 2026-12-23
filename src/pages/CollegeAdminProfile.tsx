import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Building2, Mail, User, Phone, MapPin, Globe, Upload, CheckCircle2 } from "lucide-react";
import { collegeService, isCollegeSessionExpired, College } from "@/services/collegeService";
import { toast } from "sonner";
import { CollegePortalShell } from "@/components/college/CollegePortalShell";

const iconClass = "pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground";

const CollegeAdminProfile = () => {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [college, setCollege] = useState<College | null>(null);

  // Form State
  const [name, setName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [domains, setDomains] = useState("");
  const [location, setLocation] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [logoUrl, setLogoUrl] = useState("");

  useEffect(() => {
    const session = collegeService.getCollegeSession();
    if (!session) {
      navigate("/college/auth", { replace: true });
      return;
    }
    setCollege(session);
    setName(session.name);
    setAdminName(session.adminName);
    setAdminEmail(session.adminEmail);
    setDomains((session.domains || []).join(", "));
    setLocation(session.location || "");
    setContactPhone(session.contactPhone || "");
    setLogoUrl(session.logoUrl || "");
    setIsLoading(false);
  }, [navigate]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!college) return;
    
    setIsSaving(true);
    
    try {
      const cleanDomains = domains
        .split(",")
        .map(d => d.trim().replace(/^@/, "").toLowerCase())
        .filter(Boolean);

      const updates: Partial<College> = {
        name,
        adminName,
        adminEmail,
        domains: cleanDomains,
        location,
        contactPhone,
        logoUrl
      };

      const saved = await collegeService.updateCollegeAsync(updates);
      setCollege(saved);
      setDomains((saved.domains || []).join(", "));
      toast.success("Profile updated successfully!");
    } catch (error) {
      toast.error((error as Error).message || "Failed to update profile. Please try again.");
      if (isCollegeSessionExpired(error)) navigate("/college/auth", { replace: true });
      console.error(error);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-4 border-voke-600 border-t-transparent animate-spin" />
      </div>
    );
  }

  const fieldClass = "h-11 rounded-xl bg-background pl-10";

  return (
    <CollegePortalShell college={college} active="profile" title="Admin Profile">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <Avatar className="h-16 w-16 rounded-xl">
          <AvatarImage src={logoUrl} alt="" className="object-cover" />
          <AvatarFallback className="rounded-2xl bg-primary text-2xl font-semibold uppercase text-white">
            {name?.slice(0, 2) || "U"}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">
            {name}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            Institutional Admin Account
            <span className="inline-flex items-center gap-1.5 font-medium text-voke-600 dark:text-voke-300">
              <CheckCircle2 className="h-4 w-4" />
              Verified Partner
            </span>
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="mt-8 overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(40,33,26,0.03)]">
        <section className="grid gap-6 p-5 md:p-8 xl:grid-cols-[240px_minmax(0,1fr)] xl:gap-10">
          <h2 className="text-base font-semibold">Organization Details</h2>
          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="college-name">Organization Name</Label>
              <div className="relative">
                <Building2 className={iconClass} />
                <Input id="college-name" value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} required />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="college-location">Location</Label>
              <div className="relative">
                <MapPin className={iconClass} />
                <Input id="college-location" value={location} onChange={(e) => setLocation(e.target.value)} className={fieldClass} />
              </div>
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="college-domains">Authorized Email Domains (Optional, comma separated)</Label>
              <div className="relative">
                <Globe className={iconClass} />
                <Input
                  id="college-domains"
                  value={domains}
                  onChange={(e) => setDomains(e.target.value)}
                  className={fieldClass}
                  placeholder="university.edu.in, nst.edu.in (optional)"
                />
              </div>
              <p className="text-sm text-muted-foreground">
                Optional: Students registering with these domains will automatically appear in your roster. You can also manually add students anytime from your dashboard.
              </p>
            </div>
          </div>
        </section>

        <section className="grid gap-6 border-t border-border p-5 md:p-8 xl:grid-cols-[240px_minmax(0,1fr)] xl:gap-10">
          <h2 className="text-base font-semibold">Admin Details</h2>
          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="admin-name">Admin Name</Label>
              <div className="relative">
                <User className={iconClass} />
                <Input id="admin-name" value={adminName} onChange={(e) => setAdminName(e.target.value)} className={fieldClass} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-email">Admin Email</Label>
              <div className="relative">
                <Mail className={iconClass} />
                <Input
                  id="admin-email"
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className={fieldClass}
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-phone">Contact Phone</Label>
              <div className="relative">
                <Phone className={iconClass} />
                <Input id="admin-phone" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className={fieldClass} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="logo-url">Profile Logo URL</Label>
              <div className="relative">
                <Upload className={iconClass} />
                <Input
                  id="logo-url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://..."
                  className={fieldClass}
                />
              </div>
            </div>
          </div>
        </section>

        <div className="flex justify-end border-t border-border bg-muted/40 px-5 py-4 md:px-8">
          <Button type="submit" disabled={isSaving} className="rounded-xl px-6 font-semibold">
            {isSaving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </form>
    </CollegePortalShell>
  );
};

export default CollegeAdminProfile;
