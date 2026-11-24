-- PD-3 (D-70): CHECK constraints for Notification. New migration; the earlier ones are not edited. Prisma cannot express CHECKs, so it never reports drift for them.
-- Every constraint below is exercised by tests/pd-notification-constraints.test.ts.

-- Canonical value lists (Data Dictionary: Notification.channelCode, Notification.status).
ALTER TABLE "Notification"
  ADD CONSTRAINT "ck_notification_channel" CHECK ("channelCode" IN ('SMS','EMAIL','PUSH','IN_APP')),
  ADD CONSTRAINT "ck_notification_status" CHECK ("status" IN ('PENDING','QUEUED','SENT','DELIVERED','FAILED','EXPIRED'));

-- PROPOSED (D-70): one recipient per row, staff XOR patient. The Data Dictionary has two nullable recipient columns and one readAt/status per row,
-- so a row addressed to two people could not be read or tracked for either.
ALTER TABLE "Notification"
  ADD CONSTRAINT "ck_notification_one_recipient" CHECK (num_nonnulls("recipientUserId", "patientId") = 1);

-- PROPOSED (D-70): a read time only makes sense for an IN_APP notification.
ALTER TABLE "Notification"
  ADD CONSTRAINT "ck_notification_read_in_app" CHECK ("readAt" IS NULL OR "channelCode" = 'IN_APP');

-- PROPOSED (D-70): lifecycle timestamps agree with the status.
ALTER TABLE "Notification"
  ADD CONSTRAINT "ck_notification_sent_at" CHECK ("status" NOT IN ('SENT','DELIVERED') OR "sentAt" IS NOT NULL),
  ADD CONSTRAINT "ck_notification_delivered_at" CHECK ("status" <> 'DELIVERED' OR "deliveredAt" IS NOT NULL);

-- PROPOSED (D-70): a template code is an upper-case code, and the payload is a JSON object (never a bare string, number or array).
ALTER TABLE "Notification"
  ADD CONSTRAINT "ck_notification_template_code" CHECK ("templateCode" ~ '^[A-Z][A-Z0-9_]{2,59}$'),
  ADD CONSTRAINT "ck_notification_payload_object" CHECK (jsonb_typeof("payload") = 'object');
