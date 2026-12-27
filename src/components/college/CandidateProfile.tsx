import { useEffect, useState } from "react";
import type { CandidateProfile as Profile, roomCalls } from "@/services/interviewService";

/** Who the interviewer is about to meet, with their resume. */
export default function CandidateProfile({ calls }: { calls: ReturnType<typeof roomCalls> }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    calls.profile().then((d) => setProfile(d.profile)).catch((e) => setError(e.message));
  }, [calls]);
  if (error) return <p className="text-sm text-muted-foreground">Could not load the candidate's profile: {error}</p>;
  if (!profile) return null;
  const details = [profile.branch, profile.batch && `Batch ${profile.batch}`, profile.targetRole].filter(Boolean).join(" · ");
  const links = ([["Resume", profile.resume], ["LinkedIn", profile.linkedin], ["GitHub", profile.github]] as const).filter(([, url]) => url);
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm" aria-label="Candidate">
      <div>
        <p className="font-semibold">{profile.name}</p>
        <p className="text-muted-foreground">{profile.email}{details && ` · ${details}`}</p>
      </div>
      <div className="flex gap-4">
        {links.map(([label, url]) => (
          <a key={label} href={url!} target="_blank" rel="noopener noreferrer" className="font-medium underline">{label}</a>
        ))}
        {!profile.resume && <span className="text-muted-foreground">No resume on Voke</span>}
      </div>
    </section>
  );
}
