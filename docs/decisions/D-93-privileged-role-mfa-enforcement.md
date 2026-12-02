# D-93 — Enforce MFA when privileged roles are assigned

**Status: PROPOSED — requires Security / Tech Lead approval**  
**Date:** 2 December 2026  
**Base:** `develop`

## Context

C-8 (D-85) added staff TOTP MFA and the `GlobalUser.mfaRequired` flag. The existing assignment command did not set that flag when a privileged role was assigned. As a result, the MFA flow could exist without being enforced for newly assigned privileged staff. Existing accounts also need a controlled one-time reconciliation.

## Policy

Use the same canonical `DEFAULT_ASSIGNMENT_POLICY.privilegedRoleCodes` used by role-assignment authorization. The current set is:

- `PROVINCIAL_SUPER_ADMIN`
- `DEPUTY_COMMISSIONER`
- `PROVINCIAL_MONITOR`
- `HOSPITAL_MONITOR`
- `HOSPITAL_ADMIN`

This is the current IAM-002 set in the Roles Matrix. `PROVINCIAL_POLICY_AUTHORITY` remains excluded pending SEC-TBD-01 government delegation approval; do not silently add it.

## Behaviour implemented in this branch

1. Assigning any role in the policy set sets `GlobalUser.mfaRequired=true` in the same transaction as the role assignment.
2. The assignment already bumps `sessionVersion`; therefore existing sessions are invalidated and the account must complete the MFA sign-in flow.
3. MFA is required immediately for a future-dated privileged assignment, before the role's effective date.
4. The flag is sticky. Removing or expiring a privileged role does not turn MFA off automatically.
5. The audit change summary records whether policy required MFA and whether the flag changed. No secret, authenticator seed or backup code is recorded.
6. `enforcePrivilegedMfaPolicy` is an idempotent one-time reconciliation for pre-existing assignments. It scans active privileged assignments (including future-dated ones), enables MFA in batches of 500, ends sessions for newly affected users, and writes a SYSTEM audit event per account. It never disables MFA.
7. Operator entry point: `npm run staff:enforce-mfa-policy`. It prints aggregate counts only.

## Rollout

- Obtain approval of D-85's MFA-secret storage deviation and update the Data Dictionary.
- Review this policy set with Security and Government IAM owners.
- Run the full CI suite and the PostgreSQL integration test on the canonical `develop` base.
- Before production login enforcement, verify `STAFF_MFA_ENC_KEY` and `STAFF_MFA_HMAC_KEY` are provisioned, rotated and available to the app; run `npm run staff:enforce-mfa-policy` during a controlled maintenance window; expect affected staff sessions to end and staff to enrol an authenticator on next sign-in.
- Verify audit rows and confirm all privileged accounts have `mfaRequired=true`.
- Keep the operator command available for recovery after later role-policy changes.

## Risks and open decisions

- C-8 is still marked PROPOSED in D-85. This change does not approve the Data Dictionary deviation.
- Backup-code count, challenge TTL, key custody/rotation and the manual secret-entry enrollment UX still need Security / Tech Lead approval.
- The policy set must remain centrally owned; do not duplicate role-name checks in routes or UI.
- This command does not automatically set MFA for a role that is added to the policy later unless the operator reruns the reconciliation.
