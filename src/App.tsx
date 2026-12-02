import { useEffect, useState } from "react";
import { TopBar } from "./components/TopBar";
import { Sidebar } from "./components/Sidebar";
import { SessionCollectorPoc } from "./components/SessionCollectorPoc";
import { EvolutionReportsPoc } from "./components/EvolutionReportsPoc";
import { FamilyPortalPoc } from "./components/FamilyPortalPoc";
import { ClinicManagementPoc } from "./components/ClinicManagementPoc";
import {
  SEED_CLINICS,
  SEED_MESSAGES,
  SEED_PATIENTS,
  SEED_PROGRAMS,
  SEED_SESSIONS,
} from "./data/seedClinicData";
import type {
  AbaProgram,
  FamilyMessage,
  HomePracticeLog,
  Patient,
  PocModuleId,
  ProgramPhase,
  ProgramTemplate,
  SessionRecord,
} from "./types/clinical";

const STORAGE_KEY = "claraaba_poc_state_v2";

interface PersistedState {
  patients: Patient[];
  programs: AbaProgram[];
  sessions: SessionRecord[];
  messages: FamilyMessage[];
  homePractices: HomePracticeLog[];
  offlineQueueIds: string[];
}

function loadInitialState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        patients: SEED_PATIENTS,
        programs: SEED_PROGRAMS,
        sessions: SEED_SESSIONS,
        messages: SEED_MESSAGES,
        homePractices: [],
        offlineQueueIds: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      patients:
        Array.isArray(parsed.patients) && parsed.patients.length > 0
          ? parsed.patients
          : SEED_PATIENTS,
      programs:
        Array.isArray(parsed.programs) && parsed.programs.length > 0
          ? parsed.programs
          : SEED_PROGRAMS,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : SEED_SESSIONS,
      messages: Array.isArray(parsed.messages) ? parsed.messages : SEED_MESSAGES,
      homePractices: Array.isArray(parsed.homePractices) ? parsed.homePractices : [],
      offlineQueueIds: Array.isArray(parsed.offlineQueueIds)
        ? parsed.offlineQueueIds
        : [],
    };
  } catch {
    return {
      patients: SEED_PATIENTS,
      programs: SEED_PROGRAMS,
      sessions: SEED_SESSIONS,
      messages: SEED_MESSAGES,
      homePractices: [],
      offlineQueueIds: [],
    };
  }
}

export default function App() {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [selectedClinicId, setSelectedClinicId] = useState<string>(
    SEED_CLINICS[0].id
  );
  const [activePoc, setActivePoc] = useState<PocModuleId>("session");
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    () => loadInitialState().patients[0]?.id ?? "pac-lucas"
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sessionResetToken, setSessionResetToken] = useState(0);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in private browsing
    }
  }, [state]);

  const activeClinic =
    SEED_CLINICS.find((c) => c.id === selectedClinicId) ?? SEED_CLINICS[0];

  const clinicPatients = state.patients.filter(
    (p) => p.clinicId === activeClinic.id
  );
  const clinicSessions = state.sessions.filter(
    (s) => s.clinicId === activeClinic.id
  );

  const selectedPatient =
    clinicPatients.find((p) => p.id === selectedPatientId) ?? clinicPatients[0];

  const handleSelectClinic = (clinicId: string) => {
    setSelectedClinicId(clinicId);
    const firstPatient = state.patients.find((p) => p.clinicId === clinicId);
    if (firstPatient) {
      setSelectedPatientId(firstPatient.id);
    }
  };

  const pendingReviewCount = clinicSessions.filter(
    (s) => s.reviewStatus === "pending_review"
  ).length;

  const handleSaveSession = (newSession: SessionRecord, queuedOffline: boolean) => {
    setState((prev) => ({
      ...prev,
      sessions: [...prev.sessions, newSession],
      offlineQueueIds: queuedOffline
        ? [...prev.offlineQueueIds, newSession.id]
        : prev.offlineQueueIds,
    }));
  };

  const handleSyncOfflineQueue = () => {
    setState((prev) => ({
      ...prev,
      offlineQueueIds: [],
    }));
  };

  const handleApproveSession = (sessionId: string) => {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const timeHm = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;

    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              reviewStatus: "approved",
              approvedBy: "Dr. Carlos Eduardo Martins",
              approvedAt: todayIso,
              auditTrail: [
                ...s.auditTrail,
                {
                  id: `aud-${Date.now()}`,
                  timestamp: `${todayIso} ${timeHm}`,
                  actor: "Dr. Carlos Eduardo Martins",
                  action: "Assinatura do supervisor",
                  detail: "Sessão revisada e validada para convênio e família.",
                },
              ],
            }
          : s
      ),
    }));
  };

  const handleAdvanceProgramPhase = (
    programId: string,
    nextPhase: ProgramPhase
  ) => {
    setState((prev) => ({
      ...prev,
      programs: prev.programs.map((prog) =>
        prog.id === programId ? { ...prog, phase: nextPhase } : prog
      ),
    }));
  };

  const handleAddProgramFromTemplate = (
    patientId: string,
    template: ProgramTemplate
  ) => {
    const newProgram: AbaProgram = {
      id: `prog-${patientId}-${Date.now()}`,
      patientId,
      domain: template.domain,
      specialty: template.specialty,
      title: template.title,
      targetDescription: template.targetDescription,
      phase: "Linha de Base",
      masteryThresholdPct: template.masteryThresholdPct,
      homeTipPt: template.homeTipPt,
      homeTipEn: "",
    };

    setState((prev) => ({
      ...prev,
      programs: [...prev.programs, newProgram],
    }));
  };

  const handleToggleHomePractice = (programId: string) => {
    const todayIso = new Date().toISOString().slice(0, 10);
    setState((prev) => {
      const exists = prev.homePractices.some(
        (lp) => lp.programId === programId && lp.date === todayIso
      );
      return {
        ...prev,
        homePractices: exists
          ? prev.homePractices.filter(
              (lp) => !(lp.programId === programId && lp.date === todayIso)
            )
          : [...prev.homePractices, { programId, date: todayIso }],
      };
    });
  };

  const handleSendMessage = (patientId: string, text: string) => {
    const now = new Date();
    const sentAt = `${String(now.getDate()).padStart(2, "0")}/${String(
      now.getMonth() + 1
    ).padStart(2, "0")} · ${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;

    const patient = state.patients.find((p) => p.id === patientId);
    const newMsg: FamilyMessage = {
      id: `msg-${Date.now()}`,
      patientId,
      senderRole: "family",
      senderName: `${patient?.guardianName ?? "Responsável"}`,
      text,
      sentAt,
    };

    setState((prev) => ({
      ...prev,
      messages: [...prev.messages, newMsg],
    }));
  };

  const handleToggleConsent = (patientId: string) => {
    setState((prev) => ({
      ...prev,
      patients: prev.patients.map((p) =>
        p.id === patientId
          ? {
              ...p,
              consent: {
                ...p.consent,
                lgpdSigned: !p.consent.lgpdSigned,
                signedAt: new Date().toISOString().slice(0, 10),
              },
            }
          : p
      ),
    }));
  };

  const handleImportPatients = (newPatients: Patient[]) => {
    const defaultPrograms: AbaProgram[] = newPatients.map((pat) => ({
      id: `prog-${pat.id}-inicial`,
      patientId: pat.id,
      domain: "Comunicação Funcional",
      specialty: "ABA",
      title: "Mando Inicial e Contato Visual",
      targetDescription:
        "Programa inicial importado para coleta estruturada em sessão.",
      phase: "Linha de Base",
      masteryThresholdPct: 80,
      homeTipPt:
        "Observe os itens de maior interesse da criança e aguarde contato visual antes de entregar.",
      homeTipEn: "",
    }));

    setState((prev) => ({
      ...prev,
      patients: [...prev.patients, ...newPatients],
      programs: [...prev.programs, ...defaultPrograms],
    }));
    if (newPatients[0]) {
      setSelectedPatientId(newPatients[0].id);
    }
  };

  const handleResetDemoData = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    setState({
      patients: SEED_PATIENTS,
      programs: SEED_PROGRAMS,
      sessions: SEED_SESSIONS,
      messages: SEED_MESSAGES,
      homePractices: [],
      offlineQueueIds: [],
    });
    setSelectedClinicId(SEED_CLINICS[0].id);
    setSelectedPatientId(SEED_PATIENTS[0].id);
  };

  const handleStartNewSession = () => {
    setActivePoc("session");
    setSessionResetToken((t) => t + 1);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        activePoc={activePoc}
        onSelectPoc={setActivePoc}
        onStartNewSession={handleStartNewSession}
        onToggleMobileMenu={() => setMobileMenuOpen((o) => !o)}
      />

      <div className="flex-1 flex min-h-0">
        <Sidebar
          clinics={SEED_CLINICS}
          selectedClinicId={activeClinic.id}
          onSelectClinic={handleSelectClinic}
          patients={clinicPatients}
          selectedPatientId={selectedPatient?.id ?? ""}
          onSelectPatient={setSelectedPatientId}
          activePoc={activePoc}
          onSelectPoc={setActivePoc}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          pendingReviewCount={pendingReviewCount}
        />

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full">
          {activePoc === "session" && selectedPatient && (
            <SessionCollectorPoc
              clinicId={activeClinic.id}
              patient={selectedPatient}
              programs={state.programs}
              sessions={clinicSessions}
              onSaveSession={handleSaveSession}
              onApproveSession={handleApproveSession}
              offlineQueueCount={state.offlineQueueIds.length}
              onSyncOfflineQueue={handleSyncOfflineQueue}
              sessionResetToken={sessionResetToken}
            />
          )}

          {activePoc === "evolution" && selectedPatient && (
            <EvolutionReportsPoc
              patients={clinicPatients}
              selectedPatient={selectedPatient}
              programs={state.programs}
              sessions={clinicSessions}
              onAdvanceProgramPhase={handleAdvanceProgramPhase}
              onAddProgramFromTemplate={handleAddProgramFromTemplate}
            />
          )}

          {activePoc === "family" && selectedPatient && (
            <FamilyPortalPoc
              patient={selectedPatient}
              programs={state.programs}
              sessions={clinicSessions}
              messages={state.messages}
              homePractices={state.homePractices}
              onToggleHomePractice={handleToggleHomePractice}
              onSendMessage={handleSendMessage}
              onToggleConsent={handleToggleConsent}
            />
          )}

          {activePoc === "management" && (
            <ClinicManagementPoc
              clinic={activeClinic}
              patients={clinicPatients}
              sessions={clinicSessions}
              onImportPatients={handleImportPatients}
              onResetDemoData={handleResetDemoData}
            />
          )}
        </main>
      </div>
    </div>
  );
}
