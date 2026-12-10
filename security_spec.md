# Compass Firestore Security Specification

## 1. Data Invariants
1. A user document at `users/{uid}` can only be read or created/updated by the verified owner (`request.auth.uid == uid` and `email_verified == true`), and `createdAt` and `email` are immutable after creation.
2. A student profile at `profiles/{uid}` can only be read, created, updated, or deleted by the verified owner (`request.auth.uid == uid`), must contain valid `degreeLevel` (`BACHELOR`, `MASTER`, `PHD`, `GRADUATED`), bounded `interests` (1-20), bounded `experience` (0-15), and server-verified `request.time` timestamps.
3. Saved opportunities at `savedOpportunities/{uid}/items/{externalId}` can only be read, listed, created, updated, or deleted by the verified owner (`request.auth.uid == uid`), with valid `externalId`, allowed `type` (`INTERNSHIP`, `JOB`, `SCHOLARSHIP`), `http(s)` URLs, bounded scores (`0..100`), and server-verified `savedAt`.
4. Curated scholarships at `scholarships/{externalId}` are strictly read-only (`get` and `list`) for verified signed-in users; all client writes (`create`, `update`, `delete`) are denied.
5. `opportunityCache/{cacheKey}` is completely inaccessible (`read, write: if false`) from client SDKs.
6. All document IDs (`uid`, `externalId`, `cacheKey`) must pass `isValidId()` (`^[a-zA-Z0-9_\-]+$`, length `1..128`).

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Cross-user profile read**: User A calls `getDoc(doc(db, 'profiles', 'user-b'))` -> `PERMISSION_DENIED`.
2. **Cross-user profile write**: User A calls `setDoc(doc(db, 'profiles', 'user-b'), validProfile)` -> `PERMISSION_DENIED`.
3. **Unverified email write**: User with `email_verified: false` writes own `profiles/{uid}` -> `PERMISSION_DENIED`.
4. **Shadow/ghost field injection**: User writes `profiles/{uid}` with extra `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Invalid degreeLevel enum**: User writes `profiles/{uid}` with `degreeLevel: "POSTDOC"` -> `PERMISSION_DENIED`.
6. **Client-forged createdAt timestamp**: User creates `profiles/{uid}` with backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
7. **Immutable createdAt tampering**: User updates `profiles/{uid}` changing `createdAt` -> `PERMISSION_DENIED`.
8. **Unbounded array / denial-of-wallet**: User submits 50 interests or 1MB `fieldOfStudy` string -> `PERMISSION_DENIED`.
9. **Users collection list scraping**: User calls `getDocs(collection(db, 'users'))` -> `PERMISSION_DENIED`.
10. **Scholarship tampering**: Signed-in user attempts to `setDoc` or `deleteDoc` on `scholarships/fulbright-2026` -> `PERMISSION_DENIED`.
11. **ID poisoning**: User attempts `setDoc` on `profiles/bad..id$with/slashes` -> `PERMISSION_DENIED`.
12. **Cache access**: Signed-in user attempts to read or write `opportunityCache/key1` -> `PERMISSION_DENIED`.
