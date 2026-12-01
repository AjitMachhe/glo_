import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  ChefHat,
  PackageCheck,
  Truck,
  XCircle,
  Phone,
  MessageCircle,
  MapPin,
  Star,
  ArrowLeft,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  formatCurrency,
  CallParticipantRole,
  isOrderCallAllowed,
} from '@menuorbit/shared';
import { InAppOrderCallModal } from '../../components/shared/InAppOrderCallModal';

const STATUS_STEPS = [
  { key: 'new', label: 'Order Placed', icon: Clock },
  { key: 'accepted', label: 'Accepted', icon: CheckCircle2 },
  { key: 'preparing', label: 'Preparing', icon: ChefHat },
  { key: 'ready', label: 'Ready', icon: PackageCheck },
  { key: 'out_for_delivery', label: 'Out for Delivery', icon: Truck },
  { key: 'completed', label: 'Completed', icon: CheckCircle2 },
];

export function OrderTrackingPage() {
  const { token } = useParams<{ token: string }>();
  const [order, setOrder] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  // In-App Voice Call State
  const [activeCall, setActiveCall] = useState<{
    orderId: string;
    orderNumber: string;
    orderStatus: string;
    targetRole: CallParticipantRole;
    targetName: string;
  } | null>(null);

  // Rating State
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const fetchOrder = async () => {
    if (!token) return;
    const { data } = await supabase
      .from('orders')
      .select(
        `*,
         restaurants(id, name, slug, phone, whatsapp_phone, logo_url),
         tables(table_number),
         delivery_riders(id, full_name, phone, vehicle_number),
         order_items(*, order_item_addons(*)),
         payments(*)`
      )
      .eq('tracking_token', token)
      .maybeSingle();

    if (data) {
      setOrder(data);
      if (!isOrderCallAllowed(data.status)) {
        setActiveCall(null);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchOrder();
  }, [token]);

  // Realtime subscription to live status updates
  useEffect(() => {
    if (!order?.id) return;
    const channel = supabase
      .channel(`track-order-${order.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'orders',
          filter: `id=eq.${order.id}`,
        },
        () => {
          fetchOrder();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [order?.id]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !order.restaurants) return;
    setSubmittingReview(true);

    await supabase.from('restaurant_reviews').insert({
      restaurant_id: order.restaurants.id,
      order_id: order.id,
      customer_user_id: order.customer_user_id || null,
      customer_name: order.customer_name || 'Verified Diner',
      rating: ratingStars,
      comment: ratingComment.trim() || null,
    });

    setSubmittingReview(false);
    fetchOrder();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-400">
        Loading live order status...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center max-w-sm space-y-3">
          <h2 className="text-lg font-bold text-slate-900">Order Not Found</h2>
          <p className="text-xs text-slate-500">
            This tracking link may be invalid or expired.
          </p>
        </div>
      </div>
    );
  }

  const restaurant = order.restaurants;
  const rider = order.delivery_riders;
  const isCancelledOrRejected = ['rejected', 'cancelled'].includes(order.status);
  const steps =
    order.order_type === 'delivery'
      ? STATUS_STEPS
      : STATUS_STEPS.filter((s) => s.key !== 'out_for_delivery');

  const currentIdx = steps.findIndex((s) => s.key === order.status);
  const callAllowed = isOrderCallAllowed(order.status);

  return (
    <div className="min-h-screen bg-slate-50 pb-14">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-4 py-3.5 sticky top-0 z-20">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          {restaurant?.slug ? (
            <Link
              to={`/r/${restaurant.slug}`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-orange-600"
            >
              <ArrowLeft className="h-4 w-4" /> Back to Menu
            </Link>
          ) : (
            <span className="text-xs font-bold text-slate-700">Live Order Tracker</span>
          )}
          <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-full bg-orange-50 text-orange-700">
            #{order.order_number}
          </span>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 py-6 space-y-5">
        {/* Restaurant Banner & Live Status */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4 shadow-2xs">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">
                {restaurant?.name || 'Restaurant'}
              </h1>
              <p className="text-xs text-slate-500 capitalize">
                {order.order_type.replace('_', ' ')}
                {order.tables ? ` · Table ${order.tables.table_number}` : ''}
              </p>
            </div>

            {order.estimated_ready_at && !isCancelledOrRejected && order.status !== 'completed' && (
              <div className="text-right bg-orange-50 px-3 py-1.5 rounded-xl border border-orange-100">
                <p className="text-[10px] font-bold uppercase text-orange-600">Est. Ready</p>
                <p className="text-xs font-extrabold text-slate-900">
                  {new Date(order.estimated_ready_at).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>
            )}
          </div>

          {isCancelledOrRejected ? (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
              <XCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-rose-800 uppercase">
                  Order {order.status}
                </p>
                {order.rejection_reason && (
                  <p className="text-xs text-rose-700 mt-0.5">{order.rejection_reason}</p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              {steps.map((step, idx) => {
                const Icon = step.icon;
                const done = idx <= currentIdx;
                const active = idx === currentIdx;
                return (
                  <div key={step.key} className="flex items-center gap-3">
                    <div
                      className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 ${
                        done
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-400'
                      } ${active ? 'ring-4 ring-emerald-500/20' : ''}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="flex-1">
                      <p
                        className={`text-xs font-bold ${
                          done ? 'text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {step.label}
                      </p>
                    </div>
                    {active && (
                      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                        Current
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Ephemeral In-App Voice Calling (auto-hidden once completed/rejected) */}
          {callAllowed && (
            <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setActiveCall({
                    orderId: order.id,
                    orderNumber: order.order_number,
                    orderStatus: order.status,
                    targetRole: 'restaurant',
                    targetName: restaurant?.name || 'Restaurant',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
              >
                <Phone className="h-3.5 w-3.5" /> Call Restaurant
              </button>

              {rider && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveCall({
                        orderId: order.id,
                        orderNumber: order.order_number,
                        orderStatus: order.status,
                        targetRole: 'rider',
                        targetName: rider.full_name,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                  >
                    <Phone className="h-3.5 w-3.5" /> Call Rider ({rider.full_name})
                  </button>

                  {rider.phone && (
                    <a
                      href={`https://wa.me/91${rider.phone.replace(/\D/g, '').slice(-10)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> WhatsApp Rider
                    </a>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* 1-5 Star Rating Card (appears only after order completes) */}
        {order.status === 'completed' && !order.is_reviewed && (
          <form
            onSubmit={handleReviewSubmit}
            className="bg-white p-5 rounded-2xl border border-amber-200 space-y-3 shadow-2xs"
          >
            <div className="flex items-center gap-2">
              <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
              <h3 className="font-extrabold text-sm text-slate-900">Rate Your Experience</h3>
            </div>
            <p className="text-xs text-slate-500">
              How was your order from {restaurant?.name}?
            </p>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRatingStars(n)}
                  className={`flex-1 py-2 rounded-xl border text-xs font-extrabold transition-colors ${
                    ratingStars >= n
                      ? 'bg-amber-50 border-amber-400 text-amber-600'
                      : 'border-slate-200 text-slate-400'
                  }`}
                >
                  {n} ★
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              placeholder="Optional feedback on food quality or delivery..."
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
            />
            <button
              type="submit"
              disabled={submittingReview}
              className="w-full py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
            >
              {submittingReview ? 'Submitting...' : 'Submit Rating'}
            </button>
          </form>
        )}

        {order.status === 'completed' && order.is_reviewed && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 text-center">
            ✓ Thank you for rating this order!
          </div>
        )}

        {/* Delivery Address */}
        {order.order_type === 'delivery' && order.delivery_address?.address_line && (
          <div className="bg-white p-4 rounded-2xl border border-slate-200 flex items-start gap-2.5 text-xs">
            <MapPin className="h-4 w-4 text-orange-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-slate-800">Delivery Address</p>
              <p className="text-slate-600 mt-0.5">
                {order.delivery_address.address_line}
                {order.delivery_address.landmark
                  ? ` (${order.delivery_address.landmark})`
                  : ''}
              </p>
            </div>
          </div>
        )}

        {/* Order Items & Bill Summary */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
            Order Summary
          </h2>
          <div className="divide-y divide-slate-100">
            {(order.order_items || []).map((item: any) => (
              <div key={item.id} className="py-2.5 flex justify-between gap-2 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">
                    {item.quantity}× {item.item_name_snapshot}
                    {item.variant_name_snapshot ? ` (${item.variant_name_snapshot})` : ''}
                  </p>
                  {(item.order_item_addons || []).length > 0 && (
                    <p className="text-xs text-slate-500">
                      +{' '}
                      {item.order_item_addons
                        .map((a: any) => a.addon_name_snapshot)
                        .join(', ')}
                    </p>
                  )}
                </div>
                <span className="font-semibold text-slate-800">
                  {formatCurrency(item.total_price)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-sm font-extrabold text-slate-900">
            <span>Total Paid ({order.payments?.[0]?.method || 'COD'})</span>
            <span>{formatCurrency(order.total_amount)}</span>
          </div>
        </div>
      </main>

      {activeCall && (
        <InAppOrderCallModal
          orderId={activeCall.orderId}
          orderNumber={activeCall.orderNumber}
          orderStatus={activeCall.orderStatus}
          myRole="customer"
          targetRole={activeCall.targetRole}
          targetName={activeCall.targetName}
          onClose={() => setActiveCall(null)}
        />
      )}
    </div>
  );
}

// import React, { useEffect, useState } from 'react';
// import { useParams } from 'react-router-dom';
// import { CheckCircle2, Clock, Phone, MessageCircle, RefreshCw } from 'lucide-react';
// import { supabase } from '../../lib/supabase';
// import { formatCurrency } from '@menuorbit/shared';


// import { CallParticipantRole, isOrderCallAllowed } from '@menuorbit/shared';


// interface TrackedOrder {
//   id: string;
//   order_number: string;
//   order_type: string;
//   status: string;
//   customer_name: string;
//   subtotal: number;
//   tax_amount: number;
//   packaging_fee: number;
//   delivery_fee: number;
//   discount_amount: number;
//   total_amount: number;
//   estimated_ready_at: string | null;
//   rejection_reason: string | null;
//   created_at: string;
//   restaurant: {
//     name: string;
//     phone: string;
//     whatsapp_phone: string | null;
//     address: string;
//   };
//   items: {
//     name: string;
//     variant: string | null;
//     quantity: number;
//     total_price: number;
//     addons: { name: string; price: number }[];
//   }[];
// }

// const STEPS = [
//   { key: 'new', label: 'Order Sent' },
//   { key: 'accepted', label: 'Accepted' },
//   { key: 'preparing', label: 'Preparing' },
//   { key: 'ready', label: 'Ready' },
//   { key: 'completed', label: 'Completed' },
// ];

// export function OrderTrackingPage() {
//   const { token } = useParams<{ token: string }>();
//   const [order, setOrder] = useState<TrackedOrder | null>(null);
//   const [loading, setLoading] = useState(true);

//   const fetchOrder = async () => {
//     if (!token) return;
//     const { data } = await supabase.rpc('get_order_by_tracking_token', {
//       p_tracking_token: token,
//     });
//     if (data) setOrder(data as TrackedOrder);
//     setLoading(false);
//   };

//   useEffect(() => {
//     fetchOrder();
//     // Poll every 8 seconds so guest status updates live without exposing full table SELECT RLS
//     const interval = setInterval(fetchOrder, 8000);
//     return () => clearInterval(interval);
//   }, [token]);

//   if (loading) {
//     return (
//       <div className="min-h-screen flex items-center justify-center bg-slate-50">
//         <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-600 border-t-transparent" />
//       </div>
//     );
//   }

//   if (!order) {
//     return (
//       <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
//         <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center">
//           <h2 className="text-lg font-bold text-slate-900">Order Not Found</h2>
//           <p className="text-sm text-slate-500 mt-1">Please check your order tracking link.</p>
//         </div>
//       </div>
//     );
//   }

//   const isRejectedOrCancelled = ['rejected', 'cancelled'].includes(order.status);
//   const effectiveStatus =
//     order.status === 'out_for_delivery' ? 'ready' : order.status;
//   const activeStepIdx = STEPS.findIndex((s) => s.key === effectiveStatus);

//   const buildWhatsAppLink = () => {
//     const rawPhone = (order.restaurant.whatsapp_phone || order.restaurant.phone).replace(
//       /\D/g,
//       ''
//     );
//     const phone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
//     const itemLines = order.items
//       .map((i) => `• ${i.quantity}x ${i.name}${i.variant ? ` (${i.variant})` : ''}`)
//       .join('\n');
//     const text = encodeURIComponent(
//       `Hi ${order.restaurant.name}, I placed order *${order.order_number}* (${order.order_type.toUpperCase()}):\n${itemLines}\nTotal: *${formatCurrency(order.total_amount)}*`
//     );
//     return `https://wa.me/${phone}?text=${text}`;
//   };

//     const [riderInfo, setRiderInfo] = useState<{ full_name: string; phone: string; vehicle_number: string | null } | null>(null);
//   const [activeCall, setActiveCall] = useState<{
//     targetRole: CallParticipantRole;
//     targetName: string;
//   } | null>(null);

//   return (
//     <div className="min-h-screen bg-slate-50 p-4 sm:py-10">
//       <div className="max-w-lg mx-auto space-y-4">
//         {/* Status Card */}
//         <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
//           <div className="flex items-start justify-between">
//             <div>
//               <span className="text-xs font-mono font-semibold text-orange-600">
//                 {order.order_number}
//               </span>
//               <h1 className="text-xl font-extrabold text-slate-900 mt-0.5">
//                 {order.restaurant.name}
//               </h1>
//               <p className="text-xs text-slate-500 capitalize">
//                 {order.order_type.replace('_', ' ')} Order · {order.customer_name}
//               </p>
//             </div>
//             <button
//               onClick={fetchOrder}
//               className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
//               title="Refresh Status"
//             >
//               <RefreshCw className="h-4 w-4" />
//             </button>
//           </div>

//           {isRejectedOrCancelled ? (
//             <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 space-y-1">
//               <p className="font-bold text-sm capitalize">Order {order.status}</p>
//               {order.rejection_reason && (
//                 <p className="text-xs">Reason: {order.rejection_reason}</p>
//               )}
//             </div>
//           ) : (
//             <div className="space-y-3">
//               <div className="flex items-center gap-2 text-sm font-bold text-emerald-700 bg-emerald-50 px-3.5 py-2.5 rounded-xl">
//                 <Clock className="h-4 w-4 shrink-0" />
//                 <span>
//                   Current Status:{' '}
//                   <span className="uppercase">{order.status.replace(/_/g, ' ')}</span>
//                 </span>
//               </div>

//               {order.estimated_ready_at && (
//                 <p className="text-xs text-slate-600">
//                   Estimated Ready Time:{' '}
//                   <strong>
//                     {new Date(order.estimated_ready_at).toLocaleTimeString('en-IN', {
//                       hour: '2-digit',
//                       minute: '2-digit',
//                     })}
//                   </strong>
//                 </p>
//               )}

//               {/* Stepper */}
//               <div className="grid grid-cols-5 gap-1 pt-2">
//                 {STEPS.map((step, idx) => {
//                   const done = idx <= activeStepIdx;
//                   return (
//                     <div key={step.key} className="text-center space-y-1.5">
//                       <div
//                         className={`h-2 rounded-full ${
//                           done ? 'bg-emerald-500' : 'bg-slate-200'
//                         }`}
//                       />
//                       <p
//                         className={`text-[10px] font-semibold ${
//                           done ? 'text-slate-900' : 'text-slate-400'
//                         }`}
//                       >
//                         {step.label}
//                       </p>
//                     </div>
//                   );
//                 })}
//               </div>
//             </div>
//           )}

//           {/* Quick Contact & WhatsApp Actions */}
//           <div className="grid grid-cols-2 gap-2.5 pt-2">
//             <a
//               href={`tel:${order.restaurant.phone}`}
//               className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
//             >
//               <Phone className="h-3.5 w-3.5" />
//               Call Restaurant
//             </a>
//             <a
//               href={buildWhatsAppLink()}
//               target="_blank"
//               rel="noreferrer"
//               className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
//             >
//               <MessageCircle className="h-3.5 w-3.5" />
//               Send on WhatsApp
//             </a>
//           </div>
//         </div>

//         {/* Receipt Summary */}
//         <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
//           <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
//             <CheckCircle2 className="h-4 w-4 text-emerald-600" />
//             Order Summary
//           </h2>

//           <div className="divide-y divide-slate-100 text-sm">
//             {order.items.map((item, idx) => (
//               <div key={idx} className="py-2.5 flex justify-between gap-2">
//                 <div>
//                   <p className="font-medium text-slate-800">
//                     {item.quantity} × {item.name}
//                     {item.variant ? ` (${item.variant})` : ''}
//                   </p>
//                   {item.addons.length > 0 && (
//                     <p className="text-xs text-slate-500">
//                       + {item.addons.map((a) => a.name).join(', ')}
//                     </p>
//                   )}
//                 </div>
//                 <span className="font-semibold text-slate-900">
//                   {formatCurrency(item.total_price)}
//                 </span>
//               </div>
//             ))}
//           </div>

//           <div className="pt-3 border-t border-slate-200 space-y-1 text-xs text-slate-600">
//             <div className="flex justify-between">
//               <span>Subtotal</span>
//               <span>{formatCurrency(order.subtotal)}</span>
//             </div>
//             {order.discount_amount > 0 && (
//               <div className="flex justify-between text-emerald-600">
//                 <span>Discount</span>
//                 <span>-{formatCurrency(order.discount_amount)}</span>
//               </div>
//             )}
//             {order.packaging_fee > 0 && (
//               <div className="flex justify-between">
//                 <span>Packaging</span>
//                 <span>{formatCurrency(order.packaging_fee)}</span>
//               </div>
//             )}
//             {order.delivery_fee > 0 && (
//               <div className="flex justify-between">
//                 <span>Delivery</span>
//                 <span>{formatCurrency(order.delivery_fee)}</span>
//               </div>
//             )}
//             {order.tax_amount > 0 && (
//               <div className="flex justify-between">
//                 <span>Taxes</span>
//                 <span>{formatCurrency(order.tax_amount)}</span>
//               </div>
//             )}
//             <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-2">
//               <span>Total</span>
//               <span>{formatCurrency(order.total_amount)}</span>
//             </div>
//           </div>
//         </div>
//       </div>
//     </div>
//   );
// }