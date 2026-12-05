import React, { useState } from 'react';
import { Upload, Save, MapPin, Leaf, Globe, Navigation } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useTenant } from '@/contexts/TenantContext';
import { slugify } from '@menuorbit/shared';

export function RestaurantProfilePage() {
  const { restaurant, settings, refreshTenant } = useTenant();

  const [form, setForm] = useState({
    name: restaurant?.name || '',
    slug: restaurant?.slug || '',
    description: restaurant?.description || '',
    cuisine_types: (restaurant?.cuisine_types || []).join(', '),
    phone: restaurant?.phone || '',
    whatsapp_phone: restaurant?.whatsapp_phone || '',
    email: restaurant?.email || '',
    address: restaurant?.address || '',
    city: restaurant?.city || '',
    state: restaurant?.state || '',
    pincode: restaurant?.pincode || '',
  });

  const [isPureVeg, setIsPureVeg] = useState(Boolean(restaurant?.is_pure_veg));
  const [isMarketplaceListed, setIsMarketplaceListed] = useState(
    restaurant?.is_marketplace_listed ?? true
  );
  const [latitude, setLatitude] = useState<string>(
    restaurant?.latitude != null ? String(restaurant.latitude) : ''
  );
  const [longitude, setLongitude] = useState<string>(
    restaurant?.longitude != null ? String(restaurant.longitude) : ''
  );
  const [maxRadiusKm, setMaxRadiusKm] = useState<string>(
    settings?.max_delivery_radius_km != null ? String(settings.max_delivery_radius_km) : '8'
  );
  const [locatingGps, setLocatingGps] = useState(false);

  const [uploading, setUploading] = useState<'logo' | 'cover' | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!restaurant) return null;

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      setMessage({ type: 'err', text: 'Geolocation is not supported by your browser.' });
      return;
    }
    setLocatingGps(true);
    setMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setLocatingGps(false);
        setMessage({
          type: 'ok',
          text: 'GPS coordinates captured! Click "Save Profile" at the bottom to apply.',
        });
      },
      (err) => {
        setLocatingGps(false);
        setMessage({ type: 'err', text: `GPS error: ${err.message}` });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logo' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(field);
    setMessage(null);

    const ext = file.name.split('.').pop();
    const filePath = `${restaurant.id}/${field}-${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('restaurant-assets')
      .upload(filePath, file, { upsert: true });

    if (uploadError) {
      setMessage({ type: 'err', text: uploadError.message });
      setUploading(null);
      return;
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from('restaurant-assets').getPublicUrl(filePath);

    const column = field === 'logo' ? 'logo_url' : 'cover_url';
    await supabase
      .from('restaurants')
      .update({ [column]: publicUrl })
      .eq('id', restaurant.id);

    await refreshTenant();
    setUploading(null);
    setMessage({ type: 'ok', text: `${field === 'logo' ? 'Logo' : 'Cover banner'} updated!` });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);

    const cuisinesArray = form.cuisine_types
      .split(',')
      .map((c: string) => c.trim())
      .filter(Boolean);

    const radiusNum = parseFloat(maxRadiusKm) || 8;

    const { error } = await supabase
      .from('restaurants')
      .update({
        name: form.name,
        slug: slugify(form.slug),
        description: form.description,
        cuisine_types: cuisinesArray,
        phone: form.phone,
        whatsapp_phone: form.whatsapp_phone,
        email: form.email,
        address: form.address,
        city: form.city,
        state: form.state,
        pincode: form.pincode.trim() || null,
        is_pure_veg: isPureVeg,
        is_marketplace_listed: isMarketplaceListed,
        latitude: latitude.trim() ? Number(latitude) : null,
        longitude: longitude.trim() ? Number(longitude) : null,
      })
      .eq('id', restaurant.id);

    const { error: settingsError } = await supabase
      .from('restaurant_settings')
      .upsert(
        {
          restaurant_id: restaurant.id,
          max_delivery_radius_km: radiusNum,
        },
        { onConflict: 'restaurant_id' }
      );

    setSaving(false);
    if (error || settingsError) {
      setMessage({
        type: 'err',
        text: error?.message || settingsError?.message || 'Failed to save profile.',
      });
    } else {
      await refreshTenant();
      setMessage({
        type: 'ok',
        text: `Restaurant profile & ${radiusNum} km delivery radius saved successfully.`,
      });
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Restaurant Profile & Branding</h1>
        <p className="text-sm text-slate-500 mt-1">
          Customize how your restaurant appears on your public ordering page, QR menus, and directory.
        </p>
      </div>

      {/* Branding Upload Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center gap-4">
          {restaurant.logo_url ? (
            <img
              src={restaurant.logo_url}
              alt="Logo"
              className="h-16 w-16 rounded-xl object-cover border border-slate-200"
            />
          ) : (
            <div className="h-16 w-16 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 font-bold text-xl">
              {restaurant.name.charAt(0)}
            </div>
          )}
          <div>
            <p className="text-sm font-semibold text-slate-900">Restaurant Logo</p>
            <p className="text-xs text-slate-500 mb-2">Square PNG/JPG, min 256×256px</p>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-lg cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              {uploading === 'logo' ? 'Uploading...' : 'Upload Logo'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploading !== null}
                onChange={(e) => handleImageUpload(e, 'logo')}
              />
            </label>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center gap-4">
          {restaurant.cover_url ? (
            <img
              src={restaurant.cover_url}
              alt="Cover"
              className="h-16 w-24 rounded-xl object-cover border border-slate-200"
            />
          ) : (
            <div className="h-16 w-24 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 text-xs">
              No Cover
            </div>
          )}
          <div>
            <p className="text-sm font-semibold text-slate-900">Storefront Cover</p>
            <p className="text-xs text-slate-500 mb-2">Wide banner 1200×400px</p>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-lg cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              {uploading === 'cover' ? 'Uploading...' : 'Upload Cover'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploading !== null}
                onChange={(e) => handleImageUpload(e, 'cover')}
              />
            </label>
          </div>
        </div>
      </div>

      {/* Details Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white p-6 rounded-xl border border-slate-200 space-y-4 shadow-xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Restaurant Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Storefront URL Slug
            </label>
            <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden text-sm">
              <span className="px-2.5 py-2 bg-slate-50 text-slate-400 border-r border-slate-300">
                /r/
              </span>
              <input
                required
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                className="w-full px-3 py-2 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Tagline / Bio</label>
          <textarea
            rows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Authentic Kolhapuri & North Indian cuisine made fresh to order."
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Cuisines (comma-separated)
          </label>
          <input
            value={form.cuisine_types}
            onChange={(e) => setForm({ ...form, cuisine_types: e.target.value })}
            placeholder="North Indian, Chinese, Fast Food, Biryani"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Phone</label>
            <input
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              WhatsApp Number
            </label>
            <input
              value={form.whatsapp_phone}
              onChange={(e) => setForm({ ...form, whatsapp_phone: e.target.value })}
              placeholder="With country code e.g. 9198..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Public Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Full Address</label>
          <input
            required
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">City</label>
            <input
              required
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">State</label>
            <input
              required
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">PIN Code</label>
            <input
              value={form.pincode}
              onChange={(e) => setForm({ ...form, pincode: e.target.value })}
              placeholder="416112"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
        </div>

        {/* Dietary & Public Directory Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <label className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              checked={isPureVeg}
              onChange={(e) => setIsPureVeg(e.target.checked)}
              className="rounded text-emerald-600 h-4 w-4"
            />
            <div className="flex items-start gap-2">
              <Leaf className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-slate-900">100% Pure Veg Kitchen</p>
                <p className="text-[11px] text-slate-500">
                  Displays Pure Veg badge & matches Pure Veg filter
                </p>
              </div>
            </div>
          </label>

          <label className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              checked={isMarketplaceListed}
              onChange={(e) => setIsMarketplaceListed(e.target.checked)}
              className="rounded text-orange-600 h-4 w-4"
            />
            <div className="flex items-start gap-2">
              <Globe className="h-4 w-4 text-orange-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-slate-900">Public Directory Listing</p>
                <p className="text-[11px] text-slate-500">
                  Show restaurant in Dronam public discovery
                </p>
              </div>
            </div>
          </label>
        </div>

        {/* GPS Coordinates & Delivery Radius */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-orange-600" />
                <p className="text-xs font-bold text-slate-800">
                  Store GPS Coordinates & Delivery Radius
                </p>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Customers beyond the max radius will be blocked from placing delivery orders.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDetectGps}
              disabled={locatingGps}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 disabled:opacity-50"
            >
              <Navigation className="h-3.5 w-3.5" />
              {locatingGps ? 'Detecting GPS...' : 'Use Current GPS Location'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Latitude</label>
              <input
                type="text"
                placeholder="16.705000"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Longitude</label>
              <input
                type="text"
                placeholder="74.243300"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Max Delivery Radius (km)
              </label>
              <input
                type="number"
                min="1"
                max="50"
                step="0.5"
                value={maxRadiusKm}
                onChange={(e) => setMaxRadiusKm(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono"
              />
            </div>
          </div>
        </div>

        {message && (
          <p
            className={`text-sm font-medium ${
              message.type === 'ok' ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {message.text}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-600 text-white text-sm font-semibold rounded-lg hover:bg-orange-700"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}