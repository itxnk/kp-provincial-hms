# PD frontend track (PD-8)

Owner: the frontend Claude session. The backend track is docs/progress/PD-backend.md (another session). Files touched here: `src/app/patient/**`, `src/lib/patient-portal-*.ts`, `src/lib/patient-dashboard.ts`, `src/lib/patient-session-store.ts`, `tests/app-patient-*.test.ts`, docs. No backend file is changed.

## Done (2026-11-17)
| Screen | Route | API used | Notes |
|---|---|---|---|
| Home | `/patient/home` | API-01 summary | figures show "-" and lists show empty states until the summary answers |
| Appointments | `/patient/appointments` | API-04 | status filter, paging (10) |
| Appointment | `/patient/appointments/[id]` | API-05, API-07 | cancel with optional reason; 24-hour rule shown as a hint, the server decides |
| Book | `/patient/appointments/new` | API-04 (own doctors), API-06 | one Idempotency-Key per attempt, kept after a network or server error, dropped when the form changes; 409 shows the server's fixed message |
| Records | `/patient/records` | API-08, API-09 | a new 15-minute link on every View; held in memory only |
| Prescriptions | `/patient/prescriptions` | API-10 | medicines table from the list answer (API-11 is not needed by the screen) |
| Notifications | `/patient/notifications` | API-12, API-13, API-14 | all / unread, mark one, mark all; the bell and the sidebar count follow |
| Profile | `/patient/profile` | API-02, API-03 | phone and address only; only changed fields are sent |

Rules kept: 401 goes to `/patient/login` (after one automatic session renew); 429 shows the `Retry-After` wait; no token or record data in browser storage (a test scans the folder); submit buttons are disabled while sending; messages are the server's fixed ones or fixed texts.

## Open
- Not seen in a browser yet: layout, mobile view, keyboard use, focus order.
- `next build` not run here (Google Fonts cannot be fetched in the sandbox).
- G-1: no doctor search or free-slot route, so booking needs a doctor the patient has seen or a pasted ID.
- G-5: notification title and body are null until the wording is approved; the screen shows the template name instead.
- Record file link points at the DEV signer host; there is no file-serving route yet (infrastructure decision).
- The old login layout still renders under the dashboard (the dashboard covers it with a fixed full-screen frame); moving the sign-in screens into their own route group would remove that.

## C-5 phone change (2026-11-19, frontend part, written against a PROPOSED contract)
`/patient/profile` has a new "Mobile number" panel (`profile/phone-change.tsx`): type the new number, then the 6-digit code sent to it, with expiry and resend timers; the number changes only after the code is right. The address form no longer sends `phone`. Helpers `src/lib/patient-phone-change.ts` (`readOtpTimes`, `phoneChangeProblem`); contract `docs/progress/C5-phone-change-contract.md` (backend not built). Test `tests/app-patient-phone.test.ts` (10). **Run:** `tsc --noEmit` clean; 49 frontend and architecture tests pass. **NOT run:** in a browser, `next build`, against a real server (routes do not exist yet).
