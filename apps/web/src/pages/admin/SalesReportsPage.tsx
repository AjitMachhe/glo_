import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  IndianRupee,
  ShoppingBag,
  TrendingUp,
  Receipt,
  Tag,
  Plus,
  Trash2,
  Percent,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useTenant } from '../../contexts/TenantContext';
import { Coupon, Order, formatCurrency } from '@menuorbit/shared';

type DatePreset = 'today' | '7d' | '30d' | 'all';
type PageTab = 'analytics' | 'coupons';

export function SalesReportsPage() {
  const { restaurant, settings } = useTenant();
  const [activeTab, setActiveTab] = useState<PageTab>('analytics');

  // Analytics State
  const [datePreset, setDatePreset] = useState<DatePreset>('30d');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);

  // Coupons State
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loadingCoupons, setLoadingCoupons] = useState(true);
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'flat'>('percentage');
  const [discountValue, setDiscountValue] = useState(10);
  const [minOrderValue, setMinOrderValue] = useState(199);
  const [maxDiscount, setMaxDiscount] = useState<string>('100');
  const [usageLimit, setUsageLimit] = useState<string>('');
  const [validUntil, setValidUntil] = useState<string>('');
  const [savingCoupon, setSavingCoupon] = useState(false);
  const [couponError, setCouponError] = useState('');

  const fetchAnalyticsOrders = async () => {
    if (!restaurant) return;
    setLoadingOrders(true);

    let query = supabase
      .from('orders')
      .select('*, order_items(*), payments(*)')
      .eq('restaurant_id', restaurant.id)
      .order('created_at', { ascending: false });

    const now = new Date();
    if (datePreset === 'today') {
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
      query = query.gte('created_at', startOfDay);
    } else if (datePreset === '7d') {
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
      query = query.gte('created_at', sevenDaysAgo);
    } else if (datePreset === '30d') {
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
      query = query.gte('created_at', thirtyDaysAgo);
    }

    const { data } = await query;
    if (data) setOrders(data as Order[]);
    setLoadingOrders(false);
  };

  const fetchCoupons = async () => {
    if (!restaurant) return;
    setLoadingCoupons(true);
    const { data } = await supabase
      .from('coupons')
      .select('*')
      .eq('restaurant_id', restaurant.id)
      .order('valid_from', { ascending: false });

    if (data) setCoupons(data as Coupon[]);
    setLoadingCoupons(false);
  };

  useEffect(() => {
    fetchAnalyticsOrders();
  }, [restaurant?.id, datePreset]);

  useEffect(() => {
    fetchCoupons();
  }, [restaurant?.id]);

  // Aggregate metrics (excluding rejected/cancelled orders from revenue)
  const metrics = useMemo(() => {
    const validOrders = orders.filter((o) => !['rejected', 'cancelled'].includes(o.status));
    const cancelledCount = orders.length - validOrders.length;

    const grossRevenue = validOrders.reduce((sum, o) => sum + Number(o.total_amount), 0);
    const netFoodSales = validOrders.reduce(
      (sum, o) => sum + Math.max(0, Number(o.subtotal) - Number(o.discount_amount)),
      0
    );
    const totalTax = validOrders.reduce((sum, o) => sum + Number(o.tax_amount), 0);
    const totalDiscounts = validOrders.reduce((sum, o) => sum + Number(o.discount_amount), 0);
    const avgOrderValue = validOrders.length > 0 ? grossRevenue / validOrders.length : 0;

    // Channel breakdown
    const byChannel = {
      delivery: { count: 0, revenue: 0 },
      pickup: { count: 0, revenue: 0 },
      dine_in: { count: 0, revenue: 0 },
    };

    // Payment method breakdown
    const byPayment: Record<string, { count: number; revenue: number }> = {};

    // Top selling items
    const itemMap: Record<string, { name: string; qty: number; revenue: number }> = {};

    validOrders.forEach((o) => {
      if (byChannel[o.order_type]) {
        byChannel[o.order_type].count += 1;
        byChannel[o.order_type].revenue += Number(o.total_amount);
      }

      const method = (o.payments?.[0]?.method || 'cod').toUpperCase();
      if (!byPayment[method]) byPayment[method] = { count: 0, revenue: 0 };
      byPayment[method].count += 1;
      byPayment[method].revenue += Number(o.total_amount);

      (o.order_items || []).forEach((item) => {
        const key = item.item_name_snapshot;
        if (!itemMap[key]) {
          itemMap[key] = { name: key, qty: 0, revenue: 0 };
        }
        itemMap[key].qty += Number(item.quantity);
        itemMap[key].revenue += Number(item.total_price);
      });
    });

    const topItems = Object.values(itemMap)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 8);

    return {
      validCount: validOrders.length,
      cancelledCount,
      grossRevenue,
      netFoodSales,
      totalTax,
      halfTax: Math.round((totalTax / 2) * 100) / 100,
      totalDiscounts,
      avgOrderValue,
      byChannel,
      byPayment,
      topItems,
    };
  }, [orders]);

  if (!restaurant) return null;

  // CSV Export for GST & Accounting
  const handleExportCsv = () => {
    const headers = [
      'Order Number',
      'Date',
      'Order Type',
      'Status',
      'Customer Name',
      'Customer Phone',
      'Subtotal (INR)',
      'Discount (INR)',
      'Packaging (INR)',
      'Delivery Fee (INR)',
      'CGST (INR)',
      'SGST (INR)',
      'Total GST (INR)',
      'Grand Total (INR)',
      'Payment Method',
      'Payment Status',
    ];

    const rows = orders.map((o) => {
      const halfTax = (Number(o.tax_amount) / 2).toFixed(2);
      const payment = o.payments?.[0];
      return [
        o.order_number,
        new Date(o.created_at).toLocaleString('en-IN').replace(/,/g, ''),
        o.order_type,
        o.status,
        `"${o.customer_name.replace(/"/g, '""')}"`,
        o.customer_phone,
        Number(o.subtotal).toFixed(2),
        Number(o.discount_amount).toFixed(2),
        Number(o.packaging_fee).toFixed(2),
        Number(o.delivery_fee).toFixed(2),
        halfTax,
        halfTax,
        Number(o.tax_amount).toFixed(2),
        Number(o.total_amount).toFixed(2),
        payment?.method || 'cod',
        payment?.status || 'pending',
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `${restaurant.slug}-sales-gst-report-${datePreset}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Create Coupon Handler
  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setSavingCoupon(true);
    setCouponError('');

    const { error } = await supabase.from('coupons').insert({
      restaurant_id: restaurant.id,
      code: code.trim().toUpperCase(),
      discount_type: discountType,
      discount_value: Number(discountValue),
      min_order_value: Number(minOrderValue),
      max_discount:
        discountType === 'percentage' && maxDiscount !== '' ? Number(maxDiscount) : null,
      usage_limit: usageLimit !== '' ? Number(usageLimit) : null,
      valid_from: new Date().toISOString(),
      valid_until: validUntil ? new Date(validUntil).toISOString() : null,
      is_active: true,
    });

    setSavingCoupon(false);

    if (error) {
      setCouponError(error.message);
      return;
    }

    setCode('');
    setUsageLimit('');
    setValidUntil('');
    fetchCoupons();
  };

  const toggleCouponActive = async (coupon: Coupon) => {
    await supabase
      .from('coupons')
      .update({ is_active: !coupon.is_active })
      .eq('id', coupon.id);
    setCoupons((prev) =>
      prev.map((c) => (c.id === coupon.id ? { ...c, is_active: !c.is_active } : c))
    );
  };

  const deleteCoupon = async (couponId: string) => {
    await supabase.from('coupons').delete().eq('id', couponId);
    fetchCoupons();
  };

  return (
    <div className="space-y-6">
      {/* Header & Workspace Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sales Reports & Promo Coupons</h1>
          <p className="text-sm text-slate-500 mt-1">
            Track revenue, CGST/SGST tax summaries, bestsellers, and customer discount codes.
          </p>
        </div>

        <div className="inline-flex bg-slate-100 p-1 rounded-xl self-start">
          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'analytics'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="h-4 w-4 text-orange-600" />
            Sales & GST Reports
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('coupons')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'coupons'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Tag className="h-4 w-4 text-orange-600" />
            Promo Coupons ({coupons.length})
          </button>
        </div>
      </div>

      {/* TAB 1: SALES & GST ANALYTICS */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {/* Date Filter & CSV Export */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200">
            <div className="flex items-center gap-2">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: 'Last 7 Days' },
                  { id: '30d', label: 'Last 30 Days' },
                  { id: 'all', label: 'All Time' },
                ] as { id: DatePreset; label: string }[]
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setDatePreset(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    datePreset === p.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={orders.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white text-xs font-bold rounded-lg hover:bg-emerald-700 disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              Export GST & Orders CSV
            </button>
          </div>

          {loadingOrders ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Calculating sales & tax report...
            </div>
          ) : (
            <>
              {/* 4 KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-xs font-semibold uppercase">Gross Revenue</span>
                    <IndianRupee className="h-4 w-4 text-emerald-600" />
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900">
                    {formatCurrency(metrics.grossRevenue)}
                  </p>
                  <p className="text-xs text-slate-400">
                    Net Food Sales: {formatCurrency(metrics.netFoodSales)}
                  </p>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-xs font-semibold uppercase">Completed / Active Orders</span>
                    <ShoppingBag className="h-4 w-4 text-orange-600" />
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900">{metrics.validCount}</p>
                  <p className="text-xs text-slate-400">
                    {metrics.cancelledCount} rejected/cancelled
                  </p>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-xs font-semibold uppercase">Avg. Order Value</span>
                    <TrendingUp className="h-4 w-4 text-indigo-600" />
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900">
                    {formatCurrency(metrics.avgOrderValue)}
                  </p>
                  <p className="text-xs text-slate-400">
                    Discounts given: {formatCurrency(metrics.totalDiscounts)}
                  </p>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="text-xs font-semibold uppercase">GST Collected</span>
                    <Receipt className="h-4 w-4 text-sky-600" />
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900">
                    {formatCurrency(metrics.totalTax)}
                  </p>
                  <p className="text-xs text-slate-400">
                    CGST: {formatCurrency(metrics.halfTax)} · SGST:{' '}
                    {formatCurrency(metrics.halfTax)}
                  </p>
                </div>
              </div>

              {/* Channel & Payment Breakdown + Top Dishes */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Channel & Payment Breakdown */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-5">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 mb-3">
                      Revenue by Order Channel
                    </h3>
                    <div className="space-y-2.5">
                      {(
                        [
                          { key: 'dine_in', label: 'Dine-In (Table QR)' },
                          { key: 'delivery', label: 'Online Delivery' },
                          { key: 'pickup', label: 'Takeaway / Pickup' },
                        ] as const
                      ).map((ch) => {
                        const row = metrics.byChannel[ch.key];
                        const pct =
                          metrics.grossRevenue > 0
                            ? Math.round((row.revenue / metrics.grossRevenue) * 100)
                            : 0;
                        return (
                          <div key={ch.key} className="space-y-1">
                            <div className="flex justify-between text-xs font-medium">
                              <span className="text-slate-700">
                                {ch.label} ({row.count} orders)
                              </span>
                              <span className="font-bold text-slate-900">
                                {formatCurrency(row.revenue)} ({pct}%)
                              </span>
                            </div>
                            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-orange-600 rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100">
                    <h3 className="text-sm font-bold text-slate-900 mb-2.5">
                      Revenue by Payment Method
                    </h3>
                    {Object.keys(metrics.byPayment).length === 0 ? (
                      <p className="text-xs text-slate-400">No payment records in this period.</p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        {Object.entries(metrics.byPayment).map(([method, info]) => (
                          <div
                            key={method}
                            className="p-3 rounded-lg bg-slate-50 border border-slate-100"
                          >
                            <p className="text-[11px] font-bold text-slate-500 uppercase">
                              {method.replace(/_/g, ' ')}
                            </p>
                            <p className="text-sm font-extrabold text-slate-900 mt-0.5">
                              {formatCurrency(info.revenue)}
                            </p>
                            <p className="text-[11px] text-slate-400">{info.count} orders</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {settings?.gstin && (
                    <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                      Registered GSTIN: <strong className="text-slate-600">{settings.gstin}</strong>
                    </p>
                  )}
                </div>

                {/* Top Selling Dishes */}
                <div className="bg-white p-5 rounded-xl border border-slate-200">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">
                    Bestselling Menu Items
                  </h3>
                  {metrics.topItems.length === 0 ? (
                    <p className="text-xs text-slate-400 py-8 text-center">
                      No item sales recorded in this date range yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {metrics.topItems.map((item, idx) => (
                        <div
                          key={item.name}
                          className="py-2.5 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="h-5 w-5 rounded-full bg-orange-50 text-orange-700 font-bold flex items-center justify-center text-[11px]">
                              {idx + 1}
                            </span>
                            <span className="font-semibold text-slate-800">{item.name}</span>
                          </div>
                          <div className="text-right">
                            <span className="font-bold text-slate-900">
                              {formatCurrency(item.revenue)}
                            </span>
                            <span className="text-slate-400 ml-2">({item.qty} sold)</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: PROMO COUPON MANAGER */}
      {activeTab === 'coupons' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateCoupon}
            className="bg-white p-5 rounded-xl border border-slate-200 space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Percent className="h-4 w-4 text-orange-600" />
              Create Promo / Discount Coupon
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Coupon Code *
                </label>
                <input
                  required
                  placeholder="WELCOME20"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm uppercase font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Type</label>
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as 'percentage' | 'flat')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="flat">Flat Amount (₹)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {discountType === 'percentage' ? 'Discount % *' : 'Discount ₹ *'}
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  value={discountValue}
                  onChange={(e) => setDiscountValue(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Min Order (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={minOrderValue}
                  onChange={(e) => setMinOrderValue(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Max Cap (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={discountType === 'flat'}
                  placeholder={discountType === 'flat' ? 'N/A' : '100'}
                  value={maxDiscount}
                  onChange={(e) => setMaxDiscount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Usage Limit
                </label>
                <input
                  type="number"
                  min={1}
                  placeholder="Unlimited"
                  value={usageLimit}
                  onChange={(e) => setUsageLimit(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="w-full sm:w-56">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Expiry Date (Optional)
                </label>
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={savingCoupon}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-orange-600 text-white text-xs font-bold rounded-lg hover:bg-orange-700 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {savingCoupon ? 'Creating...' : 'Create Coupon'}
              </button>
            </div>

            {couponError && <p className="text-xs font-medium text-rose-600">{couponError}</p>}
          </form>

          {/* Coupons List */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            {loadingCoupons ? (
              <div className="p-8 text-center text-sm text-slate-400">Loading coupons...</div>
            ) : coupons.length === 0 ? (
              <div className="p-10 text-center space-y-1">
                <Tag className="h-7 w-7 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-700">No promo coupons yet</p>
                <p className="text-xs text-slate-400">
                  Create a coupon above so customers can apply it at checkout.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Offer</th>
                      <th className="px-4 py-3">Min Order</th>
                      <th className="px-4 py-3">Used</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {coupons.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 font-mono font-extrabold text-slate-900">
                          {c.code}
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-700">
                          {c.discount_type === 'percentage'
                            ? `${c.discount_value}% OFF${
                                c.max_discount ? ` (up to ${formatCurrency(c.max_discount)})` : ''
                              }`
                            : `${formatCurrency(c.discount_value)} FLAT OFF`}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {formatCurrency(c.min_order_value)}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {c.used_count} / {c.usage_limit ?? '∞'}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => toggleCouponActive(c)}
                            className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                              c.is_active
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {c.is_active ? 'Active' : 'Paused'}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => deleteCoupon(c.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                            title="Delete Coupon"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}