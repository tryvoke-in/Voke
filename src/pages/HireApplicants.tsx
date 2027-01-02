import React from "react";
import { useNavigate } from "react-router-dom";
import { ApplicantsPanel } from "@/components/hire/dashboard/ApplicantsPanel";
import { WorkspaceSEO } from "@/components/hire/dashboard/WorkspaceSEO";

/** Applicants across all of the company's jobs. */
const HireApplicants: React.FC = () => {
  const navigate = useNavigate();
  return (
    <div className="mx-auto max-w-[1120px] px-5 py-8 sm:px-8">
      <WorkspaceSEO title="Candidates" />
      <h1 className="font-serif text-4xl tracking-tight">Candidates</h1>
      <p className="mt-1 text-sm text-zinc-600">Everyone who applied to your jobs. Search past applicants when a new role opens.</p>
      <ApplicantsPanel emptyHint="Publish a job and share its link. Applications will show up here." actionLabel="Go to jobs" onAction={() => navigate("/hire/workspace")} />
    </div>
  );
};

export default HireApplicants;
