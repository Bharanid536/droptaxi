import {
  AIRPORT_TERMINALS,
  FLEET,
  LOCAL_PACKAGES,
  ROUTES,
} from '../data/travelData';
import type {
  BookingDraft,
  CabSearchOption,
  FareBreakdown,
  FleetVehicle,
  TripType,
} from '../types/travel';

export const HOUR_OPTIONS: string[] = Array.from({ length: 12 }, (_, idx) =>
  String(idx + 1).padStart(2, '0')
);

export const MINUTE_OPTIONS: string[] = Array.from({ length: 12 }, (_, idx) =>
  String(idx * 5).padStart(2, '0')
);

export type TimePeriod = 'AM' | 'PM';

export interface ParsedPickupTime {
  hour: string;
  minute: string;
  period: TimePeriod;
}

export function parsePickupTime(timeLabel: string): ParsedPickupTime {
  const match = timeLabel.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) {
    return { hour: '09', minute: '00', period: 'AM' };
  }
  const rawHour = Math.min(12, Math.max(1, Number(match[1])));
  const rawMin = Math.min(55, Math.max(0, Math.round(Number(match[2]) / 5) * 5));
  const period: TimePeriod = match[3].toUpperCase() === 'PM' ? 'PM' : 'AM';
  return {
    hour: String(rawHour).padStart(2, '0'),
    minute: String(rawMin).padStart(2, '0'),
    period,
  };
}

export function formatPickupTime(parts: ParsedPickupTime): string {
  return `${parts.hour}:${parts.minute} ${parts.period}`;
}

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function isNightTimeSlot(timeLabel: string): boolean {
  const { hour, minute, period } = parsePickupTime(timeLabel);
  let hour24 = Number(hour);
  if (period === 'AM' && hour24 === 12) hour24 = 0;
  if (period === 'PM' && hour24 !== 12) hour24 += 12;
  const totalMinutes = hour24 * 60 + Number(minute);
  // Night charge applies for pickups from 10:00 PM (1320) through 05:00 AM (300)
  return totalMinutes >= 22 * 60 || totalMinutes <= 5 * 60;
}

export function calculateTotalDays(pickupDate: string, returnDate?: string): number {
  if (!returnDate) return 1;
  const start = new Date(`${pickupDate}T00:00:00`);
  const end = new Date(`${returnDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return 1;
  }
  const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays + 1);
}

export function formatDurationFromKm(km: number): string {
  const totalMinutes = Math.round((km / 56) * 60);
  const hours = Math.max(1, Math.floor(totalMinutes / 60));
  const mins = totalMinutes % 60;
  const roundedMins = Math.round(mins / 5) * 5;
  if (roundedMins === 60) {
    return `${hours + 1} hrs 00 mins`;
  }
  return `${hours} hrs ${roundedMins.toString().padStart(2, '0')} mins`;
}

export function estimateRouteMetrics(
  pickup: string,
  drop: string,
  tripType: TripType,
  localPackageId = '8-80'
): { oneWayDistanceKm: number; distanceKm: number; duration: string; knownSedanOneWayFare?: number } {
  if (tripType === 'local') {
    const pkg = LOCAL_PACKAGES.find((p) => p.id === localPackageId) ?? LOCAL_PACKAGES[1];
    return {
      oneWayDistanceKm: pkg.distanceKm,
      distanceKm: pkg.distanceKm,
      duration: `${pkg.hours} hrs package`,
    };
  }

  if (tripType === 'airport') {
    const terminal = AIRPORT_TERMINALS.find(
      (t) =>
        t.label.toLowerCase() === pickup.trim().toLowerCase() ||
        t.label.toLowerCase() === drop.trim().toLowerCase()
    );
    const km = terminal?.defaultDistanceKm ?? 36;
    return {
      oneWayDistanceKm: km,
      distanceKm: km,
      duration: terminal?.defaultDuration ?? '55 mins',
    };
  }

  const p = pickup.trim().toLowerCase();
  const d = drop.trim().toLowerCase();

  const exact = ROUTES.find(
    (r) => r.from.toLowerCase() === p && r.to.toLowerCase() === d
  );
  if (exact) {
    return {
      oneWayDistanceKm: exact.distanceKm,
      distanceKm: tripType === 'round-trip' ? exact.distanceKm * 2 : exact.distanceKm,
      duration: exact.duration,
      knownSedanOneWayFare: exact.baseFare,
    };
  }

  const reverse = ROUTES.find(
    (r) => r.to.toLowerCase() === p && r.from.toLowerCase() === d
  );
  if (reverse) {
    return {
      oneWayDistanceKm: reverse.distanceKm,
      distanceKm: tripType === 'round-trip' ? reverse.distanceKm * 2 : reverse.distanceKm,
      duration: reverse.duration,
      knownSedanOneWayFare: reverse.baseFare,
    };
  }

  const hash = `${p}-${d}`
    .split('')
    .reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 1), 0);
  const oneWayKm = 115 + (hash % 320);

  return {
    oneWayDistanceKm: oneWayKm,
    distanceKm: tripType === 'round-trip' ? oneWayKm * 2 : oneWayKm,
    duration: formatDurationFromKm(oneWayKm),
  };
}

export function calculateFareBreakdown(
  draft: Pick<
    BookingDraft,
    | 'tripType'
    | 'pickup'
    | 'drop'
    | 'pickupDate'
    | 'returnDate'
    | 'pickupTime'
    | 'distanceKm'
    | 'oneWayDistanceKm'
    | 'localPackageId'
    | 'localPackage'
  >,
  vehicle: FleetVehicle
): FareBreakdown {
  const isNightPickup = isNightTimeSlot(draft.pickupTime);
  const nightCharge = isNightPickup ? vehicle.nightCharge : 0;
  const note = 'Tolls, parking & interstate permits at actuals';

  if (draft.tripType === 'local') {
    const pkg =
      LOCAL_PACKAGES.find(
        (p) => p.id === draft.localPackageId || p.label === draft.localPackage
      ) ?? LOCAL_PACKAGES[1];
    const baseFare = Math.round(vehicle.localBase4Hr * pkg.multiplier);
    return {
      ratePerKm: null,
      distanceKm: pkg.distanceKm,
      totalDays: 1,
      baseFare,
      driverBatta: 0,
      nightCharge,
      isNightPickup,
      totalFare: baseFare + nightCharge,
      note: `Extra km billed at ${formatINR(vehicle.oneWayPerKm)}/km · ${note}`,
    };
  }

  if (draft.tripType === 'airport') {
    const km = Math.max(25, draft.distanceKm || 36);
    const baseFare = Math.max(
      Math.round(vehicle.localBase4Hr * 0.72),
      Math.round(km * vehicle.oneWayPerKm) + 320
    );
    return {
      ratePerKm: vehicle.oneWayPerKm,
      distanceKm: km,
      totalDays: 1,
      baseFare,
      driverBatta: 0,
      nightCharge,
      isNightPickup,
      totalFare: baseFare + nightCharge,
      note: `Includes terminal pickup tracking · ${note}`,
    };
  }

  if (draft.tripType === 'round-trip') {
    const totalDays = calculateTotalDays(draft.pickupDate, draft.returnDate);
    const oneWayKm = draft.oneWayDistanceKm ?? Math.round(draft.distanceKm / 2);
    // Minimum billable round-trip km convention: 250 km/day
    const roundTripKm = Math.max(oneWayKm * 2, totalDays * 250);
    const baseFare = roundTripKm * vehicle.roundTripPerKm;
    const driverBatta = totalDays * vehicle.driverBattaPerDay;
    return {
      ratePerKm: vehicle.roundTripPerKm,
      distanceKm: roundTripKm,
      totalDays,
      baseFare,
      driverBatta,
      nightCharge,
      isNightPickup,
      totalFare: baseFare + driverBatta + nightCharge,
      note: `Lower round-trip rate (${formatINR(vehicle.roundTripPerKm)}/km) · ${note}`,
    };
  }

  // One-way intercity drop (zero return fare)
  const km = draft.oneWayDistanceKm ?? draft.distanceKm;
  const matchedRoute = ROUTES.find(
    (r) =>
      (r.from.toLowerCase() === draft.pickup.trim().toLowerCase() &&
        r.to.toLowerCase() === draft.drop.trim().toLowerCase()) ||
      (r.to.toLowerCase() === draft.pickup.trim().toLowerCase() &&
        r.from.toLowerCase() === draft.drop.trim().toLowerCase())
  );

  // Use exact published fleet base rate per km; honor published sedan floor when distance matches catalog route
  const computedBase = km * vehicle.oneWayPerKm;
  const isDefaultRouteDistance = matchedRoute && km === matchedRoute.distanceKm;
  const finalBase =
    isDefaultRouteDistance && vehicle.id === 'sedan'
      ? matchedRoute.baseFare
      : Math.round(computedBase);

  return {
    ratePerKm: vehicle.oneWayPerKm,
    distanceKm: km,
    totalDays: 1,
    baseFare: finalBase,
    driverBatta: 0,
    nightCharge,
    isNightPickup,
    totalFare: finalBase + nightCharge,
    note: `Zero return fare · ${note}`,
  };
}

export function buildCabSearchOptions(draft: BookingDraft): CabSearchOption[] {
  return FLEET.map((vehicle) => ({
    vehicle,
    fare: calculateFareBreakdown(draft, vehicle),
  }));
}

export function validateIndianPhone(input: string): { valid: boolean; normalized: string } {
  let digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  const valid = /^[6-9]\d{9}$/.test(digits);
  return {
    valid,
    normalized: valid ? `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` : input.trim(),
  };
}
