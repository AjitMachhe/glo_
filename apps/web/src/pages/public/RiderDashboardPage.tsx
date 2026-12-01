import React, { useEffect, useState } from 'react';
import {
  Bike,
  Phone,
  MessageCircle,
  MapPin,
  CheckCircle2,
  Navigation,
  LogOut,
  Store,
} from 'lucide-react';
import { formatCurrency, isOrderCallAllowed } from '@menuorbit/shared';
import { supabase } from '../../lib/supabase';

interface RiderOrderRow {
  rider_id: string;
  rider_name: string;
  restaurant_name: string;
  restaurant_phone: string | null;
  order_id: string;
  order_number: string;
  status: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string | null;
  total_amount: number;
  payment_method: string;
  created_at: string;
}

export function RiderDashboardPage() {
  const [phone, setPhone] = useState(() => localStorage.getItem('mo_rider_phone') || '');
  const [pin, setPin] = useState(() => localStorage.getItem('mo_rider_pin') || '');
  const [loggedIn, setLoggedIn] = useState(
    () => Boolean(localStorage.getItem('mo_rider_phone') && localStorage.getItem('mo_rider_pin'))
  );

  const [orders, setOrders] = useState<RiderOrderRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchOrders = async (p = phone, c = pin) => {
    setLoading(true);
    setErrorMsg('');
    const { data, error } = await supabase.rpc('get_rider_active_orders', {
      p_phone: p,
      p_pin: c,
    });
    setLoading(false);

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    setOrders((data || []) as RiderOrderRow[]);
    setLoggedIn(true);
    localStorage.setItem('mo_rider_phone', p);
    localStorage.setItem('mo_rider_pin', c);
  };

  useEffect(() => {
    if (!loggedIn) return;
    fetchOrders();
    const interval = setInterval(() => fetchOrders(), 10000);
    return () => clearInterval(interval);
  }, [loggedIn]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    fetchOrders(phone, pin);
  };

  const handleLogout = () => {
    localStorage.removeItem('mo_rider_phone');
    localStorage.removeItem('mo_rider_pin');
    setLoggedIn(false);
    setOrders([]);
  };

  const updateStatus = async (orderId: string, newStatus: 'out_for_delivery' | 'completed') => {
    await supabase.rpc('rider_update_order_status', {
      p_phone: phone,
      p_pin: pin,
      p_order_id: orderId,
      p_new_status: newStatus,
    });
    fetchOrders();
  };

  if (!loggedIn) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="bg-white w-full max-w-sm p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-orange-600 text-white flex items-center justify-center">
              <Bike className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-extrabold text-base text-slate-900">Delivery Partner Login</h1>
              <p className="text-xs text-slate-500">Enter your registered mobile & 4-digit PIN</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Mobile Number</label>
            <input
              type="tel"
              required
              placeholder="9876543210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">4-Digit PIN</label>
            <input
              type="password"
              required
              maxLength={6}
              placeholder="••••"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm"
            />
          </div>

          {errorMsg && <p className="text-xs text-rose-600 font-medium">{errorMsg}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-orange-600 text-white text-sm font-bold hover:bg-orange-700"
          >
            {loading ? 'Checking...' : 'View Assigned Deliveries'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      <header className="bg-white border-b border-slate-200 px-4 py-3.5 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-2">
          <Bike className="h-5 w-5 text-orange-600" />
          <span className="font-extrabold text-sm text-slate-900">
            Active Deliveries ({orders.length})
          </span>
        </div>
        <button
          onClick={handleLogout}
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign Out
        </button>
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {orders.length === 0 ? (
          <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
            <h2 className="font-bold text-slate-900 text-sm">No Pending Deliveries</h2>
            <p className="text-xs text-slate-500">
              New orders assigned to you will appear here automatically.
            </p>
          </div>
        ) : (
          orders.map((o) => {
            const callAllowed = isOrderCallAllowed(o.status);
            const cleanCustomerPhone = o.customer_phone.replace(/\D/g, '');
            const waText = encodeURIComponent(
              `Hi ${o.customer_name}, I am your delivery partner from ${o.restaurant_name} with Order #${o.order_number}. Reaching your location soon!`
            );

            return (
              <div
                key={o.order_id}
                className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-extrabold text-orange-600">
                      #{o.order_number} · {o.restaurant_name}
                    </span>
                    <h3 className="font-bold text-base text-slate-900 mt-0.5">{o.customer_name}</h3>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-[11px] font-bold uppercase">
                    {o.status.replace(/_/g, ' ')}
                  </span>
                </div>

                {o.delivery_address && (
                  <div className="p-3 rounded-xl bg-slate-50 text-xs text-slate-700 flex items-start gap-2">
                    <MapPin className="h-4 w-4 text-orange-600 shrink-0 mt-0.5" />
                    <span>{o.delivery_address}</span>
                  </div>
                )}

                <div className="flex items-center justify-between text-xs text-slate-600 border-y border-slate-100 py-2.5">
                  <span>
                    Collect:{' '}
                    <strong className="text-slate-900">{formatCurrency(o.total_amount)}</strong> (
                    {o.payment_method.toUpperCase()})
                  </span>
                  {o.delivery_address && (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        o.delivery_address
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-blue-600 hover:underline"
                    >
                      <Navigation className="h-3.5 w-3.5" /> Maps
                    </a>
                  )}
                </div>

                {callAllowed && (
                  <div className="grid grid-cols-3 gap-2">
                    <a
                      href={`tel:${cleanCustomerPhone}`}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
                    >
                      <Phone className="h-3.5 w-3.5" /> Call Customer
                    </a>

                    <a
                      href={`https://wa.me/91${cleanCustomerPhone.slice(-10)}?text=${waText}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                    </a>

                    <a
                      href={o.restaurant_phone ? `tel:${o.restaurant_phone.replace(/\D/g, '')}` : undefined}
                      aria-disabled={!o.restaurant_phone}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50"
                    >
                      <Store className="h-3.5 w-3.5" /> Restaurant
                    </a>
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  {o.status !== 'out_for_delivery' && (
                    <button
                      type="button"
                      onClick={() => updateStatus(o.order_id, 'out_for_delivery')}
                      className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                    >
                      Picked Up · Out for Delivery
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => updateStatus(o.order_id, 'completed')}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                  >
                    ✓ Mark Delivered
                  </button>
                </div>
              </div>
            );
          })
        )}
      </main>

    </div>
  );
}