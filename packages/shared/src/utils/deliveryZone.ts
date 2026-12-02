export interface DeliveryZoneConfig {
  restaurantLat?: number | null;
  restaurantLng?: number | null;
  maxRadiusKm?: number | null;
  serviceablePincodes?: string[] | null;
  excludedAreas?: string[] | null;
}

export interface CustomerDeliveryLocation {
  lat?: number | null;
  lng?: number | null;
  pincode?: string | null;
  addressText?: string | null;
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

export function checkDeliveryEligibility(
  zone: DeliveryZoneConfig,
  customer: CustomerDeliveryLocation
): { allowed: boolean; reason?: string; distanceKm?: number } {
  const addrLower = (customer.addressText || '').toLowerCase();
  const custPin = (customer.pincode || '').trim();

  // 1. Check Excluded Areas / Localities first
  const excluded = (zone.excludedAreas || []).map((a) => a.trim().toLowerCase()).filter(Boolean);
  for (const blocked of excluded) {
    if (addrLower.includes(blocked) || (custPin && custPin.toLowerCase() === blocked)) {
      return {
        allowed: false,
        reason: `Sorry, this restaurant does not deliver to "${blocked}".`,
      };
    }
  }

  // 2. Check Allowed Pincodes / Areas (if restaurant configured a whitelist)
  const allowedList = (zone.serviceablePincodes || [])
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);

  if (allowedList.length > 0) {
    const matchesPin = custPin && allowedList.includes(custPin.toLowerCase());
    const matchesArea = allowedList.some((area) => addrLower.includes(area));
    if (!matchesPin && !matchesArea) {
      return {
        allowed: false,
        reason: `Delivery is only available in: ${(zone.serviceablePincodes || []).join(', ')}.`,
      };
    }
  }

  // 3. Check GPS Distance Radius (if both restaurant & customer GPS exist)
  if (
    zone.restaurantLat != null &&
    zone.restaurantLng != null &&
    customer.lat != null &&
    customer.lng != null &&
    zone.maxRadiusKm != null &&
    zone.maxRadiusKm > 0
  ) {
    const dist = haversineKm(zone.restaurantLat, zone.restaurantLng, customer.lat, customer.lng);
    if (dist > Number(zone.maxRadiusKm)) {
      return {
        allowed: false,
        distanceKm: dist,
        reason: `Your address is ${dist.toFixed(1)} km away (max delivery radius is ${zone.maxRadiusKm} km).`,
      };
    }
    return { allowed: true, distanceKm: dist };
  }

  return { allowed: true };
}