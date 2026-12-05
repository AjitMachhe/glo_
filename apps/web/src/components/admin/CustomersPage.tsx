import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  Search,
  ShoppingBag,
  IndianRupee,
  MapPin,
  Clock,
  Repeat,
  X,
  ShieldCheck,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useTenant } from '@/contexts/TenantContext';

interface CustomerOrderSummary {
  id: string;
  order_number: string;
  order_type: string;
  status: string;
  total_amount: number;
  created_at: string;
  items_summary: string;
}

interface CustomerProfile {
  key: string;
  name: string;
  maskedPhone: string;
  totalOrders: number;
  completedOrders: number;
  totalSpent: number;
  lastOrderAt: string;
  firstOrderAt: string;
  addresses: string[];
  orders: CustomerOrderSummary[];
}

function maskPhone(phone?: string | null): string {
  if (!phone) return 'Private';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 4) return 'Private';
  return `••••••${digits.slice(-4)}`;
}

function formatINR(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function extractAddressText(rawAddress: unknown): string | null {
  if (!rawAddress) return null;
  if (typeof rawAddress === 'string') {
    const trimmed = rawAddress.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      return extractAddressText(parsed);
    } catch {
      return trimmed;
    }
  }
  if (typeof rawAddress === 'object') {
    const obj = rawAddress as Record<string, any>;
    const line = obj.address_line || obj.address || obj.street || '';
    const landmark = obj.landmark ? ` (${obj.landmark})` : '';
    const combined = `${line}${landmark}`.trim();
    return combined || null;
  }
  return null;
}

export function CustomersPage() {
  const { restaurant } = useTenant();
  const [rawOrders, setRawOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerProfile | null>(null);

  useEffect(() => {
    if (!restaurant?.id) return;
    setLoading(true);
    setFetchError(null);

    supabase
      .from('orders')
      .select(`*, order_items(quantity, item_name_snapshot)`)
      .eq('restaurant_id', restaurant.id)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) {
          console.error('Customers fetch error:', error);
          setFetchError(error.message);
        } else if (data) {
          setRawOrders(data);
        }
        setLoading(false);
      });
  }, [restaurant?.id]);

  const customers = useMemo<CustomerProfile[]>(() => {
    const map = new Map<string, CustomerProfile>();

    for (const o of rawOrders) {
      const phoneDigits = String(o.customer_phone || '')
        .replace(/\D/g, '')
        .slice(-10);
      const key =
        o.customer_user_id ||
        (phoneDigits
          ? `phone:${phoneDigits}`
          : `name:${String(o.customer_name || 'Guest').toLowerCase().trim()}`);

      const itemsSummary = Array.isArray(o.order_items)
        ? o.order_items
            .map((i: any) => `${i.quantity}× ${i.item_name_snapshot}`)
            .join(', ')
        : '';

      const orderSummary: CustomerOrderSummary = {
        id: o.id,
        order_number: o.order_number || '—',
        order_type: o.order_type || 'order',
        status: o.status || 'new',
        total_amount: Number(o.total_amount || 0),
        created_at: o.created_at,
        items_summary: itemsSummary,
      };

      const addr = extractAddressText(o.delivery_address);
      const isValidSpend = !['cancelled', 'rejected'].includes(o.status);

      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          name: o.customer_name || 'Guest Customer',
          maskedPhone: maskPhone(o.customer_phone),
          totalOrders: 1,
          completedOrders: o.status === 'completed' ? 1 : 0,
          totalSpent: isValidSpend ? Number(o.total_amount || 0) : 0,
          lastOrderAt: o.created_at,
          firstOrderAt: o.created_at,
          addresses: addr ? [addr] : [],
          orders: [orderSummary],
        });
      } else {
        existing.totalOrders += 1;
        if (o.status === 'completed') existing.completedOrders += 1;
        if (isValidSpend) {
          existing.totalSpent += Number(o.total_amount || 0);
        }
        if (new Date(o.created_at) > new Date(existing.lastOrderAt)) {
          existing.lastOrderAt = o.created_at;
          if (o.customer_name) existing.name = o.customer_name;
        }
        if (new Date(o.created_at) < new Date(existing.firstOrderAt)) {
          existing.firstOrderAt = o.created_at;
        }
        if (addr && !existing.addresses.includes(addr)) {
          existing.addresses.push(addr);
        }
        existing.orders.push(orderSummary);
      }
    }

    return Array.from(map.values()).sort((a, b) => b.totalOrders - a.totalOrders);
  }, [rawOrders]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.maskedPhone.includes(q) ||
        c.addresses.some((a) => a.toLowerCase().includes(q))
    );
  }, [customers, search]);

  const repeatCount = customers.filter((c) => c.totalOrders > 1).length;
  const totalRevenue = customers.reduce((sum, c) => sum + c.totalSpent, 0);

  if (!restaurant) return null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Customers & Profiles</h1>
        <p className="text-sm text-slate-500 mt-1">
          View total customers, order frequency, and individual order history for {restaurant.name}.
        </p>
      </div>

      {fetchError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
          Failed to load customer records: {fetchError}
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 flex items-center gap-4">
          <div className="h-11 w-11 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">Total Customers</p>
            <p className="text-2xl font-extrabold text-slate-900">{customers.length}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 flex items-center gap-4">
          <div className="h-11 w-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Repeat className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">Repeat Customers</p>
            <p className="text-2xl font-extrabold text-slate-900">{repeatCount}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 flex items-center gap-4">
          <div className="h-11 w-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <IndianRupee className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">Lifetime Customer Spend</p>
            <p className="text-2xl font-extrabold text-slate-900">{formatINR(totalRevenue)}</p>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer name, last 4 digits, or area..."
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-orange-500"
        />
      </div>

      {/* Customers Table */}
      {loading ? (
        <div className="py-12 text-center text-sm text-slate-400">Loading customer profiles...</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
          <Users className="h-8 w-8 text-slate-300 mx-auto" />
          <h3 className="text-base font-bold text-slate-800">No customers found</h3>
          <p className="text-xs text-slate-500">
            Customer profiles appear automatically as soon as orders are placed.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3.5 px-4 font-bold">Customer</th>
                  <th className="py-3.5 px-4 font-bold">Orders</th>
                  <th className="py-3.5 px-4 font-bold">Total Spent</th>
                  <th className="py-3.5 px-4 font-bold">Last Order</th>
                  <th className="py-3.5 px-4 font-bold text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((cust) => (
                  <tr
                    key={cust.key}
                    onClick={() => setSelectedCustomer(cust)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-slate-900">{cust.name}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <ShieldCheck className="h-3 w-3 text-emerald-600" />
                        ID {cust.maskedPhone}
                        {cust.addresses[0] ? ` · ${cust.addresses[0]}` : ''}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 text-xs font-bold">
                        <ShoppingBag className="h-3 w-3" /> {cust.totalOrders}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-extrabold text-slate-900">
                      {formatINR(cust.totalSpent)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500">
                      {new Date(cust.lastOrderAt).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedCustomer(cust);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-orange-50 text-orange-700 hover:bg-orange-100 text-xs font-bold"
                      >
                        View Profile
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Customer Profile Modal */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setSelectedCustomer(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full max-h-[85vh] flex flex-col shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {selectedCustomer.name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                  <span>Customer Ref: {selectedCustomer.maskedPhone}</span>
                  <span>·</span>
                  <span>
                    Since{' '}
                    {new Date(selectedCustomer.firstOrderAt).toLocaleDateString('en-IN', {
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-5">
              {/* Stats Strip */}
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-xl bg-slate-50">
                  <p className="text-[11px] font-semibold text-slate-500">Total Orders</p>
                  <p className="text-base font-extrabold text-slate-900 mt-0.5">
                    {selectedCustomer.totalOrders}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50">
                  <p className="text-[11px] font-semibold text-slate-500">Completed</p>
                  <p className="text-base font-extrabold text-emerald-700 mt-0.5">
                    {selectedCustomer.completedOrders}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50">
                  <p className="text-[11px] font-semibold text-slate-500">Total Spent</p>
                  <p className="text-base font-extrabold text-slate-900 mt-0.5">
                    {formatINR(selectedCustomer.totalSpent)}
                  </p>
                </div>
              </div>

              {/* Saved Delivery Locations */}
              {selectedCustomer.addresses.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                    Delivery Locations
                  </h3>
                  <div className="space-y-1.5">
                    {selectedCustomer.addresses.map((addr, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-slate-50 text-xs text-slate-700 flex items-start gap-2"
                      >
                        <MapPin className="h-3.5 w-3.5 text-orange-600 shrink-0 mt-0.5" />
                        <span>{addr}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Order History */}
              <div className="space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                  Order History ({selectedCustomer.orders.length})
                </h3>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {selectedCustomer.orders.map((ord) => (
                    <div key={ord.id} className="p-3 bg-white space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-slate-900">
                          {ord.order_number}
                        </span>
                        <span className="font-extrabold text-slate-900">
                          {formatINR(ord.total_amount)}
                        </span>
                      </div>
                      <p className="text-slate-600">{ord.items_summary}</p>
                      <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {new Date(ord.created_at).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span className="uppercase font-bold text-slate-600">
                          {ord.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}