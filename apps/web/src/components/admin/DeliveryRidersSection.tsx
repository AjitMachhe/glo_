import React, { useEffect, useState } from 'react';
import { Bike, Plus, Trash2 } from 'lucide-react';
import { DeliveryRider } from '@menuorbit/shared';
import { supabase } from '../../lib/supabase';
import { useTenant } from '../../contexts/TenantContext';

export function DeliveryRidersSection() {
  const { restaurant } = useTenant();
  const [riders, setRiders] = useState<DeliveryRider[]>([]);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [saving, setSaving] = useState(false);

  const loadRiders = async () => {
    if (!restaurant) return;
    const { data } = await supabase
      .from('delivery_riders')
      .select('*')
      .eq('restaurant_id', restaurant.id)
      .order('created_at', { ascending: false });
    if (data) setRiders(data);
  };

  useEffect(() => {
    loadRiders();
  }, [restaurant?.id]);

  if (!restaurant) return null;

  const handleAddRider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim()) return;
    setSaving(true);
    await supabase.from('delivery_riders').insert({
      restaurant_id: restaurant.id,
      full_name: fullName.trim(),
      phone: phone.trim(),
      vehicle_number: vehicleNumber.trim().toUpperCase() || null,
      is_active: true,
    });
    setFullName('');
    setPhone('');
    setVehicleNumber('');
    setSaving(false);
    loadRiders();
  };

  const toggleActive = async (rider: DeliveryRider) => {
    await supabase
      .from('delivery_riders')
      .update({ is_active: !rider.is_active })
      .eq('id', rider.id);
    loadRiders();
  };

  const deleteRider = async (id: string) => {
    await supabase.from('delivery_riders').delete().eq('id', id);
    loadRiders();
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-5 mt-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Bike className="h-4 w-4 text-orange-600" />
            Delivery Riders
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Riders log in at <code className="bg-slate-100 px-1.5 py-0.5 rounded font-semibold">/rider</code> using their mobile number and 4-digit PIN.
          </p>
        </div>
      </div>

      <form onSubmit={handleAddRider} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <input
          type="text"
          required
          placeholder="Rider Full Name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
        />
        <input
          type="tel"
          required
          placeholder="Mobile Number (e.g. 9876543210)"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
        />
        <input
          type="text"
          placeholder="Vehicle No. (Optional)"
          value={vehicleNumber}
          onChange={(e) => setVehicleNumber(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm uppercase"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-orange-600 text-white text-xs font-bold rounded-lg hover:bg-orange-700 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          {saving ? 'Adding...' : 'Add Rider'}
        </button>
      </form>

      {riders.length === 0 ? (
        <p className="text-xs text-slate-400">No delivery riders added yet.</p>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {riders.map((r) => (
            <div key={r.id} className="p-3.5 flex items-center justify-between gap-3 text-sm">
              <div>
                <p className="font-bold text-slate-900">
                  {r.full_name}{' '}
                  {r.vehicle_number && (
                    <span className="text-xs font-normal text-slate-500">({r.vehicle_number})</span>
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  {r.phone} · Login PIN:{' '}
                  <strong className="text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded">
                    {r.access_pin || '—'}
                  </strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleActive(r)}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                    r.is_active
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {r.is_active ? 'On Duty' : 'Off Duty'}
                </button>
                <button
                  type="button"
                  onClick={() => deleteRider(r.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
} 