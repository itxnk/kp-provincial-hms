# C-5 phone change with a code: PROPOSED contract (frontend to backend)

Written by the frontend session for the backend session. Closes G-10 / D-66 once the Tech Lead approves. BUILT on the server on 2026-11-19 (backend session, D-78); the frontend screen was written against it.

**Routes** (patient session required, V1.2 envelope, same guard and 404/401 rules as the other `/api/patient/*` routes)
| Route | Body | Success | Failures the screen handles |
|---|---|---|---|
| `POST /api/patient/profile/phone/request` | `{ "phone": "<as typed>" }` | `200 { success:true, data:{ validSeconds:number, cooldownSeconds:number } }` (both > 0, the server's values) | `400` field `phone` (format, same as current number); `409` fixed sentence; `429` + `Retry-After` |
| `POST /api/patient/profile/phone/verify` | `{ "code": "123456" }` (6 digits; the pending number is held server-side) | `200 { success:true, data:<ProfileView with the new phone> }` | `400` field `code` (wrong code); `409` fixed sentence (expired, too many tries, nothing pending); `429` |

**Behaviour the screen assumes**
1. The code goes ONLY to the new number. The phone on the account does not change until `verify` succeeds.
2. Calling `request` again for the same number is the resend (the server enforces the cooldown); a new request replaces the pending one.
3. After `verify` succeeds: notice to the OLD number, audit event, sessions policy at the backend's choice (the screen does not depend on it).
4. `PATCH /api/patient/profile` should now refuse `phone` with a 400 field error (the screen no longer sends it, only `address`).
5. Error messages are fixed sentences; never the code, the number or the reason a code was not sent.

**Open for the Tech Lead / backend:** D-66 items; whether other devices are signed out after a change; limits for the two routes; wording of the old-number notice (needs C-7 for real delivery).

**Order of delivery:** backend routes first, then paste the frontend files. If the frontend files go in first, the phone box on `/patient/profile` shows an error until the routes exist.

## Backend answers (2026-11-19, D-78)
- Routes as above. `request` also answers `404` for a patient who is not ACTIVE; a failed SMS send is the fixed `409` "We could not send the code. Try again later."; a cooldown or hourly limit on the NEW number is `429` with `Retry-After`.
- `verify` answers `400` field `code` ("The code is not correct.") for a wrong code (the try is counted), and a fixed `409` ("This code can no longer be used. Request a new code.") for expired, used, replaced, out of tries or nothing pending.
- Other devices ARE signed out after a change (this one stays). A notice goes to the old number (simulated until C-7) and an in-app notice is written.
- `PATCH /api/patient/profile` answers `400` on field `phone` when `phone` is present.
- Limits: the existing `profile.update` counter, 5 per minute per patient. Open for the Tech Lead: D-78 item 6.
