import { CONTACT_INFO } from '../data/travelData';
import type { BookingRecord } from '../types/travel';
import { formatINR } from './fareEngine';

export class GmailAuthError extends Error {
  constructor(message = 'Your Gmail session has expired. Please sign in with Google again.') {
    super(message);
    this.name = 'GmailAuthError';
  }
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmailAddress(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length >= 5 && trimmed.length <= 254 && EMAIL_PATTERN.test(trimmed);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripCrlf(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function toBase64UrlUtf8(input: string): string {
  const encoded = new TextEncoder().encode(input);
  return bytesToBase64(encoded).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeMimeHeaderUtf8(value: string): string {
  const clean = stripCrlf(value);
  const encoded = new TextEncoder().encode(clean);
  return `=?UTF-8?B?${bytesToBase64(encoded)}?=`;
}

const TRIP_TYPE_LABELS: Record<BookingRecord['tripType'], string> = {
  'one-way': 'One-Way Drop',
  'round-trip': 'Round Trip',
  airport: 'Airport Transfer',
  local: 'Local Hourly Rental',
};

export function buildBookingSummaryEmail(booking: BookingRecord): {
  subject: string;
  text: string;
  html: string;
} {
  const destination =
    booking.tripType === 'local'
      ? booking.localPackage || booking.drop
      : booking.drop;
  const routeLine = `${booking.pickup} -> ${destination}`;
  const scheduleLine = booking.returnDate
    ? `${booking.pickupDate} to ${booking.returnDate} at ${booking.pickupTime} (${booking.totalDays} days)`
    : `${booking.pickupDate} at ${booking.pickupTime}`;

  const subject = `Avighna Travels Booking Summary — ${booking.id}`;

  const extraPassengers = (booking.passengers ?? [])
    .slice(1)
    .map((p, idx) => {
      const parts = [
        p.name?.trim() || null,
        p.age?.trim() ? `Age ${p.age.trim()}` : null,
        p.phone?.trim() || null,
      ].filter(Boolean);
      return parts.length > 0 ? `Passenger ${idx + 2}: ${parts.join(', ')}` : null;
    })
    .filter((line): line is string => Boolean(line));

  const textLines = [
    'Avighna Travels — Booking Confirmation Summary',
    '==============================================',
    '',
    `Booking ID: ${booking.id}`,
    `Service Type: ${TRIP_TYPE_LABELS[booking.tripType]}`,
    '',
    'ROUTE & SCHEDULE',
    `Route: ${routeLine}`,
    `Date & Time: ${scheduleLine}`,
    `Estimated Distance: ${booking.fareBreakdown.distanceKm} km (${booking.duration})`,
    booking.flightNumber ? `Flight Number: ${booking.flightNumber}` : null,
    '',
    'VEHICLE DETAILS',
    `Vehicle Class: ${booking.vehicle.name}`,
    `Models: ${booking.vehicle.models}`,
    `Passengers: ${booking.passengerCount} (Max ${booking.vehicle.seats} seats)`,
    '',
    'PRIMARY CONTACT',
    `Name: ${booking.passenger.name}${booking.passenger.age ? ` (Age ${booking.passenger.age})` : ''}`,
    `Mobile: ${booking.passenger.phone}`,
    booking.passenger.email ? `Email: ${booking.passenger.email}` : null,
    ...extraPassengers,
    '',
    'FARE BREAKDOWN',
    `Base Fare: ${formatINR(booking.fareBreakdown.baseFare)}`,
    booking.fareBreakdown.driverBatta > 0
      ? `Driver Batta: ${formatINR(booking.fareBreakdown.driverBatta)}`
      : null,
    booking.fareBreakdown.nightCharge > 0
      ? `Night Pickup Allowance: ${formatINR(booking.fareBreakdown.nightCharge)}`
      : null,
    `Estimated Total: ${formatINR(booking.fareBreakdown.totalFare)}`,
    `Note: ${booking.fareBreakdown.note || 'Tolls, parking & interstate permits at actuals.'}`,
    '',
    'Payment: Pay after your ride via UPI or Cash.',
    '',
    '24/7 Dispatch Desk',
    `Phone / WhatsApp: ${CONTACT_INFO.phoneDisplay}`,
    `Email: ${CONTACT_INFO.email}`,
    `Address: ${CONTACT_INFO.address}`,
  ].filter((line): line is string => line !== null);

  const safeId = escapeHtml(booking.id);
  const safeTripType = escapeHtml(TRIP_TYPE_LABELS[booking.tripType]);
  const safePickup = escapeHtml(booking.pickup);
  const safeDrop = escapeHtml(destination);
  const safeSchedule = escapeHtml(scheduleLine);
  const safeDuration = escapeHtml(booking.duration);
  const safeFlight = booking.flightNumber ? escapeHtml(booking.flightNumber) : null;
  const safeVehicleName = escapeHtml(booking.vehicle.name);
  const safeVehicleModels = escapeHtml(booking.vehicle.models);
  const safePassengerName = escapeHtml(booking.passenger.name);
  const safePassengerAge = booking.passenger.age ? escapeHtml(booking.passenger.age) : null;
  const safePassengerPhone = escapeHtml(booking.passenger.phone);
  const safePassengerEmail = booking.passenger.email
    ? escapeHtml(booking.passenger.email)
    : null;
  const safeNote = escapeHtml(
    booking.fareBreakdown.note || 'Tolls, parking & interstate permits at actuals.'
  );
  const safeExtraRows = extraPassengers
    .map(
      (line) =>
        `<div style="font-size:12px;color:#475569;margin-top:4px;">${escapeHtml(line)}</div>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background:#f4f6f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f6f9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:#0b1428;padding:24px 28px;border-bottom:4px solid #facc15;">
              <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;color:#facc15;text-transform:uppercase;">Avighna Travels · Booking Summary</div>
              <div style="margin-top:6px;font-size:24px;font-weight:800;color:#ffffff;letter-spacing:-0.01em;">${safeId}</div>
              <div style="margin-top:4px;font-size:13px;color:#cbd5e1;">${safeTripType} · Confirmed &amp; Recorded</div>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 28px;">
              <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#334155;">
                Hello <strong>${safePassengerName}</strong>, thank you for booking with Avighna Travels. Here is your complete trip summary for reference.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;margin-bottom:16px;">
                <tr>
                  <td style="padding:14px 16px;border-bottom:1px solid #e2e8f0;">
                    <div style="font-size:10px;font-weight:700;letter-spacing:0.08em;color:#64748b;text-transform:uppercase;">Route &amp; Schedule</div>
                    <div style="margin-top:4px;font-size:16px;font-weight:800;color:#0b1428;">${safePickup} &rarr; ${safeDrop}</div>
                    <div style="margin-top:4px;font-size:13px;color:#475569;">${safeSchedule}</div>
                    <div style="margin-top:2px;font-size:12px;color:#64748b;">Est. ${booking.fareBreakdown.distanceKm} km &middot; ${safeDuration}${safeFlight ? ` &middot; Flight ${safeFlight}` : ''}</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding:14px 16px;border-bottom:1px solid #e2e8f0;">
                    <div style="font-size:10px;font-weight:700;letter-spacing:0.08em;color:#64748b;text-transform:uppercase;">Vehicle Details</div>
                    <div style="margin-top:4px;font-size:15px;font-weight:700;color:#0b1428;">${safeVehicleName}</div>
                    <div style="margin-top:2px;font-size:13px;color:#475569;">${safeVehicleModels}</div>
                    <div style="margin-top:2px;font-size:12px;color:#64748b;">${booking.passengerCount} ${booking.passengerCount === 1 ? 'Rider' : 'Riders'} (Max ${booking.vehicle.seats} seats · AC)</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding:14px 16px;">
                    <div style="font-size:10px;font-weight:700;letter-spacing:0.08em;color:#64748b;text-transform:uppercase;">Passenger Contact</div>
                    <div style="margin-top:4px;font-size:14px;font-weight:700;color:#0b1428;">${safePassengerName}${safePassengerAge ? `, Age ${safePassengerAge}` : ''}</div>
                    <div style="margin-top:2px;font-size:13px;color:#475569;">${safePassengerPhone}${safePassengerEmail ? ` · ${safePassengerEmail}` : ''}</div>
                    ${safeExtraRows}
                  </td>
                </tr>
              </table>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:12px;margin-bottom:20px;">
                <tr>
                  <td style="padding:14px 16px;">
                    <div style="font-size:10px;font-weight:700;letter-spacing:0.08em;color:#64748b;text-transform:uppercase;margin-bottom:10px;">Fare Breakdown</div>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;color:#334155;">
                      <tr>
                        <td style="padding:4px 0;">Base Fare (${booking.fareBreakdown.distanceKm} km${booking.fareBreakdown.ratePerKm ? ` &times; ${escapeHtml(formatINR(booking.fareBreakdown.ratePerKm))}/km` : ''})</td>
                        <td align="right" style="padding:4px 0;font-weight:600;color:#0b1428;">${escapeHtml(formatINR(booking.fareBreakdown.baseFare))}</td>
                      </tr>
                      ${
                        booking.fareBreakdown.driverBatta > 0
                          ? `<tr>
                        <td style="padding:4px 0;">Driver Batta (${booking.totalDays} ${booking.totalDays === 1 ? 'day' : 'days'})</td>
                        <td align="right" style="padding:4px 0;font-weight:600;color:#0b1428;">${escapeHtml(formatINR(booking.fareBreakdown.driverBatta))}</td>
                      </tr>`
                          : ''
                      }
                      ${
                        booking.fareBreakdown.nightCharge > 0
                          ? `<tr>
                        <td style="padding:4px 0;color:#92400e;">Night Pickup Allowance</td>
                        <td align="right" style="padding:4px 0;font-weight:600;color:#92400e;">${escapeHtml(formatINR(booking.fareBreakdown.nightCharge))}</td>
                      </tr>`
                          : ''
                      }
                      <tr>
                        <td style="padding:10px 0 4px;border-top:1px solid #e2e8f0;font-size:15px;font-weight:800;color:#0b1428;">Estimated Total</td>
                        <td align="right" style="padding:10px 0 4px;border-top:1px solid #e2e8f0;font-size:18px;font-weight:800;color:#0b1428;">${escapeHtml(formatINR(booking.fareBreakdown.totalFare))}</td>
                      </tr>
                    </table>
                    <div style="margin-top:8px;font-size:11.5px;color:#64748b;">${safeNote} Pay after ride via UPI or Cash.</div>
                  </td>
                </tr>
              </table>

              <div style="border-top:1px solid #e2e8f0;padding-top:16px;font-size:12px;line-height:1.6;color:#64748b;">
                <strong style="color:#0b1428;">Avighna Travels · 24/7 Dispatch Desk</strong><br />
                Phone / WhatsApp: ${escapeHtml(CONTACT_INFO.phoneDisplay)} · Email: ${escapeHtml(CONTACT_INFO.email)}<br />
                ${escapeHtml(CONTACT_INFO.address)}
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text: textLines.join('\n'), html };
}

export async function sendBookingSummaryEmail(params: {
  booking: BookingRecord;
  recipientEmail: string;
  accessToken: string;
}): Promise<{ messageId: string }> {
  const recipient = stripCrlf(params.recipientEmail);
  if (!isValidEmailAddress(recipient)) {
    throw new Error('Please provide a valid recipient email address.');
  }

  const { subject, text, html } = buildBookingSummaryEmail(params.booking);
  const boundary = `avt_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  const mime = [
    `To: ${recipient}`,
    `Subject: ${encodeMimeHeaderUtf8(subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    bytesToBase64(new TextEncoder().encode(text)),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    bytesToBase64(new TextEncoder().encode(html)),
    '',
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: toBase64UrlUtf8(mime) }),
  });

  if (res.status === 401) {
    throw new GmailAuthError();
  }

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson.error?.message) {
        detail = errJson.error.message;
      }
    } catch {
      // Keep HTTP status fallback
    }
    throw new Error(`Could not send booking summary email: ${detail}`);
  }

  const data = (await res.json()) as { id?: string };
  return { messageId: data.id ?? '' };
}
