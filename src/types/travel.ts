export type TripType = 'one-way' | 'round-trip' | 'airport' | 'local';

export type HubCity = 'Chennai' | 'Bangalore' | 'Coimbatore' | 'Madurai';

export type RouteTheme = 'highway' | 'coast' | 'hill';

export type TripStatus =
  | 'Pending'
  | 'Driver Assigned'
  | 'On the Way'
  | 'Completed'
  | 'Cancelled';

export const TRIP_STATUS_STEPS: Exclude<TripStatus, 'Cancelled'>[] = [
  'Pending',
  'Driver Assigned',
  'On the Way',
  'Completed',
];

export interface RouteItem {
  id: string;
  from: HubCity;
  to: string;
  label: string;
  duration: string;
  distanceKm: number;
  baseFare: number;
  theme: RouteTheme;
  image: string;
  originImage: string;
  destinationImage: string;
}

export type FleetVehicleId = 'sedan' | 'ertiga' | 'innova' | 'tempo';

export interface FleetPricingConfig {
  oneWayPerKm: number;
  roundTripPerKm: number;
  driverBattaPerDay: number;
  nightCharge: number;
  localBase4Hr: number;
}

export interface FleetVehicle extends FleetPricingConfig {
  id: FleetVehicleId;
  name: string;
  category: string;
  models: string;
  seats: number;
  bags: number;
  ac: boolean;
  bestFor: string;
  image: string;
}

export interface AirportTerminalOption {
  id: string;
  city: HubCity;
  airportName: string;
  code: string;
  terminal: string;
  label: string;
  defaultDistanceKm: number;
  defaultDuration: string;
}

export interface LocalPackageOption {
  id: string;
  label: string;
  hours: number;
  distanceKm: number;
  multiplier: number;
}

export interface ServiceItem {
  id: string;
  number: string;
  title: string;
  tripType: TripType;
  summary: string;
  highlights: string[];
  actionLabel: string;
  featured?: boolean;
}

export interface PopularPlace {
  id: string;
  name: string;
  state: string;
  fromCity: HubCity;
  distanceKm: number;
  duration: string;
  bestSeason: string;
  startingFare: number;
  tagline: string;
  theme: RouteTheme;
  image: string;
}

export interface TestimonialItem {
  id: string;
  name: string;
  role: string;
  route: string;
  quote: string;
  rating: number;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface FareBreakdown {
  ratePerKm: number | null;
  distanceKm: number;
  totalDays: number;
  baseFare: number;
  driverBatta: number;
  nightCharge: number;
  isNightPickup: boolean;
  totalFare: number;
  note: string;
}

export interface CabSearchOption {
  vehicle: FleetVehicle;
  fare: FareBreakdown;
}

export interface BookingDraft {
  tripType: TripType;
  pickup: string;
  drop: string;
  pickupDate: string;
  returnDate?: string;
  pickupTime: string;
  airportDirection?: 'to-airport' | 'from-airport';
  airportCode?: string;
  flightNumber?: string;
  localPackageId?: string;
  localPackage?: string;
  distanceKm: number;
  oneWayDistanceKm?: number;
  duration: string;
  totalDays: number;
  baseFare?: number;
  passengerCount?: number;
  preselectedVehicleId?: string;
}

export interface TravellerEntry {
  name: string;
  age?: string;
  phone?: string;
}

export interface PassengerDetails {
  name: string;
  phone: string;
  age?: string;
  email?: string;
  pickupAddress: string;
}

export interface BookingRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: TripStatus;
  tripType: TripType;
  pickup: string;
  drop: string;
  pickupDate: string;
  returnDate?: string;
  pickupTime: string;
  totalDays: number;
  airportDirection?: 'to-airport' | 'from-airport';
  flightNumber?: string;
  localPackage?: string;
  distanceKm: number;
  duration: string;
  passengerCount: number;
  passengers?: TravellerEntry[];
  vehicle: {
    id: string;
    name: string;
    models: string;
    seats: number;
  };
  fareBreakdown: FareBreakdown;
  passenger: PassengerDetails;
  ownerId?: string;
  ownerEmail?: string;
  syncedToCloud?: boolean;
  emailStatus?: 'pending' | 'sent' | 'failed' | 'skipped';
  emailRecipient?: string;
  emailMessageId?: string;
  emailError?: string;
}

export interface InquiryRecord {
  id: string;
  createdAt: string;
  name: string;
  phone: string;
  routeNote?: string;
  message?: string;
  status: 'Received';
}
