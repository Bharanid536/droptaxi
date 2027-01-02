import type { FleetPricingConfig, FleetVehicleId } from '../types/travel';

/**
 * Centralized pricing configuration for every Avighna Travels vehicle class.
 * Update rates here once to reflect changes across Our Fleet, the live fare
 * estimator, inline search results, My Trips recalculations, and WhatsApp
 * dispatch messages.
 */
export const FLEET_PRICING: Record<FleetVehicleId, FleetPricingConfig> = {
  sedan: {
    oneWayPerKm: 13,
    roundTripPerKm: 12,
    driverBattaPerDay: 400,
    nightCharge: 250,
    localBase4Hr: 1299,
  },
  ertiga: {
    oneWayPerKm: 18,
    roundTripPerKm: 16,
    driverBattaPerDay: 450,
    nightCharge: 300,
    localBase4Hr: 1799,
  },
  innova: {
    oneWayPerKm: 22,
    roundTripPerKm: 20,
    driverBattaPerDay: 500,
    nightCharge: 350,
    localBase4Hr: 2299,
  },
  tempo: {
    oneWayPerKm: 28,
    roundTripPerKm: 25,
    driverBattaPerDay: 600,
    nightCharge: 500,
    localBase4Hr: 3499,
  },
};

export function getVehiclePricing(vehicleId: FleetVehicleId): FleetPricingConfig {
  return FLEET_PRICING[vehicleId];
}
