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
} from 'lucide-react';
import {
  CallParticipantRole,
  CustomerProfile,
  formatCurrency,
  isOrderCallAllowed,
} from '@menuorbit/shared';
import { STOREFRONT_BASE_URL, supabase } from '../lib/supabase';
import { InAppOrderCallModal } from '../components/InAppOrderCallModal';

export function CustomerAccountPage() {
  const [user, setUser] = useState<any>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [authError, setAuthError] = useState('');

  // Marketing Profile
  const [profile, setProfile] = useState<Partial<CustomerProfile>>({
    full_name: '',
    phone: '',
    city: '',
    pincode: '',
    dietary_preference: 'all',
    favorite_cuisines: [],
    marketing_opt_in: true,
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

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

  const loadCustomerData = async (uid: string) => {
    const { data: prof } = await supabase
      .from('customer_profiles')
      .select('*')
      .eq('id', uid)
      .maybeSingle();

    if (prof) {
      setProfile(prof);
    }

    const { data: orderRows } = await supabase
      .from('orders')
      .select(
        `*, restaurants(name, slug, phone), delivery_riders(full_name, phone, vehicle_number)`
      )
      .eq('customer_user_id', uid)
      .order('created_at', { ascending: false });

    if (orderRows) setOrders(orderRows);
  };

  useEffect(() => {
    if (user?.id) loadCustomerData(user.id);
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
    loadCustomerData(user.id);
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
              View order history, call your rider/restaurant live, and get local food offers.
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

  return (
    <div className="min-h-screen bg-slate-50 pb-14">
      <header className="bg-white border-b border-slate-200 px-4 py-3.5">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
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

      <main className="max-w-4xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Customer Taste & Location Profile (used for targeted local offers) */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4 h-fit"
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

        {/* Order History & Active Calls */}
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
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 text-[11px] font-bold uppercase">
                      {o.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>
                      Total: <strong className="text-slate-900">{formatCurrency(o.total_amount)}</strong>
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

                  {/* Active Order Calling & WhatsApp (automatically disappears when completed) */}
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

                  {/* Completed Order Actions: Rate & Reorder */}
                  {o.status === 'completed' && (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      {!o.is_reviewed ? (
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
                      )}

                      {o.restaurants?.slug && (
                        <a
                          href={`${STOREFRONT_BASE_URL}/r/${o.restaurants.slug}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-slate-800 hover:text-orange-600"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Order Again
                        </a>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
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