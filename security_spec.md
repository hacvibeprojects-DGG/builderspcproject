# WaitZero Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **No Self-Assigned Admin Role**: A newly registered `/users/{userId}` document can only have `role in ['customer', 'restaurant']` unless the caller is already verified by `isAdmin()`.
2. **PII Isolation**: `/users/{userId}` contains phone and email; only the document owner (`request.auth.uid == userId`) or an Admin can `get`, and only Admin can `list`.
3. **Secret Isolation**: `/restaurants/{restaurantId}/whatsappSettings/{settingId}` stores third-party `accessToken` credentials; customers and anonymous users can never read or write it.
4. **No Self-Approved Restaurants**: Creating a restaurant forces `status == 'Draft'` and `isLive == false`. Owners cannot change `status` to `'Approved'` or set `isLive = true`; only Admin can approve or suspend.
5. **Booking Integrity & Terminal Locking**: Bookings require an existing parent restaurant (`exists(...)`), matching `restaurantOwnerId`, `customerId == request.auth.uid` on create, and cannot be mutated by non-admins once in a terminal state (`Completed`, `Cancelled`, `NoShow`).
6. **Verified Auth Required for Writes**: Every state-changing write requires `request.auth != null && request.auth.token.email_verified == true`.
7. **Strict Key & Size Bounds**: Every document checks `keys().hasAll(...)` and `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, `isValidId()` on document IDs, and `.size()` limits on all strings and arrays.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation (User Role)**: `{ id: uid, role: "admin", ... }` written by non-admin to `/users/{uid}` -> `PERMISSION_DENIED`.
2. **Ghost / Shadow Field on User**: `{ id: uid, role: "customer", isVerifiedVip: true, ... }` -> `PERMISSION_DENIED`.
3. **Unverified Email Write**: Authenticated token with `email_verified: false` creating `/users/{uid}` or `/bookings/{id}` -> `PERMISSION_DENIED`.
4. **Cross-User PII Read**: Customer A calling `getDoc(/users/{customerB})` or `getDocs(/users)` -> `PERMISSION_DENIED`.
5. **Self-Approve Restaurant**: Restaurant owner updating `/restaurants/{restId}` with `{ status: "Approved", isLive: true }` -> `PERMISSION_DENIED`.
6. **Customer Reading WhatsApp Token**: Customer reading `/restaurants/{restId}/whatsappSettings/{id}` -> `PERMISSION_DENIED`.
7. **Orphan Booking Injection**: Customer creating `/bookings/{id}` pointing to nonexistent `restaurantId` or forged `restaurantOwnerId` -> `PERMISSION_DENIED`.
8. **Mutating Completed Booking**: Customer or Restaurant updating `/bookings/{id}` after `status == "Completed"` -> `PERMISSION_DENIED`.
9. **Spoofed Booking Customer**: User A creating `/bookings/{id}` with `customerId: "user_B"` -> `PERMISSION_DENIED`.
10. **ID Poisoning**: Creating `/restaurants/${'a'.repeat(200)}` or `/bookings/bad$id` -> `PERMISSION_DENIED`.
11. **Array Overflow (Denial of Wallet)**: Creating `/restaurants/{id}` with `cuisine` array of 25 strings -> `PERMISSION_DENIED`.
12. **Customer Deleting/Creating Platform Announcements**: Non-admin writing `/announcements/{id}` or `/platformConfig/settings` -> `PERMISSION_DENIED`.
