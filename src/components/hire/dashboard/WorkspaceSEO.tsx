import React from "react";
import { SEO } from "@/components/SEO";

/** Tab title for a workspace page. Never indexed. */
export const WorkspaceSEO: React.FC<{ title: string }> = ({ title }) => (
  <SEO title={`${title} | Voke for Companies`} description="Your Voke for Companies workspace." robots="noindex, nofollow" />
);
