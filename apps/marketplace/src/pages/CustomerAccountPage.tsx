import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Phone,
  MessageCircle,
  Star,
  RotateCcw,
  UserCheck,
  LogOut,
  Wallet,
  Gift,
  Copy,
  Check,
  PlusCircle,
  Share2,
} from 'lucide-react';
import {
  CallParticipantRole,
  CustomerProfile,
  formatCurrency,
  isOrderCallAllowed,
} from '@menuorbit/shared';
import { STOREFRONT_BASE_URL, supabase } from '../lib/supabase';
import { InAppOrderCallModal } from '../components/InAppOrderCallModal';

interface WalletTransactionRow {
  id: string;
  type: 'topup' | 'referral_reward' | 'order_spend' | 'refund';
  amount: number;
  description: string | null;
  created_at: string;
}

export function CustomerAccountPage() {
  const [user, setUser] = useState<any>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [authError, setAuthError] = useState('');

  // Customer Profile + Wallet & Referral fields
  const [profile, setProfile] = useState<
    Partial<CustomerProfile> & {
      referral_code?: string | null;
      referred_by?: string | null;
      wallet_balance?: number;
    }
  >({
    full_name: '',
    phone: '',
    city: '',
    pincode: '',
    dietary_preference: 'all',
    favorite_cuisines: [],
    marketing_opt_in: true,
    referral_code: null,
    referred_by: null,
    wallet_balance: 0,
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  // Wallet Top-Up & Referral Settings
  const [commissionRate, setCommissionRate] = useState<number>(2);
  const [maxWalletCap, setMaxWalletCap] = useState<number>(1000);
  const [topupAmount, setTopupAmount] = useState<string>('200');
  const [toppingUp, setToppingUp] = useState(false);
  const [walletMsg, setWalletMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [transactions, setTransactions] = useState<WalletTransactionRow[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);

  // Orders & Reviews
  const [orders, setOrders] = useState<any[]>([]);
  const [ratingOrder, setRatingOrder] = useState<any | null>(null);
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');

  // In-App Voice Call
  const [activeCall, setActiveCall] = useState<{
    orderId: string;
    orderNumber: string;
    orderStatus: string;
    targetRole: CallParticipantRole;
    targetName: string;
  } | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user || null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user || null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const loadCustomerData = async (uid: string, userEmail?: string) => {
    const [{ data: settingsData }, { data: existingProf }] = await Promise.all([
      supabase
        .from('marketplace_settings')
        .select('referral_commission_percent, max_wallet_topup_balance')
        .eq('id', 1)
        .maybeSingle(),
      supabase.from('customer_profiles').select('*').eq('id', uid).maybeSingle(),
    ]);

    if (settingsData) {
      setCommissionRate(Number(settingsData.referral_commission_percent ?? 2));
      setMaxWalletCap(Number(settingsData.max_wallet_topup_balance ?? 1000));
    }

    if (existingProf && existingProf.referral_code) {
      setProfile(existingProf);
    } else {
      // Ensure row exists and has a generated referral_code
      const fallbackCode = uid.replace(/-/g, '').slice(0, 8).toUpperCase();
      const { data: createdProf } = await supabase
        .from('customer_profiles')
        .upsert({
          id: uid,
          email: userEmail || existingProf?.email || null,
          referral_code: existingProf?.referral_code || fallbackCode,
          marketing_opt_in: existingProf?.marketing_opt_in ?? true,
        })
        .select('*')
        .maybeSingle();

      if (createdProf) {
        setProfile(createdProf);
      } else {
        setProfile((prev) => ({
          ...prev,
          ...(existingProf || {}),
          referral_code: existingProf?.referral_code || fallbackCode,
        }));
      }
    }

    const [{ data: txRows }, { data: orderRows }] = await Promise.all([
      supabase
        .from('wallet_transactions')
        .select('id, type, amount, description, created_at')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(30),
      supabase
        .from('orders')
        .select(
          `*, restaurants(name, slug, phone), delivery_riders(full_name, phone, vehicle_number), order_items(item_name, quantity)`
        )
        .eq('customer_user_id', uid)
        .order('created_at', { ascending: false }),
    ]);

    if (txRows) setTransactions(txRows as WalletTransactionRow[]);
    if (orderRows) setOrders(orderRows);
  };

  useEffect(() => {
    if (user?.id) loadCustomerData(user.id, user.email);
  }, [user?.id]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (isSignUp) {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) {
        setAuthError(error.message);
        return;
      }
      if (data.user) {
        await supabase.from('customer_profiles').upsert({
          id: data.user.id,
          email,
          referral_code: data.user.id.replace(/-/g, '').slice(0, 8).toUpperCase(),
          marketing_opt_in: true,
        });
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setAuthError(error.message);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    await supabase.from('customer_profiles').upsert({
      id: user.id,
      email: user.email,
      full_name: profile.full_name || null,
      phone: profile.phone || null,
      city: profile.city || null,
      pincode: profile.pincode || null,
      dietary_preference: profile.dietary_preference || 'all',
      favorite_cuisines: profile.favorite_cuisines || [],
      marketing_opt_in: profile.marketing_opt_in ?? true,
      updated_at: new Date().toISOString(),
    });
    setSavingProfile(false);
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2500);
  };

  const handleWalletTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setWalletMsg(null);

    const amt = Number(topupAmount);
    if (!amt || amt <= 0) {
      setWalletMsg({ type: 'err', text: 'Enter a valid amount greater than ₹0.' });
      return;
    }

    setToppingUp(true);
    const { error } = await supabase.rpc('add_wallet_topup', { p_amount: amt });
    setToppingUp(false);

    if (error) {
      setWalletMsg({ type: 'err', text: error.message });
      return;
    }

    setWalletMsg({ type: 'ok', text: `₹${amt} added to your Dronam Wallet!` });
    loadCustomerData(user.id, user.email);
  };

  const effectiveReferralCode =
    profile.referral_code ||
    (user?.id ? user.id.replace(/-/g, '').slice(0, 8).toUpperCase() : '');

  const referralLink = effectiveReferralCode
    ? `${window.location.origin}/?ref=${effectiveReferralCode}`
    : '';

  const handleCopyReferral = async () => {
    if (!referralLink) return;
    await navigator.clipboard.writeText(referralLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

const handleShareWhatsApp = () => {
    if (!referralLink) return;
    const text = encodeURIComponent(
      `Order fresh food directly from local restaurants on Dronam! Use my invite link: ${referralLink}`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !ratingOrder) return;
    await supabase.from('restaurant_reviews').insert({
      restaurant_id: ratingOrder.restaurant_id,
      order_id: ratingOrder.id,
      customer_user_id: user.id,
      customer_name: profile.full_name || ratingOrder.customer_name || 'Verified Diner',
      rating: stars,
      comment: comment.trim() || null,
    });
    setRatingOrder(null);
    setComment('');
    loadCustomerData(user.id, user.email);
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white w-full max-w-sm p-6 rounded-2xl border border-slate-200 space-y-5">
          <Link to="/" className="inline-flex items-center gap-1 text-xs font-bold text-slate-500">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Restaurants
          </Link>

          <div>
            <h1 className="text-xl font-black text-slate-900">
              {isSignUp ? 'Create Diner Account' : 'Sign In to Dronam'}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Manage your Dronam Wallet, earn {commissionRate}% referral rewards, and track orders.
            </p>
          </div>

          <form onSubmit={handleAuth} className="space-y-3">
            <input
              type="email"
              required
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm"
            />
            <input
              type="password"
              required
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm"
            />
            {authError && <p className="text-xs text-rose-600 font-semibold">{authError}</p>}
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-orange-600 text-white text-sm font-bold hover:bg-orange-700"
            >
              {isSignUp ? 'Create Account' : 'Sign In'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => setIsSignUp(!isSignUp)}
            className="w-full text-center text-xs font-bold text-orange-600 hover:underline"
          >
            {isSignUp ? 'Already have an account? Sign In' : 'New here? Create a free account'}
          </button>
        </div>
      </div>
    );
  }

  const walletBalance = Number(profile.wallet_balance || 0);
  const remainingTopupRoom = Math.max(0, maxWalletCap - walletBalance);
  const totalReferralEarned = transactions
    .filter((t) => t.type === 'referral_reward')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  return (
    <div className="min-h-screen bg-slate-50 pb-14">
      <header className="bg-white border-b border-slate-200 px-4 py-3.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <ArrowLeft className="h-4 w-4" /> Explore Restaurants
          </Link>
          <button
            onClick={() => supabase.auth.signOut()}
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-rose-600"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        {/* Top Row: Dronam Wallet + Refer & Earn */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Wallet Card (Max ₹1,000 top-up cap) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-9 w-9 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
                  <Wallet className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-extrabold text-sm text-slate-900">Dronam Wallet</h2>
                  <p className="text-[11px] text-slate-500">
                    Use balance on food orders · Max limit {formatCurrency(maxWalletCap)}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold uppercase text-slate-400">Available</p>
                <p className="text-xl font-black text-slate-900">
                  {formatCurrency(walletBalance)}
                </p>
              </div>
            </div>

            <form onSubmit={handleWalletTopup} className="space-y-2.5 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Add Money to Wallet</span>
                <span>Remaining limit: {formatCurrency(remainingTopupRoom)}</span>
              </div>

              <div className="flex gap-1.5">
                {[100, 250, 500].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={remainingTopupRoom < preset}
                    onClick={() => setTopupAmount(String(preset))}
                    className={`flex-1 py-1.5 rounded-lg border text-xs font-bold ${
                      topupAmount === String(preset)
                        ? 'border-orange-600 bg-orange-50 text-orange-700'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    } disabled:opacity-40`}
                  >
                    +₹{preset}
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  max={remainingTopupRoom || maxWalletCap}
                  step="1"
                  value={topupAmount}
                  onChange={(e) => setTopupAmount(e.target.value)}
                  placeholder="Enter amount (₹)"
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-xl text-sm font-semibold"
                />
                <button
                  type="submit"
                  disabled={toppingUp || remainingTopupRoom <= 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 disabled:opacity-50"
                >
                  <PlusCircle className="h-4 w-4" />
                  {toppingUp ? 'Adding...' : 'Add Money'}
                </button>
              </div>

              {walletMsg && (
                <p
                  className={`text-xs font-semibold ${
                    walletMsg.type === 'ok' ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {walletMsg.text}
                </p>
              )}
            </form>
          </div>

          {/* Refer & Earn Card */}
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white p-5 rounded-2xl space-y-4 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-500/20 text-orange-300 text-[11px] font-bold">
                  <Gift className="h-3.5 w-3.5" /> Lifetime Referral Rewards
                </div>
                <span className="text-xs font-extrabold text-emerald-400">
                  Earned: {formatCurrency(totalReferralEarned)}
                </span>
              </div>
              <h2 className="text-lg font-black">
                Earn {commissionRate}% on Every Friend’s Order
              </h2>
              <p className="text-xs text-slate-300">
                Share your invite link. Whenever someone joins with your link and completes an
                order, {commissionRate}% of their bill goes straight to your Dronam Wallet!
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-2 bg-white/10 border border-white/15 rounded-xl px-3 py-2">
                <input
                  readOnly
                  value={referralLink || 'Loading referral link...'}
                  className="bg-transparent text-xs text-white/90 w-full focus:outline-none font-mono"
                />
                <button
                  type="button"
                  onClick={handleCopyReferral}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-slate-900 text-xs font-bold shrink-0 hover:bg-slate-100"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </>
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Share2 className="h-3.5 w-3.5" /> Share Referral Link on WhatsApp
              </button>
            </div>
          </div>
        </div>

        {/* Main Grid: Profile + Wallet & Referral Ledger on Left, Orders on Right */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-6">
            {/* Customer Taste & Location Profile */}
            <form
              onSubmit={handleSaveProfile}
              className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4"
            >
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-orange-600" />
                <h2 className="font-extrabold text-sm text-slate-900">Your Food Profile</h2>
              </div>

              <input
                type="text"
                placeholder="Full Name"
                value={profile.full_name || ''}
                onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
              <input
                type="tel"
                placeholder="Mobile Number"
                value={profile.phone || ''}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="City (e.g. Kolhapur)"
                  value={profile.city || ''}
                  onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
                <input
                  type="text"
                  placeholder="Pincode"
                  value={profile.pincode || ''}
                  onChange={(e) => setProfile({ ...profile, pincode: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Dietary Preference
                </label>
                <select
                  value={profile.dietary_preference || 'all'}
                  onChange={(e) =>
                    setProfile({ ...profile, dietary_preference: e.target.value as any })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                >
                  <option value="all">Veg & Non-Veg Both</option>
                  <option value="veg">Pure Veg Only</option>
                  <option value="non_veg">Non-Veg Lover</option>
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profile.marketing_opt_in ?? true}
                  onChange={(e) => setProfile({ ...profile, marketing_opt_in: e.target.checked })}
                  className="rounded text-orange-600"
                />
                Send me exclusive local restaurant coupons
              </label>

              <button
                type="submit"
                disabled={savingProfile}
                className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
              >
                {savingProfile ? 'Saving...' : profileSaved ? '✓ Profile Saved' : 'Save Preferences'}
              </button>
            </form>

            {/* Wallet & Referral Balance History */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-sm text-slate-900">Wallet & Referral History</h3>
                <span className="text-[11px] font-extrabold text-orange-600">
                  Bal: {formatCurrency(walletBalance)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 text-xs">
                <div>
                  <p className="text-[10px] text-slate-500">Referral Rewards</p>
                  <p className="font-extrabold text-emerald-700">
                    +{formatCurrency(totalReferralEarned)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Wallet Balance</p>
                  <p className="font-extrabold text-slate-900">{formatCurrency(walletBalance)}</p>
                </div>
              </div>

              {transactions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No wallet top-ups or referral earnings yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {transactions.map((tx) => {
                    const isCredit =
                      tx.type === 'topup' || tx.type === 'referral_reward' || tx.type === 'refund';
                    return (
                      <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-800 truncate">
                            {tx.description || tx.type}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {new Date(tx.created_at).toLocaleDateString('en-IN')}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-extrabold shrink-0 ${
                            isCredit ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {isCredit ? '+' : '-'}
                          {formatCurrency(Math.abs(tx.amount))}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Order History & 1-Click Reorder */}
          <div className="lg:col-span-2 space-y-4">
            <h2 className="font-extrabold text-base text-slate-900">
              Your Orders ({orders.length})
            </h2>

            {orders.length === 0 ? (
              <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center space-y-2">
                <p className="text-sm font-bold text-slate-800">No orders linked yet</p>
                <p className="text-xs text-slate-500">
                  Browse nearby restaurants and place your first direct order!
                </p>
              </div>
            ) : (
              orders.map((o) => {
                const callAllowed = isOrderCallAllowed(o.status);
                const itemSummary = (o.order_items || [])
                  .map((i: any) => `${i.quantity}x ${i.item_name}`)
                  .join(', ');

                return (
                  <div
                    key={o.id}
                    className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-extrabold text-orange-600">
                          #{o.order_number} · {new Date(o.created_at).toLocaleDateString('en-IN')}
                        </span>
                        <h3 className="font-extrabold text-base text-slate-900">
                          {o.restaurants?.name || 'Restaurant'}
                        </h3>
                        {itemSummary && (
                          <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                            {itemSummary}
                          </p>
                        )}
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 text-[11px] font-bold uppercase">
                        {o.status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>
                        Total:{' '}
                        <strong className="text-slate-900">{formatCurrency(o.total_amount)}</strong>
                      </span>
                      <a
                        href={`${STOREFRONT_BASE_URL}/track/${o.tracking_token}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-bold text-orange-600 hover:underline"
                      >
                        Live Tracker →
                      </a>
                    </div>

                    {/* Active Order Calling & WhatsApp */}
                    {callAllowed && (
                      <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveCall({
                              orderId: o.id,
                              orderNumber: o.order_number,
                              orderStatus: o.status,
                              targetRole: 'restaurant',
                              targetName: o.restaurants?.name || 'Restaurant',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold"
                        >
                          <Phone className="h-3.5 w-3.5" /> Call Restaurant
                        </button>

                        {o.delivery_riders && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setActiveCall({
                                  orderId: o.id,
                                  orderNumber: o.order_number,
                                  orderStatus: o.status,
                                  targetRole: 'rider',
                                  targetName: o.delivery_riders.full_name,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                            >
                              <Phone className="h-3.5 w-3.5" /> Call Delivery Partner
                            </button>

                            <a
                              href={`https://wa.me/91${o.delivery_riders.phone.replace(/\D/g, '').slice(-10)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                            >
                              <MessageCircle className="h-3.5 w-3.5" /> WhatsApp Rider
                            </a>
                          </>
                        )}
                      </div>
                    )}

                    {/* Rate & 1-Click Reorder */}
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      {o.status === 'completed' ? (
                        !o.is_reviewed ? (
                          <button
                            type="button"
                            onClick={() => {
                              setRatingOrder(o);
                              setStars(5);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold"
                          >
                            <Star className="h-3.5 w-3.5" /> Rate Order
                          </button>
                        ) : (
                          <span className="text-xs font-semibold text-emerald-700">✓ Reviewed</span>
                        )
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {o.order_type ? o.order_type.replace('_', ' ').toUpperCase() : 'DELIVERY'}
                        </span>
                      )}

                      {o.restaurants?.slug && (
                        <a
                          href={`${STOREFRONT_BASE_URL}/r/${o.restaurants.slug}?reorder=${o.id}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> 1-Click Reorder
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </main>

      {/* Rating Modal */}
      {ratingOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={submitReview}
            className="bg-white w-full max-w-sm p-6 rounded-2xl space-y-4 shadow-xl"
          >
            <h3 className="font-extrabold text-base text-slate-900">
              Rate {ratingOrder.restaurants?.name}
            </h3>
            <div className="flex gap-2 justify-center py-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setStars(n)}
                  className={`p-2 rounded-xl border ${
                    stars >= n
                      ? 'bg-amber-50 border-amber-400 text-amber-500'
                      : 'border-slate-200 text-slate-300'
                  }`}
                >
                  <Star className="h-6 w-6 fill-current" />
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              placeholder="How was the food & delivery?"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRatingOrder(null)}
                className="px-4 py-2 text-xs font-bold text-slate-500"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold"
              >
                Submit Rating
              </button>
            </div>
          </form>
        </div>
      )}

      {activeCall && (
        <InAppOrderCallModal
          orderId={activeCall.orderId}
          orderNumber={activeCall.orderNumber}
          orderStatus={activeCall.orderStatus}
          targetRole={activeCall.targetRole}
          targetName={activeCall.targetName}
          onClose={() => setActiveCall(null)}
        />
      )}
    </div>
  );
}