# Security Specification — Avighna Travels Bookings (`bookings/{bookingId}`)

## Data Invariants
1. **Default Deny**: All unmatched paths deny read and write (`allow read, write: if false;`).
2. **Verified Owner Isolation (PII Protection)**: Every booking document stores passenger PII (`name`, `phone`, `email`, `pickupAddress`). Only the verified creator (`request.auth.uid == resource.data.ownerId`) may `get` or `list` their own bookings.
3. **Immutable Ownership & Timestamps**: `ownerId`, `ownerEmail`, `id`, `tripType`, `pickup`, `drop`, `vehicle`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Strict Key Allowlisting & Type Bounds**: Every string field enforces `.size()` limits; `id` matches `^[a-zA-Z0-9_\-]+$`; `create` uses `hasAll` + `hasOnly` to reject shadow fields.
5. **Action-Based Updates & Terminal State Locking**: Updates only succeed for explicit actions (`schedule`, `status`, `emailStatus`), each using `diff(existing()).affectedKeys().hasOnly(...)` and wrapped by `isValidBooking(incoming())`. Once `status` reaches `'Completed'` or `'Cancelled'`, further schedule/status mutations are rejected.
6. **Audit Preservation**: Client deletes (`allow delete: if false;`) are forbidden.

## Dirty Dozen Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Create**: Create `/bookings/AVT-2026-AB12` with `request.auth == null`.
2. **Unverified Email Create**: Create with `email_verified: false`.
3. **Identity Spoofing Create**: Create with `ownerId: "victim-uid"` when signed in as `"attacker-uid"`.
4. **Cross-User Read (`get`)**: Read `/bookings/AVT-2026-AB12` owned by `"victim-uid"` as `"attacker-uid"`.
5. **Blanket List Query (`list`)**: Query `collection('bookings')` without `where('ownerId', '==', uid)`.
6. **Shadow Field Injection**: Create with extra field `isAdmin: true` or `discountApplied: 100`.
7. **ID Poisoning**: Create at `/bookings/${'a'.repeat(200)}` or `/bookings/bad$id`.
8. **Client Timestamp Spoofing**: Create with `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()`.
9. **Non-Pending Initial Status**: Create with `status: "Completed"`.
10. **Fare Tampering on Update**: Update `fareBreakdown.totalFare` during a `status` update action.
11. **Value Poisoning on Update**: Update `emailMessageId` to a 50KB string or boolean.
12. **Terminal State Resurrection**: Change `status` from `"Cancelled"` back to `"Pending"`.
