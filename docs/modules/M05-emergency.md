<!-- Extracted from docs/source/module-specs.md. Source of truth is that file. -->
# M05 — Emergency Arrival, Triage and Emergency Workflow

**Accountable owner: **Emergency Medicine / Clinical Safety Lead   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Ensure a patient receives emergency assessment and treatment immediately, including when unconscious, unidentified or not yet registered. |
| In scope | Emergency arrival; temporary case/identity; acuity triage; ER queue and treatment board; Code Blue/escalation; handover; parallel receptionist registration; identity reconciliation; emergency-triggered OPD interruption signal. |
| Out of scope / boundaries | Routine OPD booking and doctor recommendation (M06); general token primitive (M07); final inpatient bed allocation (M10); identity registry master (M03). |
| Actors | Triage Nurse; Medical Officer/TMO; Consultant; Paramedic; ER staff; Registration Officer; Hospital Admin for operational configuration only. |
| Screens / user surfaces | ER arrival board; unidentified patient intake; triage assessment; acuity queue; emergency patient record; Code Blue/clinical escalation; handover; identity reconciliation status; OPD interruption/status notice. |
| Canonical data ownership | EmergencyCase, Encounter, Patient/PatientIdentity provisional links, QueueTicket/QueueEvent, VitalObservation, AuditEvent; [TBD] dedicated TriageEvent/clinical assessment child records if not already in final schema. |
| Primary workflow | Receive patient -> create emergency case/encounter immediately -> triage using approved acuity set -> route to appropriate queue/clinical team -> start treatment -> receptionist registers in parallel or after stabilization -> reconcile temporary identity when evidence becomes available -> record handover/disposition -> admit/refer/discharge through authorized clinical commands. |
| Business rules / validations | Emergency care is not held for registration, CNIC/B-Form or provider response. Temporary identity remains auditable and linked after reconciliation. Triage and priority are clinical decisions. Emergency may interrupt only affected shared OPD resources; unaffected doctors continue. The discussed 15–20 minutes is configurable reassessment interval, not guaranteed delay cap or automatic resumption. |
| Permissions / authorization | emergency.case.create; emergency.triage.record; emergency.priority.change_with_reason; emergency.handover; emergency.identity.reconcile; clinician-only emergency disposition. Receptionist can register/assist but cannot delay or clinically prioritize treatment. |
| Commands / queries [PROPOSED] | [PROPOSED] arriveEmergencyCase; createTemporaryEmergencyIdentity; recordTriage; escalateEmergency; handoverEmergencyCase; reconcileEmergencyIdentity; signalOPDInterruption; getEmergencyBoard. |
| Events [PROPOSED] | [PROPOSED] emergency.arrived; emergency.triaged; emergency.escalated; emergency.handover.completed; emergency.identity.reconciled; emergency.opd_interruption.started/ended. |
| Failure / degraded behaviour | Identity provider or registration portal outage never blocks treatment. If queue/display is unavailable, clinical staff follow approved local emergency continuity procedure and reconcile system events later; clinical writes are not falsely marked committed. |
| Acceptance / verification | [SOURCE] ER-001..006; BR-001, BR-008; INT-009; NFR-AVL. Verify anonymous/unconscious arrival, immediate treatment, reception in parallel/after treatment, identity reconciliation, acuity ordering and affected OPD interruption with reassessment. |
| Open decisions / owner | [TBD] Clinical triage protocol/acuity scale validation; reassessment interval final policy; local Code Blue escalation; who authorizes triage override; legal process for unknown/unidentified patients. |
| SRS traceability | ER-001..006; PAT-016..018; OPD-008..010; BR-001, BR-008; INT-009; AUD-002, AUD-004 |
