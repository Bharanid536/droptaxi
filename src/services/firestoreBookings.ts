import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  BookingRecord,
  FareBreakdown,
  TravellerEntry,
  TripStatus,
} from '../types/travel';
import { db, handleFirestoreError, OperationType } from './firebase';

const BOOKINGS_COLLECTION = 'bookings';
const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

// Blueprint boundary constraints synchronized with firebase-blueprint.json & firestore.rules
const MAX_LEN = {
  id: 64,
  ownerId: 128,
  email: 254,
  pickup: 200,
  drop: 200,
  date: 30,
  time: 30,
  flightNumber: 40,
  localPackage: 100,
  duration: 80,
  passengersSummary: 1200,
  vehicleId: 40,
  vehicleName: 80,
  vehicleModels: 160,
  note: 300,
  passengerName: 120,
  phone: 25,
  address: 250,
  age: 3,
  emailMessageId: 128,
} as const;

function clamp(value: string, max: number): string {
  return value.trim().slice(0, max);
}

function buildPassengersSummary(travellers?: TravellerEntry[]): string | undefined {
  if (!travellers || travellers.length <= 1) return undefined;
  const lines = travellers
    .slice(1)
    .map((p, idx) => {
      const parts = [
        p.name?.trim() || null,
        p.age?.trim() ? `Age ${p.age.trim()}` : null,
        p.phone?.trim() || null,
      ].filter(Boolean);
      return parts.length > 0 ? `Passenger ${idx + 2}: ${parts.join(', ')}` : null;
    })
    .filter(Boolean);
  if (lines.length === 0) return undefined;
  return clamp(lines.join(' | '), MAX_LEN.passengersSummary);
}

function sanitizeFareBreakdown(fare: FareBreakdown): FareBreakdown {
  const baseFare = Math.max(0, Math.round(fare.baseFare));
  const driverBatta = Math.max(0, Math.round(fare.driverBatta));
  const nightCharge = Math.max(0, Math.round(fare.nightCharge));
  return {
    ratePerKm: fare.ratePerKm === null ? null : Math.max(0, Number(fare.ratePerKm)),
    distanceKm: Math.max(0, Number(fare.distanceKm)),
    totalDays: Math.max(1, Math.min(365, Math.round(fare.totalDays))),
    baseFare,
    driverBatta,
    nightCharge,
    isNightPickup: Boolean(fare.isNightPickup),
    totalFare: baseFare + driverBatta + nightCharge,
    note: clamp(fare.note || '', MAX_LEN.note),
  };
}

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export async function saveBookingToFirestore(
  booking: BookingRecord,
  user: User,
  emailStatus: 'pending' | 'sent' | 'failed' | 'skipped' = 'pending',
  emailRecipient?: string
): Promise<BookingRecord> {
  if (!user.email || !user.emailVerified) {
    throw new Error('A verified Google email address is required to store bookings.');
  }
  const safeId = clamp(booking.id, MAX_LEN.id);
  if (!ID_PATTERN.test(safeId)) {
    throw new Error('Invalid booking reference ID format.');
  }

  const passengerPayload: Record<string, string> = {
    name: clamp(booking.passenger.name, MAX_LEN.passengerName),
    phone: clamp(booking.passenger.phone, MAX_LEN.phone),
    pickupAddress: clamp(booking.passenger.pickupAddress || booking.pickup, MAX_LEN.address),
  };
  const ageVal = booking.passenger.age?.trim();
  if (ageVal && ageVal.length <= MAX_LEN.age) {
    passengerPayload.age = ageVal;
  }
  const emailVal = booking.passenger.email?.trim();
  if (emailVal && emailVal.length >= 3 && emailVal.length <= MAX_LEN.email) {
    passengerPayload.email = emailVal;
  }

  const docData: Record<string, unknown> = {
    id: safeId,
    ownerId: clamp(user.uid, MAX_LEN.ownerId),
    ownerEmail: clamp(user.email, MAX_LEN.email),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    status: 'Pending',
    tripType: booking.tripType,
    pickup: clamp(booking.pickup, MAX_LEN.pickup),
    drop: clamp(booking.drop, MAX_LEN.drop),
    pickupDate: clamp(booking.pickupDate, MAX_LEN.date),
    pickupTime: clamp(booking.pickupTime, MAX_LEN.time),
    totalDays: Math.max(1, Math.min(365, Math.round(booking.totalDays))),
    distanceKm: Math.max(0, Number(booking.distanceKm)),
    duration: clamp(booking.duration, MAX_LEN.duration),
    passengerCount: Math.max(1, Math.min(20, Math.round(booking.passengerCount))),
    vehicle: {
      id: clamp(booking.vehicle.id, MAX_LEN.vehicleId),
      name: clamp(booking.vehicle.name, MAX_LEN.vehicleName),
      models: clamp(booking.vehicle.models, MAX_LEN.vehicleModels),
      seats: Math.max(1, Math.min(30, Math.round(booking.vehicle.seats))),
    },
    fareBreakdown: sanitizeFareBreakdown(booking.fareBreakdown),
    passenger: passengerPayload,
    emailStatus,
  };

  if (booking.returnDate?.trim()) {
    docData.returnDate = clamp(booking.returnDate, MAX_LEN.date);
  }
  if (booking.airportDirection) {
    docData.airportDirection = booking.airportDirection;
  }
  if (booking.flightNumber?.trim()) {
    docData.flightNumber = clamp(booking.flightNumber, MAX_LEN.flightNumber);
  }
  if (booking.localPackage?.trim()) {
    docData.localPackage = clamp(booking.localPackage, MAX_LEN.localPackage);
  }
  const summary = buildPassengersSummary(booking.passengers);
  if (summary) {
    docData.passengersSummary = summary;
  }
  const safeRecipient = emailRecipient?.trim();
  if (safeRecipient && safeRecipient.length >= 3 && safeRecipient.length <= MAX_LEN.email) {
    docData.emailRecipient = safeRecipient;
  }

  const docPath = `${BOOKINGS_COLLECTION}/${safeId}`;
  try {
    await setDoc(doc(db, BOOKINGS_COLLECTION, safeId), docData);
    return {
      ...booking,
      ownerId: user.uid,
      ownerEmail: user.email,
      syncedToCloud: true,
      emailStatus,
      emailRecipient: safeRecipient || undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateBookingEmailStatusInFirestore(
  bookingId: string,
  emailStatus: 'pending' | 'sent' | 'failed' | 'skipped',
  options?: { emailRecipient?: string; emailMessageId?: string }
): Promise<void> {
  const payload: Record<string, unknown> = {
    emailStatus,
    updatedAt: serverTimestamp(),
  };
  if (options?.emailRecipient && options.emailRecipient.trim().length >= 3) {
    payload.emailRecipient = clamp(options.emailRecipient, MAX_LEN.email);
  }
  if (options?.emailMessageId && options.emailMessageId.trim().length >= 1) {
    payload.emailMessageId = clamp(options.emailMessageId, MAX_LEN.emailMessageId);
  }
  const docPath = `${BOOKINGS_COLLECTION}/${bookingId}`;
  try {
    await updateDoc(doc(db, BOOKINGS_COLLECTION, bookingId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function updateBookingScheduleInFirestore(
  bookingId: string,
  pickupDate: string,
  pickupTime: string,
  fareBreakdown: FareBreakdown
): Promise<void> {
  const docPath = `${BOOKINGS_COLLECTION}/${bookingId}`;
  try {
    await updateDoc(doc(db, BOOKINGS_COLLECTION, bookingId), {
      pickupDate: clamp(pickupDate, MAX_LEN.date),
      pickupTime: clamp(pickupTime, MAX_LEN.time),
      fareBreakdown: sanitizeFareBreakdown(fareBreakdown),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function updateBookingStatusInFirestore(
  bookingId: string,
  status: TripStatus
): Promise<void> {
  const docPath = `${BOOKINGS_COLLECTION}/${bookingId}`;
  try {
    await updateDoc(doc(db, BOOKINGS_COLLECTION, bookingId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function listUserBookingsFromFirestore(uid: string): Promise<BookingRecord[]> {
  try {
    const q = query(
      collection(db, BOOKINGS_COLLECTION),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snapshot = await getDocs(q);
    const records: BookingRecord[] = snapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: String(data.id ?? docSnap.id),
        ownerId: String(data.ownerId ?? uid),
        ownerEmail: data.ownerEmail ? String(data.ownerEmail) : undefined,
        syncedToCloud: true,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
        status: data.status as TripStatus,
        tripType: data.tripType as BookingRecord['tripType'],
        pickup: String(data.pickup ?? ''),
        drop: String(data.drop ?? ''),
        pickupDate: String(data.pickupDate ?? ''),
        returnDate: data.returnDate ? String(data.returnDate) : undefined,
        pickupTime: String(data.pickupTime ?? ''),
        totalDays: Number(data.totalDays ?? 1),
        airportDirection: data.airportDirection as BookingRecord['airportDirection'],
        flightNumber: data.flightNumber ? String(data.flightNumber) : undefined,
        localPackage: data.localPackage ? String(data.localPackage) : undefined,
        distanceKm: Number(data.distanceKm ?? 0),
        duration: String(data.duration ?? ''),
        passengerCount: Number(data.passengerCount ?? 1),
        vehicle: data.vehicle as BookingRecord['vehicle'],
        fareBreakdown: data.fareBreakdown as FareBreakdown,
        passenger: data.passenger as BookingRecord['passenger'],
        emailStatus: data.emailStatus as BookingRecord['emailStatus'],
        emailRecipient: data.emailRecipient ? String(data.emailRecipient) : undefined,
        emailMessageId: data.emailMessageId ? String(data.emailMessageId) : undefined,
      };
    });

    return records.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, BOOKINGS_COLLECTION);
  }
}
