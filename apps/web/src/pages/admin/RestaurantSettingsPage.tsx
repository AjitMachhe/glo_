import React, { useEffect, useState } from 'react';
import { Save, CheckCircle2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useTenant } from '../../contexts/TenantContext';
import { OperatingHoursEditor } from '../../components/admin/OperatingHoursEditor';

export function RestaurantSettingsPage() {
  const { restaurant, settings, refreshTenant } = useTenant();

  const [acceptsDelivery, setAcceptsDelivery] = useState(true);
  const [acceptsPickup, setAcceptsPickup] = useState(true);
  const [acceptsDineIn, setAcceptsDineIn] = useState(true);

  const [minOrderAmount, setMinOrderAmount] = useState(100);
  const [deliveryFee, setDeliveryFee] = useState(20);
  const [freeDeliveryAbove, setFreeDeliveryAbove] = useState<string>('');
  const [packagingFee, setPackagingFee] = useState(10);

  const [maxRadiusKm, setMaxRadiusKm] = useState<string>('8');
  const [serviceablePincodes, setServiceablePincodes] = useState<string>('');
  const [excludedAreas, setExcludedAreas] = useState<string>('');

  const [fssaiNumber, setFssaiNumber] = useState('');
  const [gstin, setGstin] = useState('');
  const [taxPercentage, setTaxPercentage] = useState(0);

  const [cod, setCod] = useState(true);
  const [payAtRestaurant, setPayAtRestaurant] = useState(true);
  const [upi, setUpi] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!settings) return;
    setAcceptsDelivery(settings.accepts_delivery ?? true);
    setAcceptsPickup(settings.accepts_pickup ?? true);
    setAcceptsDineIn(settings.accepts_dine_in ?? true);

    setMinOrderAmount(Number(settings.min_order_amount ?? 0));
    setDeliveryFee(Number(settings.delivery_fee ?? 0));
    setFreeDeliveryAbove(
      settings.free_delivery_above !== null && settings.free_delivery_above !== undefined
        ? String(settings.free_delivery_above)
        : ''
    );
    setPackagingFee(Number(settings.packaging_fee ?? 0));

    setMaxRadiusKm(
      settings.max_delivery_radius_km !== null && settings.max_delivery_radius_km !== undefined
        ? String(settings.max_delivery_radius_km)
        : '8'
    );
    setServiceablePincodes((settings.serviceable_pincodes || []).join(', '));
    setExcludedAreas((settings.excluded_areas || []).join(', '));

    setFssaiNumber(settings.fssai_number || '');
    setGstin(settings.gstin || '');
    setTaxPercentage(Number(settings.tax_percentage ?? 0));

    const pm = settings.payment_methods || { cod: true, pay_at_restaurant: true, upi: false };
    setCod(Boolean(pm.cod));
    setPayAtRestaurant(Boolean(pm.pay_at_restaurant));
    setUpi(Boolean(pm.upi));
  }, [settings]);

  if (!restaurant) return null;

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setErrorMsg('');

    const { error } = await supabase
      .from('restaurant_settings')
      .update({
        max_delivery_radius_km: maxRadiusKm.trim() ? Number(maxRadiusKm) : null,
        serviceable_pincodes: serviceablePincodes
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        excluded_areas: excludedAreas
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        accepts_delivery: acceptsDelivery,
        accepts_pickup: acceptsPickup,
        accepts_dine_in: acceptsDineIn,
        min_order_amount: Number(minOrderAmount),
        delivery_fee: Number(deliveryFee),
        free_delivery_above: freeDeliveryAbove !== '' ? Number(freeDeliveryAbove) : null,
        packaging_fee: Number(packagingFee),
        fssai_number: fssaiNumber.trim() || null,
        gstin: gstin.trim().toUpperCase() || null,
        tax_percentage: Number(taxPercentage),
        payment_methods: {
          cod,
          pay_at_restaurant: payAtRestaurant,
          upi,
        },
      })
      .eq('restaurant_id', restaurant.id);

    setSaving(false);

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    await refreshTenant();
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Operations, Tax & Operating Hours
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Configure order modes, delivery charges, GST/FSSAI compliance, and weekly timings.
        </p>
      </div>

      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Order Channels & Delivery Fees */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-5">
          <h2 className="font-bold text-slate-900">Order Channels & Delivery Fees</h2>

          <div className="flex flex-wrap gap-6 text-sm font-medium text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptsDelivery}
                onChange={(e) => setAcceptsDelivery(e.target.checked)}
                className="rounded text-orange-600 focus:ring-orange-500"
              />
              Home Delivery
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptsPickup}
                onChange={(e) => setAcceptsPickup(e.target.checked)}
                className="rounded text-orange-600 focus:ring-orange-500"
              />
              Self Pickup / Takeaway
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptsDineIn}
                onChange={(e) => setAcceptsDineIn(e.target.checked)}
                className="rounded text-orange-600 focus:ring-orange-500"
              />
              QR Table Dine-In
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Min Order Amount (₹)
              </label>
              <input
                type="number"
                min={0}
                value={minOrderAmount}
                onChange={(e) => setMinOrderAmount(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Delivery Fee (₹)
              </label>
              <input
                type="number"
                min={0}
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Free Delivery Above (₹)
              </label>
              <input
                type="number"
                min={0}
                placeholder="Optional"
                value={freeDeliveryAbove}
                onChange={(e) => setFreeDeliveryAbove(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Packaging Fee (₹)
              </label>
              <input
                type="number"
                min={0}
                value={packagingFee}
                onChange={(e) => setPackagingFee(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>

          {/* Delivery Area Restrictions */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Delivery Area Restrictions
            </h3>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Max Delivery Radius (km from store GPS pin)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                placeholder="8"
                value={maxRadiusKm}
                onChange={(e) => setMaxRadiusKm(e.target.value)}
                className="w-full sm:w-48 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Allowed PIN Codes or Area Names (comma-separated, leave blank for all within radius)
              </label>
              <input
                type="text"
                placeholder="416112, Talsande, Warananagar, Kodoli"
                value={serviceablePincodes}
                onChange={(e) => setServiceablePincodes(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Blocked / Excluded Areas (comma-separated)
              </label>
              <input
                type="text"
                placeholder="MIDC Phase 2, Highway Toll Naka"
                value={excludedAreas}
                onChange={(e) => setExcludedAreas(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>
        </div>

        {/* FSSAI, GST & Payment Methods */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-5">
          <h2 className="font-bold text-slate-900">FSSAI, GST & Payment Methods</h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                FSSAI License Number
              </label>
              <input
                type="text"
                placeholder="14-digit FSSAI No."
                value={fssaiNumber}
                onChange={(e) => setFssaiNumber(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                GST Number (GSTIN)
              </label>
              <input
                type="text"
                placeholder="e.g., 27AAAAA0000A1Z5"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                GST / Tax Percentage (%)
              </label>
              <input
                type="number"
                min={0}
                max={28}
                step="0.5"
                value={taxPercentage}
                onChange={(e) => setTaxPercentage(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600">Accepted Payment Methods</p>
            <div className="flex flex-wrap gap-6 text-sm font-medium text-slate-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cod}
                  onChange={(e) => setCod(e.target.checked)}
                  className="rounded text-orange-600 focus:ring-orange-500"
                />
                Cash on Delivery (COD)
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={payAtRestaurant}
                  onChange={(e) => setPayAtRestaurant(e.target.checked)}
                  className="rounded text-orange-600 focus:ring-orange-500"
                />
                Pay at Counter / Table
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={upi}
                  onChange={(e) => setUpi(e.target.checked)}
                  className="rounded text-orange-600 focus:ring-orange-500"
                />
                UPI / QR at Delivery
              </label>
            </div>
          </div>
        </div>

        {errorMsg && <p className="text-xs font-semibold text-rose-600">{errorMsg}</p>}

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-600 text-white text-sm font-semibold rounded-xl hover:bg-orange-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save All Settings'}
          </button>

          {saved && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
              <CheckCircle2 className="h-4 w-4" /> Settings saved!
            </span>
          )}
        </div>
      </form>

      {/* Morning & Evening Split Operating Hours */}
      <OperatingHoursEditor />
    </div>
  );
}

////////////////////////////////////


// import React, { useEffect, useState } from 'react';
// import { Save, CheckCircle2 } from 'lucide-react';
// import { supabase } from '../../lib/supabase';
// import { useTenant } from '../../contexts/TenantContext';
// import { OperatingHoursEditor } from '../../components/admin/OperatingHoursEditor';

// export function RestaurantSettingsPage() {
//   const { restaurant, settings, refreshTenant } = useTenant();

//   const [acceptsDelivery, setAcceptsDelivery] = useState(true);
//   const [acceptsPickup, setAcceptsPickup] = useState(true);
//   const [acceptsDineIn, setAcceptsDineIn] = useState(true);

//   const [minOrderAmount, setMinOrderAmount] = useState(100);
//   const [deliveryFee, setDeliveryFee] = useState(20);
//   const [freeDeliveryAbove, setFreeDeliveryAbove] = useState<string>('');
//   const [packagingFee, setPackagingFee] = useState(10);

//   const [fssaiNumber, setFssaiNumber] = useState('');
//   const [gstin, setGstin] = useState('');
//   const [taxPercentage, setTaxPercentage] = useState(0);

//   const [cod, setCod] = useState(true);
//   const [payAtRestaurant, setPayAtRestaurant] = useState(true);
//   const [upi, setUpi] = useState(false);

//   const [saving, setSaving] = useState(false);
//   const [saved, setSaved] = useState(false);
//   const [errorMsg, setErrorMsg] = useState('');

//   const [maxRadiusKm, setMaxRadiusKm] = useState<string>(
//   settings?.max_delivery_radius_km != null ? String(settings.max_delivery_radius_km) : '8'
// );
// const [serviceablePincodes, setServiceablePincodes] = useState<string>(
//   (settings?.serviceable_pincodes || []).join(', ')
// );
// const [excludedAreas, setExcludedAreas] = useState<string>(
//   (settings?.excluded_areas || []).join(', ')
// );

//   useEffect(() => {
//     if (!settings) return;
//     setAcceptsDelivery(settings.accepts_delivery ?? true);
//     setAcceptsPickup(settings.accepts_pickup ?? true);
//     setAcceptsDineIn(settings.accepts_dine_in ?? true);

//     setMinOrderAmount(Number(settings.min_order_amount ?? 0));
//     setDeliveryFee(Number(settings.delivery_fee ?? 0));
//     setFreeDeliveryAbove(
//       settings.free_delivery_above !== null && settings.free_delivery_above !== undefined
//         ? String(settings.free_delivery_above)
//         : ''
//     );
//     setPackagingFee(Number(settings.packaging_fee ?? 0));

//     setFssaiNumber(settings.fssai_number || '');
//     setGstin(settings.gstin || '');
//     setTaxPercentage(Number(settings.tax_percentage ?? 0));

//     const pm = settings.payment_methods || { cod: true, pay_at_restaurant: true, upi: false };
//     setCod(Boolean(pm.cod));
//     setPayAtRestaurant(Boolean(pm.pay_at_restaurant));
//     setUpi(Boolean(pm.upi));
//   }, [settings]);

//   if (!restaurant) return null;

//   const handleSaveSettings = async (e: React.FormEvent) => {
//     e.preventDefault();
//     setSaving(true);
//     setSaved(false);
//     setErrorMsg('');

//     const { error } = await supabase
//       .from('restaurant_settings')
//       .update({
//         max_delivery_radius_km: maxRadiusKm.trim() ? Number(maxRadiusKm) : null,
// serviceable_pincodes: serviceablePincodes
//   .split(',')
//   .map((s) => s.trim())
//   .filter(Boolean),
// excluded_areas: excludedAreas
//   .split(',')
//   .map((s) => s.trim())
//   .filter(Boolean),
//         accepts_delivery: acceptsDelivery,
//         accepts_pickup: acceptsPickup,
//         accepts_dine_in: acceptsDineIn,
//         min_order_amount: Number(minOrderAmount),
//         delivery_fee: Number(deliveryFee),
//         free_delivery_above: freeDeliveryAbove !== '' ? Number(freeDeliveryAbove) : null,
//         packaging_fee: Number(packagingFee),
//         fssai_number: fssaiNumber.trim() || null,
//         gstin: gstin.trim().toUpperCase() || null,
//         tax_percentage: Number(taxPercentage),
//         payment_methods: {
//           cod,
//           pay_at_restaurant: payAtRestaurant,
//           upi,
//         },
//       })
//       .eq('restaurant_id', restaurant.id);

//     setSaving(false);

//     if (error) {
//       setErrorMsg(error.message);
//       return;
//     }

//     await refreshTenant();
//     setSaved(true);
//     setTimeout(() => setSaved(false), 3000);
//   };

//   return (
//     <div className="space-y-6">
//       <div>
//         <h1 className="text-2xl font-bold text-slate-900">
//           Operations, Tax & Operating Hours
//         </h1>
//         <p className="text-sm text-slate-500 mt-1">
//           Configure order modes, delivery charges, GST/FSSAI compliance, and weekly timings.
//         </p>
//       </div>

//       <form onSubmit={handleSaveSettings} className="space-y-6">
//         {/* Order Channels & Delivery Fees */}
//         <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-5">
//           <h2 className="font-bold text-slate-900">Order Channels & Delivery Fees</h2>

//           <div className="flex flex-wrap gap-6 text-sm font-medium text-slate-700">
//             <label className="inline-flex items-center gap-2 cursor-pointer">
//               <input
//                 type="checkbox"
//                 checked={acceptsDelivery}
//                 onChange={(e) => setAcceptsDelivery(e.target.checked)}
//                 className="rounded text-orange-600 focus:ring-orange-500"
//               />
//               Home Delivery
//             </label>

//             <label className="inline-flex items-center gap-2 cursor-pointer">
//               <input
//                 type="checkbox"
//                 checked={acceptsPickup}
//                 onChange={(e) => setAcceptsPickup(e.target.checked)}
//                 className="rounded text-orange-600 focus:ring-orange-500"
//               />
//               Self Pickup / Takeaway
//             </label>

//             <label className="inline-flex items-center gap-2 cursor-pointer">
//               <input
//                 type="checkbox"
//                 checked={acceptsDineIn}
//                 onChange={(e) => setAcceptsDineIn(e.target.checked)}
//                 className="rounded text-orange-600 focus:ring-orange-500"
//               />
//               QR Table Dine-In
//             </label>
//           </div>

//           <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
//             <div>
//               <label className="block text-xs font-medium text-slate-600 mb-1">
//                 Min Order Amount (₹)
//               </label>
//               <input
//                 type="number"
//                 min={0}
//                 value={minOrderAmount}
//                 onChange={(e) => setMinOrderAmount(Number(e.target.value))}
//                 className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
//               />
//             </div>

//             <div>
//               <label className="block text-xs font-medium text-slate-600 mb-1">
//                 Delivery Fee (₹)
//               </label>
//               <input
//                 type="number"
//                 min={0}
//                 value={deliveryFee}
//                 onChange={(e) => setDeliveryFee(Number(e.target.value))}
//                 className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
//               />
//             </div>

//             <div>
//               <label className="block text-xs font-medium text-slate-600 mb-1">
//                 Free Delivery Above (₹)
//               </label>
//               <input
//                 type="number"
//                 min={0}
//                 placeholder="Optional"
//                 value={freeDeliveryAbove}
//                 onChange={(e) => setFreeDeliveryAbove(e.target.value)}
//                 className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
//               />
//             </div>

//             <div>
//               <label className="block text-xs font-medium text-slate-600 mb-1">
//                 Packaging Fee (₹)
//               </label>
//               <input
//                 type="number"
//                 min={0}
//                 value={packagingFee}
//                 onChange={(e) => setPackagingFee(Number(e.target.value))}
//                 className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
//               />
//             </div>
//           </div>
//         </div>

//         {/* FSSAI, GST & Payment Methods */}
//         <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-5">
//           <h2 className="font-bold text-slate-900">FSSAI, GST & Payment Methods</h2>

//           <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
//             <div>
//               <label className="block text-xs font-medium text-slate-600 mb-1">
//                 FSSAI License Number
//               </label>
//               <input
//                 type="text"
//                 placeholder="14-digit FSSAI No."
//                 value={fssaiNumber}
//                 onChange={(e) => setFssaiNumber(e.target.value)}
//                 className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
//               />
//             </div>

//             <div>
//               <label className="block text-xs font-medium text-slate-600 mb-1">
//                 GST Number (GSTIN)
//               </label>
//               <input
//                 type="text"
//                 placeholder="e.g., 27AAAAA0000A1Z5"
//                 value={gstin}
//                 onChange={(e) => setGstin(e.target.value.toUpperCase())}
//                 className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm uppercase"
//               />
//             </div>

//             <div>
//               <label className="block text-xs font-medium text-slate-600 mb-1">
//                 GST / Tax Percentage (%)
//               </label>
//               <input
//                 type="number"
//                 min={0}
//                 max={28}
//                 step="0.5"
//                 value={taxPercentage}
//                 onChange={(e) => setTaxPercentage(Number(e.target.value))}
//                 className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
//               />
//             </div>
//           </div>

//           <div className="space-y-2">
//             <p className="text-xs font-medium text-slate-600">Accepted Payment Methods</p>
//             <div className="flex flex-wrap gap-6 text-sm font-medium text-slate-700">
//               <label className="inline-flex items-center gap-2 cursor-pointer">
//                 <input
//                   type="checkbox"
//                   checked={cod}
//                   onChange={(e) => setCod(e.target.checked)}
//                   className="rounded text-orange-600 focus:ring-orange-500"
//                 />
//                 Cash on Delivery (COD)
//               </label>

//               <label className="inline-flex items-center gap-2 cursor-pointer">
//                 <input
//                   type="checkbox"
//                   checked={payAtRestaurant}
//                   onChange={(e) => setPayAtRestaurant(e.target.checked)}
//                   className="rounded text-orange-600 focus:ring-orange-500"
//                 />
//                 Pay at Counter / Table
//               </label>

//               <label className="inline-flex items-center gap-2 cursor-pointer">
//                 <input
//                   type="checkbox"
//                   checked={upi}
//                   onChange={(e) => setUpi(e.target.checked)}
//                   className="rounded text-orange-600 focus:ring-orange-500"
//                 />
//                 UPI / QR at Delivery
//               </label>
//             </div>
//           </div>
//         </div>

//         {errorMsg && <p className="text-xs font-semibold text-rose-600">{errorMsg}</p>}

//         <div className="flex items-center gap-3">
//           <button
//             type="submit"
//             disabled={saving}
//             className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-600 text-white text-sm font-semibold rounded-xl hover:bg-orange-700 disabled:opacity-50"
//           >
//             <Save className="h-4 w-4" />
//             {saving ? 'Saving...' : 'Save All Settings'}
//           </button>

//           {saved && (
//             <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
//               <CheckCircle2 className="h-4 w-4" /> Settings saved!
//             </span>
//           )}
//         </div>
//       </form>

//       {/* Morning & Evening Split Operating Hours */}
//       <OperatingHoursEditor />
//     </div>
//   );
// }

// // import React, { useEffect, useState } from 'react';
// // import { Save } from 'lucide-react';
// // import { supabase } from '../../lib/supabase';
// // import { useTenant } from '../../contexts/TenantContext';
// // import { RestaurantHour, RestaurantSettings } from '@menuorbit/shared';
// // import { OperatingHoursEditor } from '../../components/admin/OperatingHoursEditor';


// // const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// // export function RestaurantSettingsPage() {
// //   const { restaurant, settings, refreshTenant } = useTenant();
// //   const [form, setForm] = useState<RestaurantSettings | null>(null);
// //   const [hours, setHours] = useState<RestaurantHour[]>([]);
// //   const [saving, setSaving] = useState(false);
// //   const [savedMsg, setSavedMsg] = useState('');

// //   useEffect(() => {
// //     if (settings) setForm(settings);
// //   }, [settings]);

// //   useEffect(() => {
// //     if (!restaurant) return;
// //     supabase
// //       .from('restaurant_hours')
// //       .select('*')
// //       .eq('restaurant_id', restaurant.id)
// //       .order('day_of_week')
// //       .then(({ data }) => {
// //         if (data) setHours(data as RestaurantHour[]);
// //       });
// //   }, [restaurant?.id]);

// //   if (!restaurant || !form) return null;

// //   const updateHour = (dayOfWeek: number, patch: Partial<RestaurantHour>) => {
// //     setHours((prev) =>
// //       prev.map((h) => (h.day_of_week === dayOfWeek ? { ...h, ...patch } : h))
// //     );
// //   };

// //   const handleSaveAll = async (e: React.FormEvent) => {
// //     e.preventDefault();
// //     setSaving(true);
// //     setSavedMsg('');

// //     await supabase
// //       .from('restaurant_settings')
// //       .update({
// //         accepts_delivery: form.accepts_delivery,
// //         accepts_pickup: form.accepts_pickup,
// //         accepts_dine_in: form.accepts_dine_in,
// //         delivery_fee: Number(form.delivery_fee),
// //         free_delivery_above:
// //           form.free_delivery_above === null || String(form.free_delivery_above) === ''
// //             ? null
// //             : Number(form.free_delivery_above),
// //         packaging_fee: Number(form.packaging_fee),
// //         min_order_amount: Number(form.min_order_amount),
// //         avg_prep_time_mins: Number(form.avg_prep_time_mins),
// //         is_gst_registered: form.is_gst_registered,
// //         gstin: form.gstin,
// //         fssai_number: form.fssai_number,
// //         tax_percentage: Number(form.tax_percentage),
// //         payment_methods: form.payment_methods,
// //       })
// //       .eq('restaurant_id', restaurant.id);

// //     for (const h of hours) {
// //       await supabase
// //         .from('restaurant_hours')
// //         .update({
// //           open_time: h.open_time,
// //           close_time: h.close_time,
// //           is_closed: h.is_closed,
// //         })
// //         .eq('id', h.id);
// //     }

// //     await refreshTenant();
// //     setSaving(false);
// //     setSavedMsg('Operations, tax settings, and weekly hours saved!');
// //   };

// //   return (
// //     <form onSubmit={handleSaveAll} className="max-w-4xl space-y-6">
// //       <div>
// //         <h1 className="text-2xl font-bold text-slate-900">Operations, Tax & Operating Hours</h1>
// //         <p className="text-sm text-slate-500 mt-1">
// //           Configure order modes, delivery charges, GST/FSSAI compliance, and weekly timings.
// //         </p>
// //       </div>

// //       {/* Order Types & Fees */}
// //       <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-4">
// //         <h2 className="font-bold text-slate-900">Order Channels & Delivery Fees</h2>

// //         <div className="flex flex-wrap gap-6">
// //           <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
// //             <input
// //               type="checkbox"
// //               checked={form.accepts_delivery}
// //               onChange={(e) => setForm({ ...form, accepts_delivery: e.target.checked })}
// //             />
// //             Home Delivery
// //           </label>
// //           <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
// //             <input
// //               type="checkbox"
// //               checked={form.accepts_pickup}
// //               onChange={(e) => setForm({ ...form, accepts_pickup: e.target.checked })}
// //             />
// //             Self Pickup / Takeaway
// //           </label>
// //           <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
// //             <input
// //               type="checkbox"
// //               checked={form.accepts_dine_in}
// //               onChange={(e) => setForm({ ...form, accepts_dine_in: e.target.checked })}
// //             />
// //             QR Table Dine-In
// //           </label>
// //         </div>

// //         <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2">
// //           <div>
// //             <label className="block text-xs font-medium text-slate-700 mb-1">
// //               Min Order Amount (₹)
// //             </label>
// //             <input
// //               type="number"
// //               min={0}
// //               value={form.min_order_amount}
// //               onChange={(e) => setForm({ ...form, min_order_amount: Number(e.target.value) })}
// //               className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
// //             />
// //           </div>
// //           <div>
// //             <label className="block text-xs font-medium text-slate-700 mb-1">
// //               Delivery Fee (₹)
// //             </label>
// //             <input
// //               type="number"
// //               min={0}
// //               value={form.delivery_fee}
// //               onChange={(e) => setForm({ ...form, delivery_fee: Number(e.target.value) })}
// //               className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
// //             />
// //           </div>
// //           <div>
// //             <label className="block text-xs font-medium text-slate-700 mb-1">
// //               Free Delivery Above (₹)
// //             </label>
// //             <input
// //               type="number"
// //               min={0}
// //               placeholder="Optional"
// //               value={form.free_delivery_above ?? ''}
// //               onChange={(e) =>
// //                 setForm({
// //                   ...form,
// //                   free_delivery_above: e.target.value === '' ? null : Number(e.target.value),
// //                 })
// //               }
// //               className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
// //             />
// //           </div>
// //           <div>
// //             <label className="block text-xs font-medium text-slate-700 mb-1">
// //               Packaging Fee (₹)
// //             </label>
// //             <input
// //               type="number"
// //               min={0}
// //               value={form.packaging_fee}
// //               onChange={(e) => setForm({ ...form, packaging_fee: Number(e.target.value) })}
// //               className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
// //             />
// //           </div>
// //         </div>
// //       </div>

// //       {/* FSSAI, GST & Payment Methods */}
// //       <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-4">
// //         <h2 className="font-bold text-slate-900">FSSAI, GST & Payment Methods</h2>

// //         <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
// //           <div>
// //             <label className="block text-xs font-medium text-slate-700 mb-1">
// //               FSSAI License Number
// //             </label>
// //             <input
// //               maxLength={14}
// //               placeholder="14-digit FSSAI No."
// //               value={form.fssai_number || ''}
// //               onChange={(e) => setForm({ ...form, fssai_number: e.target.value })}
// //               className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
// //             />
// //           </div>
// //           <div>
// //             <label className="block text-xs font-medium text-slate-700 mb-1">
// //               GST Number (GSTIN)
// //             </label>
// //             <input
// //               maxLength={15}
// //               placeholder="e.g., 27AAAAA0000A1Z5"
// //               value={form.gstin || ''}
// //               onChange={(e) =>
// //                 setForm({
// //                   ...form,
// //                   gstin: e.target.value,
// //                   is_gst_registered: e.target.value.trim().length > 0,
// //                 })
// //               }
// //               className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
// //             />
// //           </div>
// //           <div>
// //             <label className="block text-xs font-medium text-slate-700 mb-1">
// //               GST / Tax Percentage (%)
// //             </label>
// //             <input
// //               type="number"
// //               min={0}
// //               max={28}
// //               step="0.5"
// //               value={form.tax_percentage}
// //               onChange={(e) => setForm({ ...form, tax_percentage: Number(e.target.value) })}
// //               className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
// //             />
// //           </div>
// //         </div>

// //         <div className="pt-2">
// //           <p className="text-xs font-medium text-slate-700 mb-2">Accepted Payment Methods</p>
// //           <div className="flex flex-wrap gap-6">
// //             <label className="flex items-center gap-2 text-sm text-slate-700">
// //               <input
// //                 type="checkbox"
// //                 checked={form.payment_methods.cod}
// //                 onChange={(e) =>
// //                   setForm({
// //                     ...form,
// //                     payment_methods: { ...form.payment_methods, cod: e.target.checked },
// //                   })
// //                 }
// //               />
// //               Cash on Delivery (COD)
// //             </label>
// //             <label className="flex items-center gap-2 text-sm text-slate-700">
// //               <input
// //                 type="checkbox"
// //                 checked={form.payment_methods.pay_at_restaurant}
// //                 onChange={(e) =>
// //                   setForm({
// //                     ...form,
// //                     payment_methods: {
// //                       ...form.payment_methods,
// //                       pay_at_restaurant: e.target.checked,
// //                     },
// //                   })
// //                 }
// //               />
// //               Pay at Counter / Table
// //             </label>
// //             <label className="flex items-center gap-2 text-sm text-slate-700">
// //               <input
// //                 type="checkbox"
// //                 checked={form.payment_methods.upi}
// //                 onChange={(e) =>
// //                   setForm({
// //                     ...form,
// //                     payment_methods: { ...form.payment_methods, upi: e.target.checked },
// //                   })
// //                 }
// //               />
// //               UPI / QR at Delivery
// //             </label>
// //           </div>
// //         </div>
// //       </div>

// //       {savedMsg && <p className="text-sm font-medium text-emerald-600">{savedMsg}</p>}

// //       <button
// //         type="submit"
// //         disabled={saving}
// //         className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-600 text-white text-sm font-semibold rounded-lg hover:bg-orange-700"
// //       >
// //         <Save className="h-4 w-4" />
// //         {saving ? 'Saving...' : 'Save All Settings'}
// //       </button>
      
// //     </form>
    
// //   );
// // }