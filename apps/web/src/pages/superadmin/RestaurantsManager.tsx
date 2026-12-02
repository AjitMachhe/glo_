import React, { useEffect, useState } from 'react';
import {
  Search,
  Sparkles,
  ExternalLink,
  CheckCircle2,
  Ban,
  Star,
  MapPin,
  Wallet,
  Save,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface TenantRow {
  id: string;
  name: string;
  slug: string;
  city?: string | null;
  phone?: string | null;
  is_active?: boolean;
  is_accepting_orders?: boolean;
  is_pure_veg?: boolean;
  is_marketplace_listed?: boolean;
  subscription_plan?: string | null;
  avg_rating?: number | null;
  rating_count?: number | null;
  featured_until?: string | null;
  featured_priority?: number | null;
  created_at?: string;
}

export function RestaurantsManager() {
  const [restaurants, setRestaurants] = useState<TenantRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'featured' | 'suspended'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Dronam Marketplace Referral & Wallet Settings
  const [referralPercent, setReferralPercent] = useState('2');
  const [maxWalletCap, setMaxWalletCap] = useState('1000');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const fetchMarketplaceSettings = async () => {
    const { data } = await supabase
      .from('marketplace_settings')
      .select('referral_commission_percent, max_wallet_topup_balance')
      .eq('id', 1)
      .maybeSingle();

    if (data) {
      setReferralPercent(String(data.referral_commission_percent ?? 2));
      setMaxWalletCap(String(data.max_wallet_topup_balance ?? 1000));
    }
  };

  const handleSaveMarketplaceSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSaved(false);

    await supabase
      .from('marketplace_settings')
      .upsert({
        id: 1,
        referral_commission_percent: Math.max(0, Number(referralPercent) || 0),
        max_wallet_topup_balance: Math.max(0, Number(maxWalletCap) || 1000),
        updated_at: new Date().toISOString(),
      });

    setSavingSettings(false);
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 3000);
  };

  const fetchRestaurants = async () => {
    setLoading(true);
    setFetchError(null);
    const { data, error } = await supabase
      .from('restaurants')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      setFetchError(error.message);
    } else if (data) {
      setRestaurants(data as TenantRow[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchMarketplaceSettings();
    fetchRestaurants();
  }, []);

  const toggleActive = async (row: TenantRow) => {
    setBusyId(row.id);
    const currentActive = row.is_active ?? true;
    await supabase
      .from('restaurants')
      .update({ is_active: !currentActive })
      .eq('id', row.id);
    await fetchRestaurants();
    setBusyId(null);
  };

  const setFeaturedDays = async (restaurantId: string, days: number | null, priority = 10) => {
    setBusyId(restaurantId);
    const featuredUntil = days
      ? new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
      : null;

    await supabase
      .from('restaurants')
      .update({
        featured_until: featuredUntil,
        featured_priority: days ? priority : 0,
      })
      .eq('id', restaurantId);

    await fetchRestaurants();
    setBusyId(null);
  };

  const updatePlan = async (restaurantId: string, plan: string) => {
    setBusyId(restaurantId);
    await supabase
      .from('restaurants')
      .update({ subscription_plan: plan })
      .eq('id', restaurantId);
    await fetchRestaurants();
    setBusyId(null);
  };

  const now = Date.now();
  const filtered = restaurants.filter((r) => {
    const isActive = r.is_active ?? true;
    const isFeatured =
      Boolean(r.featured_until) && new Date(r.featured_until!).getTime() > now;

    if (filter === 'active' && !isActive) return false;
    if (filter === 'suspended' && isActive) return false;
    if (filter === 'featured' && !isFeatured) return false;

    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        (r.name || '').toLowerCase().includes(q) ||
        (r.slug || '').toLowerCase().includes(q) ||
        (r.city || '').toLowerCase().includes(q) ||
        (r.phone || '').includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Dronam Wallet & Lifetime Referral Settings */}
      <form
        onSubmit={handleSaveMarketplaceSettings}
        className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-end justify-between gap-4"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-orange-600" />
            <h2 className="text-sm font-extrabold text-slate-900">
              Dronam Wallet & Referral Rewards Settings
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Referrers automatically earn this % on every completed order placed by users they invite.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Referral Commission (%)
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="50"
              value={referralPercent}
              onChange={(e) => setReferralPercent(e.target.value)}
              className="w-32 px-3 py-2 border border-slate-300 rounded-xl text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Max Wallet Top-Up Cap (₹)
            </label>
            <input
              type="number"
              step="50"
              min="0"
              value={maxWalletCap}
              onChange={(e) => setMaxWalletCap(e.target.value)}
              className="w-36 px-3 py-2 border border-slate-300 rounded-xl text-sm font-semibold"
            />
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {savingSettings ? 'Saving...' : 'Save Rules'}
          </button>

          {settingsSaved && (
            <span className="text-xs font-bold text-emerald-600 pb-2">✓ Saved!</span>
          )}
        </div>
      </form>

      {/* Header & Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Restaurants & Sponsored Placements</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage tenant status, subscription tiers, and paid Featured Spotlight promotions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(['all', 'active', 'featured', 'suspended'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize ${
                filter === tab
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by restaurant name, slug, city, or phone..."
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm"
        />
      </div>

      {fetchError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
          Database Error: {fetchError}
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-400">Loading restaurants...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No restaurants match your filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-4">Restaurant</th>
                  <th className="py-3 px-4">City & Rating</th>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Featured Spotlight</th>
                  <th className="py-3 px-4 text-right">Status & Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((r) => {
                  const isActive = r.is_active ?? true;
                  const isFeatured =
                    Boolean(r.featured_until) && new Date(r.featured_until!).getTime() > now;

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{r.name}</span>
                          {r.is_pure_veg && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                              VEG
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                          <a
                            href={`/r/${r.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-orange-600 hover:underline font-medium"
                          >
                            /r/{r.slug} <ExternalLink className="h-3 w-3" />
                          </a>
                          {r.phone && <span>· {r.phone}</span>}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-xs">
                        <div className="flex items-center gap-1 text-slate-700 font-medium">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          {r.city || '—'}
                        </div>
                        <div className="flex items-center gap-1 text-slate-500 mt-0.5">
                          <Star className="h-3 w-3 text-amber-500 fill-amber-500" />
                          {Number(r.avg_rating || 0) > 0
                            ? `${Number(r.avg_rating).toFixed(1)} (${r.rating_count || 0})`
                            : 'No ratings'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <select
                          disabled={busyId === r.id}
                          value={r.subscription_plan || 'starter'}
                          onChange={(e) => updatePlan(r.id, e.target.value)}
                          className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold bg-white"
                        >
                          <option value="starter">Starter</option>
                          <option value="pro">Pro</option>
                          <option value="enterprise">Enterprise</option>
                        </select>
                      </td>

                      <td className="py-3.5 px-4">
                        {isFeatured ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                              <Sparkles className="h-3 w-3" /> Until{' '}
                              {new Date(r.featured_until!).toLocaleDateString('en-IN')}
                            </span>
                            <div>
                              <button
                                type="button"
                                disabled={busyId === r.id}
                                onClick={() => setFeaturedDays(r.id, null)}
                                className="text-[11px] font-bold text-rose-600 hover:underline"
                              >
                                Remove Spotlight
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === r.id}
                              onClick={() => setFeaturedDays(r.id, 7, 10)}
                              className="px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-bold hover:bg-amber-100"
                            >
                              +7d
                            </button>
                            <button
                              type="button"
                              disabled={busyId === r.id}
                              onClick={() => setFeaturedDays(r.id, 30, 20)}
                              className="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-100 text-amber-900 text-xs font-bold hover:bg-amber-200"
                            >
                              +30d
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => toggleActive(r)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                          }`}
                        >
                          {isActive ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" /> Active
                            </>
                          ) : (
                            <>
                              <Ban className="h-3.5 w-3.5" /> Suspended
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}