import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { HomePage } from './pages/HomePage';
import { CustomerAccountPage } from './pages/CustomerAccountPage';
import { supabase } from './lib/supabase';

const REFERRAL_STORAGE_KEY = 'dronam_referral_code';

function ReferralTracker() {
  const location = useLocation();
  const navigate = useNavigate();

  // 1. Capture ?ref=CODE from the URL and persist in localStorage
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const refParam = params.get('ref');
    if (refParam && refParam.trim()) {
      localStorage.setItem(REFERRAL_STORAGE_KEY, refParam.trim().toUpperCase());
      params.delete('ref');
      const cleanSearch = params.toString();
      navigate(
        {
          pathname: location.pathname,
          search: cleanSearch ? `?${cleanSearch}` : '',
        },
        { replace: true }
      );
    }
  }, [location.pathname, location.search, navigate]);

  // 2. Apply saved referral code whenever the customer signs in or signs up
  useEffect(() => {
    const syncReferralForUser = async (userId: string | undefined) => {
      if (!userId) return;
      const savedCode = localStorage.getItem(REFERRAL_STORAGE_KEY);
      if (!savedCode) return;

      const { error } = await supabase.rpc('apply_referral_code', {
        p_code: savedCode,
      });

      if (!error) {
        localStorage.removeItem(REFERRAL_STORAGE_KEY);
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      syncReferralForUser(data.session?.user?.id);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      syncReferralForUser(session?.user?.id);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <ReferralTracker />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/account" element={<CustomerAccountPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;