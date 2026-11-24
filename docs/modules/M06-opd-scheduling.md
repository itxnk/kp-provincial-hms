<!-- Extracted from docs/source/module-specs.md. Source of truth is that file. -->
# M06 — OPD, Doctor Choice, Scheduling and Capacity

**Accountable owner: **OPD Operations / Hospital Clinical Leadership   **Status: **v0.1 — review baseline

| **Specification area** | **Contract** |
| --- | --- |
| Purpose / outcome | Offer eligible doctor choices, transparent availability and fair workload distribution without hiding a patient’s choice or hard-coding duty patterns. |
| In scope | Hospital/department selection; specialty and doctor qualification catalogue; doctor duty and OPD session configuration; capacity; workload estimation; eligible doctor list; appointment booking/reschedule/cancellation; patient preference and alternative suggestions; local schedule versioning. |
| Out of scope / boundaries | Emergency triage priority (M05); durable QueueTicket state primitive (M07); HR roster solver core (M13); independent clinical diagnosis (M04). |
| Actors | Patient; Registration Officer assisting patient; Consultant/MO; Hospital Admin for local schedule/capacity setup; Hospital Director/MS for delegated approval; Provincial Health Policy Authority for province policy. |
| Screens / user surfaces | Department picker; doctor availability list (name, doctor type/specialty, duty status, estimated wait); workload recommendation; chosen-doctor full/wait/next-duty options; appointment confirmation; schedule editor and version history; schedule impact review. |
| Canonical data ownership | HospitalDepartment, Specialty, StaffDeployment, StaffSpecialtyQualification, DoctorSchedule, DoctorCapacity, OPDAppointment, Queue, QueueTicket, QueueInterruptionPolicy, ScheduleVersion/ScheduleChange where used. |
| Primary workflow | Patient chooses hospital and enabled department -> system finds qualified deployed doctors -> evaluates duty/session/capacity/current workload -> recommends lower normalized workload while showing doctor type and availability -> patient chooses preferred doctor or alternate -> if capacity reached, offer next available duty date or another suitable doctor -> commit appointment and ticket as one defined operation -> notify patient/department. |
| Business rules / validations | Schedules are configuration data, not fixed weekly code. Duty pattern examples are not universal. Non-empty queue alone does not make a doctor unavailable. Capacity uses approved policy and workload snapshot. Patient may keep preferred doctor by choosing wait/next duty; system does not silently substitute. Emergency priority supersedes routine OPD distribution. Schedule changes are versioned, reasoned, approved and impact-checked. |
| Permissions / authorization | opd.availability.read; opd.appointment.create/update/cancel; schedule.local.manage for Hospital Admin; schedule.local.approve for Director/MS or delegated authority; clinical schedule exceptions by authorized policy. |
| Commands / queries [PROPOSED] | [PROPOSED] listEligibleDoctors; getDoctorAvailability; getWorkloadSnapshot; bookOPDAppointment; requestDoctorPreference; rescheduleOPDAppointment; publishDoctorSchedule; setDoctorCapacity; assessScheduleChangeImpact. |
| Events [PROPOSED] | [PROPOSED] opd.appointment.booked/changed/cancelled; doctor.schedule.published; doctor.capacity.changed; opd.doctor.preference.recorded. |
| Failure / degraded behaviour | If doctor schedule/capacity changes between view and booking, revalidate and return conflict with current options; never claim booking succeeded. If notification fails, preserve confirmed appointment and retry notification asynchronously. Emergency interruption affects only selected doctors/resources, not the whole OPD department. |
| Acceptance / verification | [SOURCE] OPD-001..010; IAM-008; BR-007..008. Show doctor name/type/specialty/duty; fair recommendation; patient retains choice; non-empty queue not automatic unavailability; full doctor offers next duty or other doctor; schedule is configurable and change audited. |
| Open decisions / owner | [TBD] Workload normalization weights; capacity and same-day threshold; consultation-duration model; tie-breaks; patient wait estimation; exact approval hierarchy for schedule changes; cancellation/no-show policy. |
| SRS traceability | OPD-001..010; IAM-008; QUE-001..012; BR-007..008; REP-007 |
