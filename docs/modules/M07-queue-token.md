<!-- Extracted from docs/source/module-specs.md. Source of truth is that file. -->
# M07 — Queue and Token Management

**Accountable owner: **Queue Platform / Hospital Operations   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Replace paper tokens and paper hand-offs with one durable queue primitive shared by ER, OPD, laboratory, radiology, pharmacy and other configured services. |
| In scope | Queue registry/configuration; queue counters; token issue; call/recall/skip/no-show/serve/cancel/reassign/suspend; priority; event history; real-time board; wait metrics; patient status; queue interruption handling. |
| Out of scope / boundaries | Clinical priority decision source (M05/M04); appointment eligibility (M06); pharmacy dispense status (M12); diagnostic result state (M08/M09). |
| Actors | Patient; Registration Officer; assigned queue operator; ER/OPD/diagnostic/pharmacy staff; Hospital Admin config; Monitor/DC aggregate only. |
| Screens / user surfaces | Queue board; call station; patient token/status; waiting/priority filters; no-show/recalled list; queue configuration; queue history/audit; department wait dashboard. |
| Canonical data ownership | Queue, QueueCounter, QueueTicket, QueueEvent, QueueAllocationDecision; OPDAppointment and encounter/order references. |
| Primary workflow | Create/resolve eligible service request -> issue ticket idempotently -> allocate per-queue/day token transactionally -> display status -> operator calls/recalls/serves/skips or records exception -> every transition writes QueueEvent -> close/cancel according to policy -> publish safe real-time status. |
| Business rules / validations | PostgreSQL is token authority. Token uniqueness is per hospital, queue and service date. QueueTicket and QueueCounter increment are atomic. Redis is cache/pub-sub only and rebuildable. Every override/reorder/skip/no-show/cancel requires actor and reason where configured. Queue state and pharmacy dispense state are separate. Recalled no-show handling follows hospital configuration. |
| Permissions / authorization | queue.ticket.read_own; queue.board.read_assigned; queue.ticket.operate; queue.policy.manage; queue.priority.override_with_reason only for authorized clinical role. DC/monitors read aggregate only. |
| Commands / queries [PROPOSED] | [PROPOSED] issueQueueTicket; callNextTicket; recallTicket; markNoShow; serveTicket; suspendTicket; resumeTicket; reassignTicket; cancelQueueTicket; recordPriorityOverride; getQueueBoard; getTicketStatus. |
| Events [PROPOSED] | [PROPOSED] queue.ticket.issued; queue.ticket.called; queue.ticket.state_changed; queue.priority.overridden; queue.ticket.cancelled. |
| Failure / degraded behaviour | Redis outage must not lose ticket/token state; display can fall back to request-time database reads at reduced refresh rate. Replayed command with same idempotency key must not generate another ticket. Counter contention returns retryable result; partial token allocation never appears. |
| Acceptance / verification | [SOURCE] QUE-001..012; BR-009..010; AUD-004. Parallel issue has unique token; duplicate retry has one ticket; transitions are auditable; Redis rebuild works; patient sees own status; dispense is independent. |
| Open decisions / owner | [TBD] Queue priority functions per service; exact token reset/day boundary and local timezone; recall timing; no-show limits; wait estimate algorithm; public-display privacy fields. |
| SRS traceability | QUE-001..012; OPD-001..010; ER-001..006; PHR-001..009; BR-009..010; AUD-004 |
