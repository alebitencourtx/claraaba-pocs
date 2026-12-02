export type PromptLevel =
  | "independent"
  | "gestural"
  | "verbal"
  | "physical"
  | "error";

export type ProgramPhase = "Linha de Base" | "Intervenção" | "Generalização" | "Dominado";

export type PocModuleId = "session" | "evolution" | "family" | "management";

export interface TrialEntry {
  id: string;
  prompt: PromptLevel;
  timestamp: string;
  latencySec?: number;
}

export interface BehaviorLog {
  id: string;
  behaviorName: string;
  occurrences: number;
  totalDurationSec: number;
  antecedent?: string;
  consequence?: string;
  context?: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  detail: string;
}

export interface SoapNote {
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
}

export interface SentinelFinding {
  code: string;
  severity: "ok" | "warning";
  message: string;
}

export interface AbaProgram {
  id: string;
  patientId: string;
  domain: string;
  specialty: "ABA" | "Fonoaudiologia" | "Terapia Ocupacional" | "Psicologia";
  title: string;
  targetDescription: string;
  phase: ProgramPhase;
  masteryThresholdPct: number;
  homeTipPt: string;
  homeTipEn: string;
}

export interface ProgramTemplate {
  id: string;
  domain: string;
  specialty: AbaProgram["specialty"];
  title: string;
  targetDescription: string;
  masteryThresholdPct: number;
  homeTipPt: string;
  homeTipEn: string;
}

export interface SessionRecord {
  id: string;
  clinicId: string;
  patientId: string;
  programId: string;
  therapistName: string;
  date: string;
  durationMinutes: number;
  phase: ProgramPhase;
  trials: TrialEntry[];
  independencePct: number;
  avgLatencySec?: number;
  behaviors: BehaviorLog[];
  rawObservation: string;
  structuredSummary: string;
  clinicalObservations: string;
  suggestedPhaseAction: string;
  parentFriendlyHighlight: string;
  soap?: SoapNote;
  reviewStatus: "pending_review" | "approved";
  approvedBy?: string;
  approvedAt?: string;
  auditTrail: AuditEvent[];
}

export interface InsuranceAuthorization {
  insurer: string;
  authorizationCode: string;
  authorizedHours: number;
  consumedHoursBase: number;
  renewalDate: string;
}

export interface ConsentRecord {
  lgpdSigned: boolean;
  guardianName: string;
  signedAt: string;
  scope: string;
}

export interface FamilyMessage {
  id: string;
  patientId: string;
  senderRole: "family" | "clinic";
  senderName: string;
  text: string;
  sentAt: string;
}

export interface HomePracticeLog {
  programId: string;
  date: string;
}

export interface Patient {
  id: string;
  clinicId: string;
  name: string;
  ageYears: number;
  diagnosis: string;
  guardianName: string;
  assignedTherapist: string;
  supervisorName: string;
  authorization: InsuranceAuthorization;
  consent: ConsentRecord;
}

export interface ClinicTenant {
  id: string;
  name: string;
  city: string;
  activeProfessionals: number;
}

export interface ClinicRoiInput {
  therapistsCount: number;
  patientsCount: number;
  sessionsPerTherapistPerWeek: number;
  minutesSavedPerSession: number;
  pricingModel: "per_therapist" | "per_patient" | "per_clinic";
  monthlyDenialRateBeforePct: number;
  averageMonthlyRevenuePerPatientBrl: number;
}
