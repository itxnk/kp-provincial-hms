// Shapes of the Patient Dashboard API answers (PD-2..PD-7) as the screens read them. Mirrors the handlers' views; nothing here is validated at run time,
// the screens only show what the server sent and treat a missing optional part as empty.
export interface NamedRef { id: string; fullName: string }
export interface PlaceRef { id: string; name: string }
export interface AppointmentView {
  id: string; status: string; scheduledAt: string; scheduledEndAt: string | null; reason: string | null; cancelReason: string | null; cancelledAt: string | null; createdAt: string;
  doctor: NamedRef | null; department: PlaceRef | null; hospital: PlaceRef | null;
}
export interface RecordView { id: string; type: string; recordDate: string; contentType: string; createdAt: string; doctor: NamedRef | null; hospital: PlaceRef | null }
export interface RecordDetail extends RecordView { file: { url: string; expiresAt: string } }
export interface MedicineView { name: string; strength: string; dosageForm: string; dose: string; route: string; frequency: string; durationDays: number | null; quantity: number }
export interface PrescriptionView { id: string; status: string; issuedAt: string; createdAt: string; doctor: NamedRef | null; hospital: PlaceRef | null; medicines: MedicineView[] }
export interface NotificationView { id: string; templateCode: string; title: string | null; body: string | null; isRead: boolean; readAt: string | null; createdAt: string }
export interface ProfileView { patientId: string; fullName: string; dateOfBirth: string | null; cnicMasked: string; phone: string | null; address: string | null }

// C-6 (D-79): the doctor list and one doctor's free slots (GET /api/patient/doctors and /doctors/:id/slots).
export interface DoctorView { id: string; fullName: string; hospital: PlaceRef; department: PlaceRef }
export interface SlotView { startsAt: string; endsAt: string }
export interface SlotsView { doctor: NamedRef; hospital: PlaceRef | null; department: PlaceRef | null; slotMinutes: number; from: string; to: string; slots: SlotView[] }
