/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { CheckCircle2 } from 'lucide-react';
import { AboutSection } from './components/AboutSection';
import { AccountModal } from './components/AccountModal';
import { ContactSection } from './components/ContactSection';
import { Footer } from './components/Footer';
import { HeroBooking, type HeroPrefillSignal } from './components/HeroBooking';
import { LegalModal } from './components/LegalModal';
import { LiveTripTrackerModal } from './components/LiveTripTrackerModal';
import { Navbar } from './components/Navbar';
import { PopularPlacesSection } from './components/PopularPlacesSection';
import { ReviewsAndFaqSection } from './components/ReviewsAndFaqSection';
import { RoutesSection } from './components/RoutesSection';
import { ServicesFleetSection } from './components/ServicesFleetSection';
import {
  getSavedUserSync,
  listBookingsSync,
  saveUserSync,
  updateBookingScheduleSync,
  updateBookingStatusSync,
} from './services/api';
import { resetTrackingState } from './services/trackingStorage';
import type {
  BookingRecord,
  FleetVehicle,
  PopularPlace,
  RouteItem,
  TripStatus,
  TripType,
} from './types/travel';

const ACTIVE_TRACKING_KEY = 'avighna_active_tracking_id_v1';
const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

function readSavedTrackingId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_TRACKING_KEY);
  } catch {
    return null;
  }
}

function saveTrackingId(bookingId: string | null): void {
  try {
    if (bookingId) {
      window.localStorage.setItem(ACTIVE_TRACKING_KEY, bookingId);
    } else {
      window.localStorage.removeItem(ACTIVE_TRACKING_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TripType>('one-way');
  const [prefillSignal, setPrefillSignal] = useState<HeroPrefillSignal | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(null);
  const [bookings, setBookings] = useState<BookingRecord[]>(() => listBookingsSync());
  const [signedInUser, setSignedInUser] = useState<string | null>(() => getSavedUserSync());
  const [toast, setToast] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [trackingBookingId, setTrackingBookingId] = useState<string | null>(() => {
    const savedId = readSavedTrackingId();
    if (!savedId) return null;
    const savedBookings = listBookingsSync();
    const match = savedBookings.find(
      (b) =>
        b.id === savedId &&
        (b.status === 'Driver Assigned' || b.status === 'On the Way')
    );
    return match ? match.id : null;
  });

  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  useEffect(() => {
    saveTrackingId(trackingBookingId);
  }, [trackingBookingId]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string) => {
    setToast(message);
  };

  const scrollToHero = () => {
    document.getElementById('home')?.scrollIntoView({ behavior: 'smooth' });
  };

  const openQuickBooking = (preselectedVehicleId?: string) => {
    setActiveTab('one-way');
    setPrefillSignal({
      version: Date.now(),
      tripType: 'one-way',
      preselectedVehicleId,
      autoSearch: true,
    });
    scrollToHero();
  };

  const handleBookRoute = (route: RouteItem) => {
    setActiveTab('one-way');
    setPrefillSignal({
      version: Date.now(),
      pickup: route.from,
      drop: route.to,
      tripType: 'one-way',
      autoSearch: true,
    });
    scrollToHero();
  };

  const handleBookPlace = (place: PopularPlace) => {
    setActiveTab('one-way');
    setPrefillSignal({
      version: Date.now(),
      pickup: place.fromCity,
      drop: place.name,
      tripType: 'one-way',
      autoSearch: true,
    });
    scrollToHero();
  };

  const handleSelectService = (tripType: TripType) => {
    setActiveTab(tripType);
    scrollToHero();
  };

  const handleSelectVehicle = (vehicle: FleetVehicle) => {
    openQuickBooking(vehicle.id);
  };

  const handleConfirmBooking = (booking: BookingRecord) => {
    setBookings((prev) => [booking, ...prev]);
    showToast(`Booking ${booking.id} saved to My Trips.`);
  };

  const handleModifyBooking = (
    bookingId: string,
    pickupDate: string,
    pickupTime: string
  ) => {
    const next = updateBookingScheduleSync(bookingId, pickupDate, pickupTime);
    setBookings(next);
    showToast(`Updated schedule for ${bookingId}.`);
  };

  const handleStatusChange = (bookingId: string, status: TripStatus) => {
    const next = updateBookingStatusSync(bookingId, status);
    setBookings(next);
    if (status === 'Driver Assigned' || status === 'On the Way') {
      setAccountOpen(false);
      setTrackingBookingId(bookingId);
      showToast(`${bookingId} is now ${status}. Opening live tracking.`);
    } else if (status === 'Cancelled' || status === 'Completed') {
      if (trackingBookingId === bookingId) {
        setTrackingBookingId(null);
      }
      if (status === 'Cancelled') {
        resetTrackingState(bookingId);
      }
      showToast(`${bookingId} status updated to ${status}.`);
    } else {
      showToast(`${bookingId} status updated to ${status}.`);
    }
  };

  const handleCancelBooking = (bookingId: string) => {
    handleStatusChange(bookingId, 'Cancelled');
    showToast(`Cancelled booking ${bookingId}.`);
  };

  const handleTrackTrip = (bookingId: string) => {
    setAccountOpen(false);
    setTrackingBookingId(bookingId);
  };

  const handleSignIn = (user: string) => {
    saveUserSync(user);
    setSignedInUser(user);
    showToast(`Signed in as ${user}.`);
  };

  const handleSignOut = () => {
    saveUserSync(null);
    setSignedInUser(null);
  };

  const trackingBooking = useMemo(
    () => bookings.find((b) => b.id === trackingBookingId) ?? null,
    [bookings, trackingBookingId]
  );

  const activeBookingCount = bookings.filter(
    (b) => b.status !== 'Cancelled' && b.status !== 'Completed'
  ).length;

  const content = (
    <div className="min-h-screen bg-[#f4f6f9] text-[#0f172a]">
      {quotaExceeded && (
        <div className="sticky top-0 z-50 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-900 shadow-sm md:text-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-amber-950 underline hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Navbar
        bookingCount={activeBookingCount}
        signedInUser={signedInUser}
        onBookNow={() => openQuickBooking()}
        onOpenAccount={() => setAccountOpen(true)}
      />

      <main>
        <HeroBooking
          activeTab={activeTab}
          prefillSignal={prefillSignal}
          onTabChange={setActiveTab}
          onBookingConfirmed={handleConfirmBooking}
          onStatusChange={handleStatusChange}
          onTrackTrip={handleTrackTrip}
        />
        <AboutSection onBookNow={() => openQuickBooking()} />
        <ServicesFleetSection
          onSelectService={handleSelectService}
          onSelectVehicle={handleSelectVehicle}
        />
        <PopularPlacesSection onBookPlace={handleBookPlace} />
        <RoutesSection onBookRoute={handleBookRoute} />
        <ReviewsAndFaqSection />
        <ContactSection />
      </main>

      <Footer
        onSelectService={handleSelectService}
        onBookRoute={handleBookRoute}
        onOpenLegal={(doc) => setLegalDoc(doc)}
      />

      <LiveTripTrackerModal
        booking={trackingBooking}
        onClose={() => setTrackingBookingId(null)}
        onStatusChange={handleStatusChange}
        onCancelBooking={handleCancelBooking}
      />

      <AccountModal
        isOpen={accountOpen}
        signedInUser={signedInUser}
        bookings={bookings}
        onClose={() => setAccountOpen(false)}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onModifyBooking={handleModifyBooking}
        onStatusChange={handleStatusChange}
        onCancelBooking={handleCancelBooking}
        onTrackTrip={handleTrackTrip}
      />

      <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />

      {/* Subtle toast feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-fade-up fixed bottom-5 left-1/2 z-[60] inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#0b1428] px-5 py-2.5 text-[13px] font-semibold text-white shadow-xl"
        >
          <CheckCircle2 className="h-4 w-4 text-[#facc15] shrink-0" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );

  if (!GOOGLE_MAPS_API_KEY) {
    return content;
  }

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      language="en"
      region="IN"
    >
      {content}
    </APIProvider>
  );
}
