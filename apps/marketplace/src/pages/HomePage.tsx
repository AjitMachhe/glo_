import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  MapPin,
  Navigation,
  Star,
  Clock,
  Leaf,
  Sparkles,
  User,
  ExternalLink,
  Tag,
  Wallet,
} from 'lucide-react';
import { formatCurrency, getStoreOpenStatus } from '@menuorbit/shared';
import { STOREFRONT_BASE_URL, supabase } from '../lib/supabase';

interface MarketplaceRestaurant {
  id: string;
  name: string;
  slug: string;
  logo_url?: string | null;
  cover_url?: string | null;
  banner_url?: string | null;
  cuisine_types?: string[] | null;
  city?: string | null;
  address?: string | null;
  is_pure_veg?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  avg_rating?: number;
  rating_count?: number;
  featured_until?: string | null;
  featured_priority?: number;
  is_accepting_orders?: boolean;
  restaurant_settings?: {
    delivery_fee: number;
    free_delivery_above: number | null;
    min_order_amount: number;
    avg_prep_time_mins: number;
    operating_hours: any;
  }[];
  menu_items?: {
    id: string;
    name: string;
    base_price: number;
    dietary_type: string;
    is_available: boolean;
  }[];
  coupons?: {
    code: string;
    discount_type: string;
    discount_value: number;
    is_active: boolean;
  }[];
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function HomePage() {
  const [restaurants, setRestaurants] = useState<MarketplaceRestaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);

  // Search & Filters
  const [query, setQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('All Cities');
  const [pureVegOnly, setPureVegOnly] = useState(false);
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'featured' | 'distance' | 'rating'>('featured');
  const [selectedCuisine, setSelectedCuisine] = useState<string>('All');

  // User GPS
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    async function loadMarketplace() {
      setLoading(true);
      setFetchError(null);

      const { data, error } = await supabase
        .from('restaurants')
        .select('*')
        .eq('is_active', true);

      if (error) {
        setFetchError(error.message);
      } else if (data) {
        const listed = (data as unknown as MarketplaceRestaurant[]).filter(
          (r: any) => r.is_marketplace_listed !== false
        );
        setRestaurants(listed);
      }
      setLoading(false);
    }

    async function loadHeaderWallet() {
      const { data } = await supabase.auth.getUser();
      if (!data.user?.id) return;
      const { data: prof } = await supabase
        .from('customer_profiles')
        .select('wallet_balance')
        .eq('id', data.user.id)
        .maybeSingle();
      if (prof) setWalletBalance(Number(prof.wallet_balance || 0));
    }

    loadMarketplace();
    loadHeaderWallet();
  }, []);
  const detectLocation = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setSortBy('distance');
        setLocating(false);
      },
      () => setLocating(false)
    );
  };

  const cities = useMemo(() => {
    const set = new Set<string>();
    restaurants.forEach((r) => {
      if (r.city?.trim()) set.add(r.city.trim());
    });
    return ['All Cities', ...Array.from(set)];
  }, [restaurants]);

  const cuisines = useMemo(() => {
    const set = new Set<string>();
    restaurants.forEach((r) => (r.cuisine_types || []).forEach((c) => set.add(c)));
    return ['All', ...Array.from(set).slice(0, 12)];
  }, [restaurants]);

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = Date.now();

    return restaurants
      .map((r) => {
        const settings = r.restaurant_settings?.[0];
        const scheduleStatus = getStoreOpenStatus(settings?.operating_hours);
        const accepting = r.is_accepting_orders ?? true;
        const isOpen = accepting && scheduleStatus.isOpen;

        const distanceKm =
          userCoords && r.latitude != null && r.longitude != null
            ? haversineKm(userCoords.lat, userCoords.lng, r.latitude, r.longitude)
            : null;

        const isFeatured =
          Boolean(r.featured_until) && new Date(r.featured_until!).getTime() > now;

        const matchingDishes = q
          ? (r.menu_items || []).filter(
              (m) => m.is_available && m.name.toLowerCase().includes(q)
            )
          : [];

        return {
          ...r,
          settings,
          scheduleStatus,
          isOpen,
          distanceKm,
          isFeatured,
          matchingDishes,
        };
      })
      .filter((r) => {
        if (selectedCity !== 'All Cities' && (r.city || '').trim() !== selectedCity) return false;
        if (pureVegOnly && !r.is_pure_veg) return false;
        if (openNowOnly && !r.isOpen) return false;
        if (selectedCuisine !== 'All' && !(r.cuisine_types || []).includes(selectedCuisine))
          return false;

        if (q) {
          const nameMatch = r.name.toLowerCase().includes(q);
          const cuisineMatch = (r.cuisine_types || []).some((c) => c.toLowerCase().includes(q));
          const dishMatch = r.matchingDishes.length > 0;
          if (!nameMatch && !cuisineMatch && !dishMatch) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        if (
          a.isFeatured &&
          b.isFeatured &&
          (a.featured_priority || 0) !== (b.featured_priority || 0)
        ) {
          return (b.featured_priority || 0) - (a.featured_priority || 0);
        }

        if (sortBy === 'distance' && a.distanceKm !== null && b.distanceKm !== null) {
          return a.distanceKm - b.distanceKm;
        }
        if (sortBy === 'rating') {
          return Number(b.avg_rating || 0) - Number(a.avg_rating || 0);
        }
        return Number(b.avg_rating || 0) - Number(a.avg_rating || 0);
      });
  }, [restaurants, query, selectedCity, pureVegOnly, openNowOnly, sortBy, selectedCuisine, userCoords]);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-orange-600 text-white font-black flex items-center justify-center text-lg">
              D
            </div>
            <div>
              <span className="font-black text-lg tracking-tight text-slate-900">Dronam</span>
              <span className="hidden sm:inline-block ml-2 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                0% Markup · Direct Restaurant Prices
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={`${STOREFRONT_BASE_URL}/register-restaurant`}
              target="_blank"
              rel="noreferrer"
              className="hidden md:inline-flex text-xs font-bold text-slate-600 hover:text-orange-600 px-3 py-2"
            >
              List Your Restaurant
            </a>

            {walletBalance !== null && (
              <Link
                to="/account"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-orange-50 border border-orange-200 text-orange-700 text-xs font-extrabold hover:bg-orange-100"
              >
                <Wallet className="h-3.5 w-3.5" /> {formatCurrency(walletBalance)}
              </Link>
            )}

            <Link
              to="/account"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
            >
              <User className="h-3.5 w-3.5" /> My Orders & Wallet
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Search & Location Bar */}
      <section className="bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 text-white py-10 px-4">
        <div className="max-w-4xl mx-auto space-y-5 text-center">
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
            Order Directly from Local Restaurants Near You
          </h1>
          <p className="text-sm sm:text-base text-orange-50 max-w-2xl mx-auto">
            Honest restaurant menu prices, direct live tracking, and instant in-app support with your kitchen & rider.
          </p>

          <div className="bg-white p-2 rounded-2xl shadow-lg flex flex-col sm:flex-row gap-2 text-slate-900">
            <div className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 rounded-xl sm:w-56">
              <MapPin className="h-4 w-4 text-orange-600 shrink-0" />
              <select
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-800 w-full focus:outline-none"
              >
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={detectLocation}
                title="Use Current GPS Location"
                className="p-1.5 rounded-lg bg-orange-100 text-orange-700 hover:bg-orange-200 shrink-0"
              >
                <Navigation className={`h-3.5 w-3.5 ${locating ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="flex-1 flex items-center gap-2 px-3 py-2">
              <Search className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search restaurants, dishes (e.g. Biryani, Paneer, Misal)..."
                className="w-full text-sm focus:outline-none"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Filter & Sort Toolbar */}
      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPureVegOnly(!pureVegOnly)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border transition-colors ${
                pureVegOnly
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-500'
              }`}
            >
              <Leaf className="h-3.5 w-3.5" /> Pure Veg Only
            </button>

            <button
              type="button"
              onClick={() => setOpenNowOnly(!openNowOnly)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border transition-colors ${
                openNowOnly
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
              }`}
            >
              <Clock className="h-3.5 w-3.5" /> Open Now
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-3.5 py-2 rounded-full text-xs font-bold bg-white border border-slate-200 text-slate-700"
            >
              <option value="featured">Sort: Recommended</option>
              <option value="rating">Sort: Highest Rated</option>
              {userCoords && <option value="distance">Sort: Nearest First</option>}
            </select>
          </div>

          <p className="text-xs font-semibold text-slate-500">
            Showing {filteredList.length} restaurant{filteredList.length === 1 ? '' : 's'}
          </p>
        </div>

        {/* Cuisine Chips */}
        {cuisines.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {cuisines.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setSelectedCuisine(c)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                  selectedCuisine === c
                    ? 'bg-orange-600 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        )}

        {fetchError && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
            Error loading restaurants: {fetchError}
          </div>
        )}

        {/* Restaurant Cards Grid */}
        {loading ? (
          <div className="py-16 text-center text-sm text-slate-400">
            Discovering nearby kitchens...
          </div>
        ) : filteredList.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
            <h3 className="font-bold text-slate-900">No matching restaurants found</h3>
            <p className="text-xs text-slate-500">
              Try clearing Pure Veg / Open Now filters or switching to All Cities.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredList.map((r) => {
              const activeOffer = (r.coupons || []).find((c) => c.is_active);
              const heroImg = r.cover_url || r.banner_url;
              return (
                <a
                  key={r.id}
                  href={`${STOREFRONT_BASE_URL}/r/${r.slug}`}
                  className={`group bg-white rounded-2xl border overflow-hidden flex flex-col justify-between transition-all hover:shadow-md ${
                    r.isFeatured ? 'border-amber-400 ring-2 ring-amber-400/20' : 'border-slate-200'
                  }`}
                >
                  <div>
                    {/* Banner */}
                    <div className="h-40 bg-slate-100 relative overflow-hidden">
                      {heroImg ? (
                        <img
                          src={heroImg}
                          alt={r.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-orange-100 to-amber-50 flex items-center justify-center text-orange-600 font-black text-3xl">
                          {r.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}

                      {/* Top Badges */}
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        {r.isFeatured && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500 text-white text-[10px] font-extrabold uppercase shadow-xs">
                            <Sparkles className="h-3 w-3" /> Featured
                          </span>
                        )}
                        {r.is_pure_veg && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold uppercase shadow-xs">
                            <Leaf className="h-3 w-3" /> Pure Veg
                          </span>
                        )}
                      </div>

                      <span
                        className={`absolute bottom-3 right-3 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                          r.isOpen
                            ? 'bg-emerald-950/85 text-emerald-300'
                            : 'bg-slate-900/85 text-slate-300'
                        }`}
                      >
                        {r.isOpen ? 'Open Now' : r.scheduleStatus.label}
                      </span>
                    </div>

                    {/* Details */}
                    <div className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="font-extrabold text-base text-slate-900 group-hover:text-orange-600">
                            {r.name}
                          </h2>
                          <p className="text-xs text-slate-500 line-clamp-1">
                            {(r.cuisine_types || []).join(' · ') || 'Multi-Cuisine'}
                            {r.city ? ` • ${r.city}` : ''}
                          </p>
                        </div>

                        <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-extrabold shrink-0">
                          <Star className="h-3.5 w-3.5 fill-emerald-600 text-emerald-600" />
                          {Number(r.avg_rating || 0) > 0 ? Number(r.avg_rating).toFixed(1) : 'NEW'}
                        </div>
                      </div>

                      {/* Distance, Prep Time & Delivery Fee */}
                      <div className="flex items-center flex-wrap gap-3 text-xs text-slate-600 pt-1">
                        {r.distanceKm !== null && (
                          <span className="font-bold text-slate-800">
                            {r.distanceKm.toFixed(1)} km away
                          </span>
                        )}
                        <span>{r.settings?.avg_prep_time_mins || 25} mins</span>
                        <span>
                          {Number(r.settings?.delivery_fee || 0) === 0
                            ? 'Free Delivery'
                            : `${formatCurrency(r.settings!.delivery_fee)} delivery`}
                        </span>
                      </div>

                      {/* Matching Dishes if user searched a dish */}
                      {r.matchingDishes.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 space-y-1">
                          <p className="text-[10px] font-bold uppercase text-slate-400">
                            Matching Dishes
                          </p>
                          {r.matchingDishes.slice(0, 2).map((d) => (
                            <div
                              key={d.id}
                              className="flex items-center justify-between text-xs text-slate-700"
                            >
                              <span className="truncate">{d.name}</span>
                              <span className="font-bold text-slate-900 shrink-0 ml-2">
                                {formatCurrency(d.base_price)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Offer Footer */}
                  <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs">
                    {activeOffer ? (
                      <span className="inline-flex items-center gap-1 font-bold text-orange-600">
                        <Tag className="h-3.5 w-3.5" />
                        {activeOffer.discount_type === 'percentage'
                          ? `${activeOffer.discount_value}% OFF`
                          : `${formatCurrency(activeOffer.discount_value)} OFF`}{' '}
                        · {activeOffer.code}
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        Min order {formatCurrency(r.settings?.min_order_amount || 0)}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 font-extrabold text-slate-900 group-hover:text-orange-600">
                      Order <ExternalLink className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </a>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}