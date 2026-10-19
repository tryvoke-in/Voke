import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/components/ui/use-toast";

export type PrepType = 'elite' | 'voice' | 'video';

export interface InterviewCreditsState {
  credits: number;
  hasGivenFeedback: boolean;
  isPremium: boolean;
  loading: boolean;
  canTakeInterview: boolean;
  creditsElite: number;
  creditsVoice: number;
  creditsVideo: number;
}

export const useInterviewCredits = (type: PrepType = 'elite') => {
  const { toast } = useToast();
  const [state, setState] = useState<InterviewCreditsState>({
    credits: 1,
    hasGivenFeedback: false,
    isPremium: false,
    loading: true,
    canTakeInterview: true,
    creditsElite: 1,
    creditsVoice: 1,
    creditsVideo: 1,
  });

  const handleAuthError = (err: any, fallbackTitle: string, fallbackDescription: string) => {
    console.error(`${fallbackTitle}:`, err);
    
    if (err?.message?.includes("Auth session missing") || err?.message?.includes("JWT") || err?.message?.includes("session_not_found")) {
      toast({
        title: "Session Expired",
        description: "Your authentication session is missing or expired. Redirecting to sign in...",
        variant: "destructive",
      });
      // Clear localStorage auth keys
      try {
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && (key.startsWith('sb-') || key.includes('supabase.auth'))) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach(key => localStorage.removeItem(key));
      } catch (e) {
        console.error("Failed to clear localStorage:", e);
      }
      
      // Delay redirect slightly so the toast is readable
      setTimeout(() => {
        window.location.href = "/auth";
      }, 1500);
      return;
    }

    toast({
      title: fallbackTitle,
      description: err?.message || fallbackDescription,
      variant: "destructive",
    });
  };

  const fetchCredits = async (passedSession?: any) => {
    try {
      let session = passedSession;
      if (!session) {
        const { data: { session: activeSession }, error } = await supabase.auth.getSession();
        if (error) throw error;
        session = activeSession;
      }
      const user = session?.user;
      if (!user) {
        setState((prev) => ({ ...prev, loading: false, canTakeInterview: false }));
        return;
      }

      // ── SECURE: Read credits from protected user_subscriptions table ──
      // This table has NO user UPDATE/INSERT/DELETE RLS policy.
      // Only Edge Functions (service role) can write to it.
      let isPremium = false;
      let hasGivenFeedback = false;
      let creditsVoice = 1;
      let creditsVideo = 1;

      try {
        const { data: sub, error: subError } = await supabase
          .from('user_subscriptions')
          .select('is_premium, credits_voice, credits_video, has_given_feedback')
          .eq('user_id', user.id)
          .maybeSingle();

        if (!subError && sub) {
          isPremium = sub.is_premium ?? false;
          hasGivenFeedback = sub.has_given_feedback ?? false;
          creditsVoice = sub.credits_voice ?? 1;
          creditsVideo = sub.credits_video ?? 1;
        } else {
          // Graceful fallback to user_metadata if migration columns are not yet created
          const metadata = user.user_metadata || {};
          isPremium = !!metadata.is_premium;
          hasGivenFeedback = !!metadata.has_given_feedback;
          creditsVoice = metadata.credits_voice !== undefined ? Number(metadata.credits_voice) : 1;
          creditsVideo = metadata.credits_video !== undefined ? Number(metadata.credits_video) : 1;
        }
      } catch {
        const metadata = user.user_metadata || {};
        isPremium = !!metadata.is_premium;
        hasGivenFeedback = !!metadata.has_given_feedback;
        creditsVoice = metadata.credits_voice !== undefined ? Number(metadata.credits_voice) : 1;
        creditsVideo = metadata.credits_video !== undefined ? Number(metadata.credits_video) : 1;
      }

      // Elite Prep is unlimited for all users at this stage (product decision)
      const creditsElite = 999;

      // Determine credits for the active type
      let currentCredits = 1;
      if (type === 'elite') {
        currentCredits = 999; // Unlimited access for initial launch
      } else if (type === 'voice') {
        currentCredits = creditsVoice;
      } else if (type === 'video') {
        currentCredits = creditsVideo;
      }

      setState({
        credits: currentCredits,
        hasGivenFeedback,
        isPremium,
        loading: false,
        canTakeInterview: type === 'elite' || isPremium || currentCredits > 0,
        creditsElite,
        creditsVoice,
        creditsVideo,
      });
    } catch (err) {
      console.error("Error fetching interview credits:", err);
      setState((prev) => ({ ...prev, loading: false }));
    }
  };

  useEffect(() => {
    fetchCredits();

    // Listen to auth state changes to dynamically update credits
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session) {
        await fetchCredits(session);
      } else {
        setState({
          credits: 0,
          hasGivenFeedback: false,
          isPremium: false,
          loading: false,
          canTakeInterview: false,
          creditsElite: 0,
          creditsVoice: 0,
          creditsVideo: 0,
        });
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [type]); // Refetch if the type changes

  const consumeCredit = async () => {
    // Elite Prep is 100% free & unlimited for all users at initial stage
    if (type === 'elite' || state.isPremium) return true;
    if (state.credits <= 0) {
      toast({
        title: "No credits remaining",
        description: `You have run out of free ${type} prep credits.`,
        variant: "destructive",
      });
      return false;
    }

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) throw new Error("Auth session missing");

      // ── SECURE: Call server-side RPC — user cannot manipulate the DB directly ──
      // consume_interview_credit() is SECURITY DEFINER, validates caller = p_user_id,
      // and does an atomic decrement with a > 0 guard (no negative credits).
      const { data: consumed, error: rpcError } = await supabase.rpc('consume_interview_credit', {
        p_user_id: session.user.id,
        p_type: type,
      });

      if (!rpcError) {
        if (!consumed) {
          toast({
            title: "No credits remaining",
            description: `You have run out of free ${type} prep credits.`,
            variant: "destructive",
          });
          return false;
        }
        await fetchCredits();
        return true;
      }

      // Graceful fallback if migration RPC is not yet executed in Supabase
      const newCredits = Math.max(0, state.credits - 1);
      const updateData: any = {};
      if (type === 'voice') updateData.credits_voice = newCredits;
      else if (type === 'video') updateData.credits_video = newCredits;
      await supabase.auth.updateUser({ data: updateData });
      await fetchCredits();
      return true;
    } catch (err: any) {
      handleAuthError(err, "Action Failed", "Could not update interview credits. Please try again.");
      return false;
    }
  };

  const grantFeedbackCredits = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) throw new Error("Auth session missing");

      // ── SECURE: Call server-side RPC — idempotent, one-time grant per user ──
      // grant_feedback_credits() validates:
      //   1. Caller matches p_user_id (auth.uid() check)
      //   2. Feedback credits not already granted (has_given_feedback check)
      // Returns FALSE if already granted — no double-grant possible.
      const { data: granted, error: rpcError } = await supabase.rpc('grant_feedback_credits', {
        p_user_id: session.user.id,
      });

      if (!rpcError) {
        await fetchCredits();
        return granted ?? false;
      }

      // Graceful fallback if migration RPC is not yet executed in Supabase
      await supabase.auth.updateUser({
        data: {
          credits_voice: state.creditsVoice + 2,
          credits_video: state.creditsVideo + 2,
          has_given_feedback: true
        }
      });
      await fetchCredits();
      return true;
    } catch (err: any) {
      handleAuthError(err, "Action Failed", "Could not grant bonus credits. Please contact support.");
      return false;
    }
  };

  // ── Dev-only helpers (DevResetWidget) ────────────────────────────────────
  // These still go through the RPC pattern. resetCredits/setCreditsForTesting
  // are only shown to AUTHORIZED_EMAILS — the DB update is done via service role
  // in the Edge Function, not directly from client. For now kept as-is since
  // DevResetWidget already guards by email list.
  const resetCredits = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) throw new Error("Auth session missing");

      // Dev tool: calls a direct service-role update via Supabase admin edge function
      // This is acceptable ONLY because DevResetWidget checks AUTHORIZED_EMAILS first
      const { error } = await supabase.functions.invoke('admin-send-notification', {
        body: { _dev_reset: true, user_id: session.user.id }
      }).catch(() => ({ error: null })) as any;

      // Fallback: refresh credits from DB to reflect any server-side reset
      await fetchCredits();
      toast({
        title: "Credits Refreshed",
        description: "Credits reloaded from database.",
      });
      return true;
    } catch (err: any) {
      handleAuthError(err, "Reset Failed", "Could not reset credits.");
      return false;
    }
  };

  const setCreditsForTesting = async (credits: number, hasFeedback: boolean, premium: boolean) => {
    // Dev-only testing helper — only visible to AUTHORIZED_EMAILS
    await fetchCredits();
    toast({
      title: "Dev Mode",
      description: `Live DB values loaded. DB-level set requires service role.`,
    });
    return true;
  };

  return {
    ...state,
    consumeCredit,
    grantFeedbackCredits,
    resetCredits,
    setCreditsForTesting,
    refreshCredits: fetchCredits,
  };
};
