import { FLEET_PRICING } from '../config/fleetPricing';
import { CONTACT_INFO, FLEET, ROUTES } from '../data/travelData';
import type {
  BookingDraft,
  BookingRecord,
  CabSearchOption,
  FareBreakdown,
  FleetVehicle,
  HubCity,
  InquiryRecord,
  PassengerDetails,
  RouteItem,
  TravellerEntry,
  TripStatus,
} from '../types/travel';
import { buildCabSearchOptions, formatINR, isNightTimeSlot } from './fareEngine';

const BOOKINGS_STORAGE_KEY = 'avighna_db_bookings_v2';
const INQUIRIES_STORAGE_KEY = 'avighna_db_inquiries_v1';
const USER_STORAGE_KEY = 'avighna_db_user_v2';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

function generateBookingId(existing: BookingRecord[]): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const existingIds = new Set(existing.map((b) => b.id));
  let candidate = '';
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let suffix = '';
    for (let i = 0; i < 4; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    candidate = `AVT-2026-${suffix}`;
    if (!existingIds.has(candidate)) break;
  }
  return candidate;
}

function generateInquiryId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `AVT-INQ-2026-${num}`;
}

export async function fetchRoutes(params: {
  hub: HubCity | 'All';
  query?: string;
}): Promise<RouteItem[]> {
  await delay(180);
  const trimmedQuery = (params.query ?? '').trim().toLowerCase();

  return ROUTES.filter((route) => {
    const matchesHub = params.hub === 'All' || route.from === params.hub;
    if (!matchesHub) return false;
    if (!trimmedQuery) return true;
    return (
      route.from.toLowerCase().includes(trimmedQuery) ||
      route.to.toLowerCase().includes(trimmedQuery) ||
      route.label.toLowerCase().includes(trimmedQuery)
    );
  });
}

export async function searchAvailableCabs(draft: BookingDraft): Promise<CabSearchOption[]> {
  await delay(280);
  return buildCabSearchOptions(draft);
}

export function listBookingsSync(): BookingRecord[] {
  return readJson<BookingRecord[]>(BOOKINGS_STORAGE_KEY, []);
}

export function createBookingRecordSync(
  draft: BookingDraft,
  vehicle: FleetVehicle,
  fareBreakdown: FareBreakdown,
  passenger: PassengerDetails,
  passengerCount = 1,
  passengers?: TravellerEntry[]
): BookingRecord {
  const existing = listBookingsSync();
  const now = new Date().toISOString();

  const record: BookingRecord = {
    id: generateBookingId(existing),
    createdAt: now,
    updatedAt: now,
    status: 'Pending',
    tripType: draft.tripType,
    pickup: draft.pickup,
    drop: draft.tripType === 'local' ? draft.localPackage ?? draft.drop : draft.drop,
    pickupDate: draft.pickupDate,
    returnDate: draft.returnDate,
    pickupTime: draft.pickupTime,
    totalDays: fareBreakdown.totalDays,
    airportDirection: draft.airportDirection,
    flightNumber: draft.flightNumber?.trim() || undefined,
    localPackage: draft.localPackage,
    distanceKm: fareBreakdown.distanceKm,
    duration: draft.duration,
    passengerCount,
    passengers,
    vehicle: {
      id: vehicle.id,
      name: vehicle.name,
      models: vehicle.models,
      seats: vehicle.seats,
    },
    fareBreakdown,
    passenger,
  };

  const next = [record, ...existing];
  writeJson(BOOKINGS_STORAGE_KEY, next);
  return record;
}

export async function createBookingRecord(
  draft: BookingDraft,
  vehicle: FleetVehicle,
  fareBreakdown: FareBreakdown,
  passenger: PassengerDetails,
  passengerCount = 1,
  passengers?: TravellerEntry[]
): Promise<BookingRecord> {
  await delay(240);
  return createBookingRecordSync(
    draft,
    vehicle,
    fareBreakdown,
    passenger,
    passengerCount,
    passengers
  );
}

export function triggerWhatsAppNewTab(url: string): boolean {
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return true;
  } catch {
    return false;
  }
}

export function updateBookingScheduleSync(
  bookingId: string,
  pickupDate: string,
  pickupTime: string
): BookingRecord[] {
  const existing = listBookingsSync();
  const next = existing.map((item) => {
    if (item.id !== bookingId) return item;
    const fleetVehicle = FLEET.find((v) => v.id === item.vehicle.id);
    const isNightPickup = isNightTimeSlot(pickupTime);
    const nightCharge = isNightPickup
      ? fleetVehicle?.nightCharge ?? FLEET_PRICING.sedan.nightCharge
      : 0;
    const updatedFare: FareBreakdown = {
      ...item.fareBreakdown,
      isNightPickup,
      nightCharge,
      totalFare:
        item.fareBreakdown.baseFare + item.fareBreakdown.driverBatta + nightCharge,
    };
    return {
      ...item,
      pickupDate,
      pickupTime,
      fareBreakdown: updatedFare,
      updatedAt: new Date().toISOString(),
    };
  });
  writeJson(BOOKINGS_STORAGE_KEY, next);
  return next;
}

export function updateBookingStatusSync(
  bookingId: string,
  status: TripStatus
): BookingRecord[] {
  const existing = listBookingsSync();
  const next = existing.map((item) =>
    item.id === bookingId
      ? {
          ...item,
          status,
          updatedAt: new Date().toISOString(),
        }
      : item
  );
  writeJson(BOOKINGS_STORAGE_KEY, next);
  return next;
}

export function updateBookingRecordSync(updated: BookingRecord): BookingRecord[] {
  const existing = listBookingsSync();
  const exists = existing.some((item) => item.id === updated.id);
  const next = exists
    ? existing.map((item) => (item.id === updated.id ? updated : item))
    : [updated, ...existing];
  writeJson(BOOKINGS_STORAGE_KEY, next);
  return next;
}

export function listInquiriesSync(): InquiryRecord[] {
  return readJson<InquiryRecord[]>(INQUIRIES_STORAGE_KEY, []);
}

export async function createInquiryRecord(payload: {
  name: string;
  phone: string;
  routeNote?: string;
  message?: string;
}): Promise<InquiryRecord> {
  await delay(200);
  const existing = listInquiriesSync();
  const record: InquiryRecord = {
    id: generateInquiryId(),
    createdAt: new Date().toISOString(),
    name: payload.name.trim(),
    phone: payload.phone.trim(),
    routeNote: payload.routeNote?.trim() || undefined,
    message: payload.message?.trim() || undefined,
    status: 'Received',
  };
  writeJson(INQUIRIES_STORAGE_KEY, [record, ...existing]);
  return record;
}

export function getSavedUserSync(): string | null {
  try {
    return window.localStorage.getItem(USER_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveUserSync(user: string | null): void {
  try {
    if (user) {
      window.localStorage.setItem(USER_STORAGE_KEY, user);
    } else {
      window.localStorage.removeItem(USER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${CONTACT_INFO.phoneDigits}?text=${encodeURIComponent(message)}`;
}

export function buildBookingWhatsAppUrl(booking: BookingRecord): string {
  const passengers = booking.passengerCount ?? 1;
  const travellerLines = (booking.passengers ?? [])
    .map((p, idx) => {
      const parts = [
        p.name?.trim() || null,
        p.age?.trim() ? `Age ${p.age.trim()}` : null,
        p.phone?.trim() || null,
      ].filter(Boolean);
      return parts.length > 0 ? `Passenger ${idx + 1}: ${parts.join(', ')}` : null;
    })
    .filter(Boolean);

  const lines = [
    `Hello Avighna Travels, please confirm my taxi booking:`,
    `Booking ID: ${booking.id}`,
    `Trip Type: ${booking.tripType.replace('-', ' ').toUpperCase()}`,
    `Route: ${booking.pickup} -> ${booking.drop}`,
    `Est. Distance: ${booking.distanceKm} km (${booking.duration})`,
    `Pickup Date & Time: ${booking.pickupDate} at ${booking.pickupTime}`,
    booking.returnDate ? `Return Date: ${booking.returnDate} (${booking.totalDays} days)` : null,
    booking.flightNumber ? `Flight No: ${booking.flightNumber}` : null,
    `Passengers: ${passengers}`,
    `Vehicle: ${booking.vehicle.name} (${booking.vehicle.models})`,
    `Base Fare: ${formatINR(booking.fareBreakdown.baseFare)}`,
    booking.fareBreakdown.driverBatta > 0
      ? `Driver Batta: ${formatINR(booking.fareBreakdown.driverBatta)}`
      : null,
    booking.fareBreakdown.nightCharge > 0
      ? `Night Allowance: ${formatINR(booking.fareBreakdown.nightCharge)}`
      : null,
    `Estimated Total: ${formatINR(booking.fareBreakdown.totalFare)} (Tolls/permits at actuals)`,
    `Primary Contact: ${booking.passenger.name}${booking.passenger.age ? ` (Age ${booking.passenger.age})` : ''} (${booking.passenger.phone})`,
    ...(travellerLines.length > 1 ? travellerLines : []),
  ].filter(Boolean);

  return buildWhatsAppUrl(lines.join('\n'));
}

export function buildInquiryWhatsAppUrl(inquiry: InquiryRecord): string {
  const lines = [
    `Hello Avighna Travels, I submitted a callback inquiry:`,
    `Reference ID: ${inquiry.id}`,
    `Name: ${inquiry.name}`,
    `Phone: ${inquiry.phone}`,
    inquiry.routeNote ? `Route / Service: ${inquiry.routeNote}` : null,
    inquiry.message ? `Details: ${inquiry.message}` : null,
  ].filter(Boolean);

  return buildWhatsAppUrl(lines.join('\n'));
}
