import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { VokeLoader } from '@/components/ui/VokeLoader';
import { savePendingAuthRedirect } from '@/utils/authRedirect';

export const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const location = useLocation();

  useEffect(() => {
    let mounted = true;

    const checkAuth = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (mounted) {
          setIsAuthenticated(!!session);
        }
      } catch (error) {
        if (mounted) {
          setIsAuthenticated(false);
        }
      }
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        setIsAuthenticated(!!session);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  if (isAuthenticated === null) {
    return <VokeLoader message="Authenticating..." />;
  }

  if (!isAuthenticated) {
    // Save the attempted URL persistently so OAuth / email verification always return here
    const intended = `${location.pathname}${location.search}`;
    savePendingAuthRedirect(intended, intended.startsWith('/college/assessment'));
    return <Navigate to={`/auth?redirect=${encodeURIComponent(intended)}`} replace />;
  }

  return <>{children}</>;
};
