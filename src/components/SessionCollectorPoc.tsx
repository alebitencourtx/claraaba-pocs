import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileCheck2,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Square,
  Undo2,
  Wifi,
  WifiOff,
} from "lucide-react";
import type {
  AbaProgram,
  BehaviorLog,
  Patient,
  PromptLevel,
  SessionRecord,
  TrialEntry,
} from "../types/clinical";
import {
  buildDeterministicSoapDraft,
  computeTrialMetrics,
  runSentinelComplianceAudit,
} from "../utils/abaMetrics";

interface SessionCollectorPocProps {
  clinicId: string;
  patient: Patient;
  programs: AbaProgram[];
  sessions: SessionRecord[];
  onSaveSession: (session: SessionRecord, queuedOffline: boolean) => void;
  onApproveSession: (sessionId: string) => void;
  offlineQueueCount: number;
  onSyncOfflineQueue: () => void;
  sessionResetToken: number;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const PROMPT_BUTTONS: {
  level: PromptLevel;
  shortLabel: string;
  label: string;
  classes: string;
}[] = [
  {
    level: "independent",
    shortLabel: "+",
    label: "Independente",
    classes: "bg-teal-700 hover:bg-teal-800 text-white border-teal-800",
  },
  {
    level: "gestural",
    shortLabel: "G",
    label: "Dica Gestual",
    classes: "bg-white hover:bg-slate-50 text-slate-900 border-slate-300",
  },
  {
    level: "verbal",
    shortLabel: "V",
    label: "Dica Verbal",
    classes: "bg-white hover:bg-slate-50 text-slate-900 border-slate-300",
  },
  {
    level: "physical",
    shortLabel: "F",
    label: "Ajuda Física",
    classes: "bg-white hover:bg-slate-50 text-slate-900 border-slate-300",
  },
  {
    level: "error",
    shortLabel: "-",
    label: "Sem Resposta / Erro",
    classes: "bg-rose-50 hover:bg-rose-100 text-rose-900 border-rose-200",
  },
];

const ANTECEDENTS = [
  "Solicitação de tarefa",
  "Transição de atividade",
  "Atraso no reforço",
  "Negação de item",
];

const CONSEQUENCES = [
  "Redirecionamento visual",
  "Pausa breve programada",
  "Reforço diferencial",
  "Extinção planejada",
];

const SAMPLE_OBSERVATIONS = [
  {
    label: "Exemplo: evolução positiva",
    text: "Lucas pediu água e bolha de sabão usando frases de duas palavras espontaneamente durante a brincadeira no tapete, mantendo contato visual. Apenas uma dica gestual na primeira tentativa.",
  },
  {
    label: "Exemplo: fuga em transição",
    text: "Na troca de atividade para a mesa, apresentou episódio curto de fuga de demanda. Após redirecionamento com quadro visual, retomou os pedidos com ajuda verbal leve.",
  },
];

export function SessionCollectorPoc({
  clinicId,
  patient,
  programs,
  sessions,
  onSaveSession,
  onApproveSession,
  offlineQueueCount,
  onSyncOfflineQueue,
  sessionResetToken,
}: SessionCollectorPocProps) {
  const patientPrograms = programs.filter((p) => p.patientId === patient.id);
  const [selectedProgramId, setSelectedProgramId] = useState<string>(
    patientPrograms[0]?.id ?? ""
  );

  useEffect(() => {
    const first = programs.find((p) => p.patientId === patient.id);
    setSelectedProgramId(first?.id ?? "");
  }, [patient.id, programs]);

  // Offline mode (TallyFlex-inspired)
  const [offlineMode, setOfflineMode] = useState(false);

  // Live session timer + trial latency measurement
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const lastTrialTimeRef = useRef<number>(Date.now());

  // Trial-by-trial capture
  const [trials, setTrials] = useState<TrialEntry[]>([]);

  // BORIS-inspired ABC behavior logs + live duration stopwatch
  const [behaviors, setBehaviors] = useState<BehaviorLog[]>([
    {
      id: "beh-fuga",
      behaviorName: "Fuga de demanda",
      occurrences: 0,
      totalDurationSec: 0,
      antecedent: ANTECEDENTS[1],
      consequence: CONSEQUENCES[0],
      context: "Atividade de mesa",
    },
    {
      id: "beh-estereotipia",
      behaviorName: "Estereotipia motora",
      occurrences: 0,
      totalDurationSec: 0,
      antecedent: ANTECEDENTS[2],
      consequence: CONSEQUENCES[2],
      context: "Ambiente natural",
    },
  ]);
  const [activeBehaviorId, setActiveBehaviorId] = useState<string | null>(null);
  const [activeBehaviorSec, setActiveBehaviorSec] = useState(0);

  // Voice dictation + deterministic SOAP structuring
  const [rawObservation, setRawObservation] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [structuredSummary, setStructuredSummary] = useState("");
  const [clinicalObservations, setClinicalObservations] = useState("");
  const [suggestedPhaseAction, setSuggestedPhaseAction] = useState("");
  const [parentFriendlyHighlight, setParentFriendlyHighlight] = useState("");
  const [soapSubjective, setSoapSubjective] = useState("");
  const [soapObjective, setSoapObjective] = useState("");
  const [soapAssessment, setSoapAssessment] = useState("");
  const [soapPlan, setSoapPlan] = useState("");
  const [draftGenerated, setDraftGenerated] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (sessionResetToken > 0) {
      setTrials([]);
      setElapsedSec(0);
      setTimerRunning(true);
      lastTrialTimeRef.current = Date.now();
      setActiveBehaviorId(null);
      setActiveBehaviorSec(0);
      setRawObservation("");
      setStructuredSummary("");
      setClinicalObservations("");
      setSuggestedPhaseAction("");
      setParentFriendlyHighlight("");
      setSoapSubjective("");
      setSoapObjective("");
      setSoapAssessment("");
      setSoapPlan("");
      setDraftGenerated(false);
      setFormError(null);
      setSaveFeedback("Nova sessão iniciada. Registre as tentativas em tempo real.");
      setBehaviors([
        {
          id: "beh-fuga",
          behaviorName: "Fuga de demanda",
          occurrences: 0,
          totalDurationSec: 0,
          antecedent: ANTECEDENTS[1],
          consequence: CONSEQUENCES[0],
          context: "Atividade de mesa",
        },
        {
          id: "beh-estereotipia",
          behaviorName: "Estereotipia motora",
          occurrences: 0,
          totalDurationSec: 0,
          antecedent: ANTECEDENTS[2],
          consequence: CONSEQUENCES[2],
          context: "Ambiente natural",
        },
      ]);
    }
  }, [sessionResetToken]);

  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerRunning]);

  useEffect(() => {
    if (!activeBehaviorId) return;
    const interval = window.setInterval(() => {
      setActiveBehaviorSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeBehaviorId]);

  const activeProgram =
    patientPrograms.find((p) => p.id === selectedProgramId) ?? patientPrograms[0];
  const metrics = computeTrialMetrics(trials);
  const patientSessions = sessions
    .filter((s) => s.patientId === patient.id)
    .slice()
    .reverse();

  const durationMinutes = Math.max(25, Math.round(elapsedSec / 60) || 50);
  const activeBehaviorsWithHits = behaviors.filter((b) => b.occurrences > 0);

  const complianceAudit = runSentinelComplianceAudit({
    trialsCount: metrics.total,
    durationMinutes,
    structuredSummary,
    clinicalObservations,
    behaviorsWithOccurrences: activeBehaviorsWithHits,
  });

  const formattedTime = `${String(Math.floor(elapsedSec / 60)).padStart(2, "0")}:${String(
    elapsedSec % 60
  ).padStart(2, "0")}`;

  const handleRecordTrial = (prompt: PromptLevel) => {
    setFormError(null);
    setSaveFeedback(null);
    const nowMs = Date.now();
    const rawDeltaSec = Math.round((nowMs - lastTrialTimeRef.current) / 1000);
    const latencySec = trials.length === 0 ? 2 : Math.max(1, Math.min(30, rawDeltaSec));
    lastTrialTimeRef.current = nowMs;

    if (!timerRunning && elapsedSec === 0) {
      setTimerRunning(true);
    }
    const now = new Date();
    const timestamp = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;

    setTrials((prev) => [
      ...prev,
      { id: `tr-${nowMs}-${prev.length + 1}`, prompt, timestamp, latencySec },
    ]);
  };

  const handleUndoTrial = () => {
    setTrials((prev) => prev.slice(0, -1));
  };

  const handleToggleBehaviorStopwatch = (id: string) => {
    if (activeBehaviorId === id) {
      const recordedSec = Math.max(1, activeBehaviorSec);
      setBehaviors((prev) =>
        prev.map((b) =>
          b.id === id
            ? {
                ...b,
                occurrences: b.occurrences + 1,
                totalDurationSec: b.totalDurationSec + recordedSec,
              }
            : b
        )
      );
      setActiveBehaviorId(null);
      setActiveBehaviorSec(0);
    } else {
      setActiveBehaviorId(id);
      setActiveBehaviorSec(0);
    }
  };

  const handleQuickBehavior = (id: string, addDurationSec: number) => {
    setBehaviors((prev) =>
      prev.map((b) =>
        b.id === id
          ? {
              ...b,
              occurrences: b.occurrences + 1,
              totalDurationSec: b.totalDurationSec + addDurationSec,
            }
          : b
      )
    );
  };

  const handleUpdateBehaviorAbc = (
    id: string,
    field: "antecedent" | "consequence",
    value: string
  ) => {
    setBehaviors((prev) =>
      prev.map((b) => (b.id === id ? { ...b, [field]: value } : b))
    );
  };

  const handleToggleVoiceCapture = () => {
    setVoiceMessage(null);
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ??
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        }
      ).webkitSpeechRecognition;

    if (!SpeechCtor) {
      setVoiceMessage(
        "Ditado por voz não disponível neste navegador. Use o campo de texto ou os exemplos rápidos."
      );
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = "pt-BR";
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript ?? "";
        if (transcript) {
          setRawObservation((prev) =>
            prev.trim() ? `${prev.trim()} ${transcript}` : transcript
          );
        }
      };
      recognition.onerror = () => {
        setIsListening(false);
        setVoiceMessage("Não foi possível captar áudio do microfone. Digite a observação abaixo.");
      };
      recognition.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setVoiceMessage("Erro ao iniciar microfone. Digite a observação manualmente.");
    }
  };

  const handleBuildStructuredSoap = () => {
    setFormError(null);
    if (trials.length === 0 && !rawObservation.trim()) {
      setFormError(
        "Registre ao menos 1 tentativa ou escreva uma observação antes de estruturar a nota SOAP."
      );
      return;
    }

    const draft = buildDeterministicSoapDraft({
      patientName: patient.name,
      programTitle: activeProgram?.title ?? "Programa ABA",
      phase: activeProgram?.phase ?? "Intervenção",
      masteryThresholdPct: activeProgram?.masteryThresholdPct ?? 80,
      metrics,
      durationMinutes,
      behaviors,
      rawObservation,
    });

    setStructuredSummary(draft.structuredSummary);
    setClinicalObservations(draft.clinicalObservations);
    setSuggestedPhaseAction(draft.suggestedPhaseAction);
    setParentFriendlyHighlight(draft.parentFriendlyHighlight);
    setSoapSubjective(draft.soap.subjective);
    setSoapObjective(draft.soap.objective);
    setSoapAssessment(draft.soap.assessment);
    setSoapPlan(draft.soap.plan);
    setDraftGenerated(true);
  };

  const handleSave = (approveImmediately: boolean) => {
    setFormError(null);
    if (!activeProgram) {
      setFormError("Selecione um programa terapêutico ativo.");
      return;
    }
    if (trials.length === 0 && !rawObservation.trim()) {
      setFormError(
        "Registre pelo menos 1 tentativa ou uma observação clínica para salvar a sessão."
      );
      return;
    }

    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const timeHm = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;

    const autoDraft = buildDeterministicSoapDraft({
      patientName: patient.name,
      programTitle: activeProgram.title,
      phase: activeProgram.phase,
      masteryThresholdPct: activeProgram.masteryThresholdPct,
      metrics,
      durationMinutes,
      behaviors,
      rawObservation,
    });

    const auditTrail = [
      {
        id: `aud-${Date.now()}-1`,
        timestamp: `${todayIso} ${timeHm}`,
        actor: patient.assignedTherapist,
        action: offlineMode ? "Coleta offline salva localmente" : "Registro de sessão",
        detail: `${trials.length} tentativas (${metrics.independencePct}% indep.) e ${activeBehaviorsWithHits.length} evento(s) ABC.`,
      },
    ];

    if (approveImmediately) {
      auditTrail.push({
        id: `aud-${Date.now()}-2`,
        timestamp: `${todayIso} ${timeHm}`,
        actor: patient.supervisorName,
        action: "Assinatura clínica imediata",
        detail: complianceAudit.passed
          ? "Auditoria documental aprovada sem pendências."
          : `Assinado com ${complianceAudit.warningsCount} alerta(s) de auditoria revisado(s).`,
      });
    }

    const newSession: SessionRecord = {
      id: `ses-${Date.now()}`,
      clinicId,
      patientId: patient.id,
      programId: activeProgram.id,
      therapistName: patient.assignedTherapist,
      date: todayIso,
      durationMinutes,
      phase: activeProgram.phase,
      trials: [...trials],
      independencePct: metrics.independencePct,
      avgLatencySec: metrics.avgLatencySec ?? undefined,
      behaviors: activeBehaviorsWithHits,
      rawObservation: rawObservation.trim() || "Registro rápido por toque em sessão.",
      structuredSummary: structuredSummary.trim() || autoDraft.structuredSummary,
      clinicalObservations: clinicalObservations.trim() || autoDraft.clinicalObservations,
      suggestedPhaseAction: suggestedPhaseAction.trim() || autoDraft.suggestedPhaseAction,
      parentFriendlyHighlight:
        parentFriendlyHighlight.trim() || autoDraft.parentFriendlyHighlight,
      soap: {
        subjective: soapSubjective.trim() || autoDraft.soap.subjective,
        objective: soapObjective.trim() || autoDraft.soap.objective,
        assessment: soapAssessment.trim() || autoDraft.soap.assessment,
        plan: soapPlan.trim() || autoDraft.soap.plan,
      },
      reviewStatus: approveImmediately ? "approved" : "pending_review",
      approvedBy: approveImmediately ? patient.supervisorName : undefined,
      approvedAt: approveImmediately ? todayIso : undefined,
      auditTrail,
    };

    onSaveSession(newSession, offlineMode);
    setTrials([]);
    setElapsedSec(0);
    setTimerRunning(false);
    setActiveBehaviorId(null);
    setActiveBehaviorSec(0);
    setRawObservation("");
    setStructuredSummary("");
    setClinicalObservations("");
    setSuggestedPhaseAction("");
    setParentFriendlyHighlight("");
    setSoapSubjective("");
    setSoapObjective("");
    setSoapAssessment("");
    setSoapPlan("");
    setDraftGenerated(false);
    setBehaviors((prev) =>
      prev.map((b) => ({ ...b, occurrences: 0, totalDurationSec: 0 }))
    );

    setSaveFeedback(
      offlineMode
        ? "Sessão salva na fila local offline do dispositivo. Sincronize quando houver rede."
        : approveImmediately
          ? "Sessão assinada e incorporada ao prontuário longitudinal e saldo do convênio."
          : "Sessão salva e enviada para revisão do supervisor clínico."
    );
  };

  return (
    <div className="space-y-6">
      {/* Contextual Patient Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <div className="text-xs text-slate-500">
            Coleta em Sessão · Registro por toque, latência e eventos ABC
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            {patient.name}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {patient.diagnosis} · {patient.ageYears} anos · Convênio{" "}
            {patient.authorization.insurer} · Resp. {patient.guardianName}
          </p>
        </div>

        {/* Program + Timer + Offline Switch */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setOfflineMode((o) => !o)}
            aria-pressed={offlineMode}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
              offlineMode
                ? "bg-amber-50 text-amber-900 border-amber-300"
                : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
            }`}
          >
            {offlineMode ? (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                Modo Offline ({offlineQueueCount} na fila)
              </>
            ) : (
              <>
                <Wifi className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                Sincronizado {offlineQueueCount > 0 ? `(${offlineQueueCount} pendentes)` : ""}
              </>
            )}
          </button>

          {!offlineMode && offlineQueueCount > 0 && (
            <button
              type="button"
              onClick={onSyncOfflineQueue}
              className="px-3 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
            >
              Sincronizar fila ({offlineQueueCount})
            </button>
          )}

          <div>
            <label htmlFor="active-program-select" className="sr-only">
              Programa terapêutico ativo
            </label>
            <select
              id="active-program-select"
              value={activeProgram?.id ?? ""}
              onChange={(e) => setSelectedProgramId(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
            >
              {patientPrograms.map((prog) => (
                <option key={prog.id} value={prog.id}>
                  [{prog.specialty}] {prog.title} ({prog.phase})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-lg">
            <Clock className="w-4 h-4 text-slate-500" aria-hidden="true" />
            <span
              className="font-mono text-sm font-semibold text-slate-900 tabular-nums"
              aria-label="Tempo decorrido da sessão"
            >
              {formattedTime}
            </span>
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              aria-label={timerRunning ? "Pausar cronômetro" : "Iniciar cronômetro"}
              className="p-1.5 rounded text-slate-700 hover:bg-slate-100"
            >
              {timerRunning ? (
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setElapsedSec(0);
              }}
              aria-label="Zerar cronômetro"
              className="p-1.5 rounded text-slate-500 hover:bg-slate-100"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {saveFeedback && (
        <div
          role="status"
          className="flex items-center gap-2.5 px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-900"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>{saveFeedback}</span>
        </div>
      )}

      {formError && (
        <div
          role="alert"
          className="flex items-center gap-2.5 px-4 py-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-900"
        >
          <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      {/* Main Two-Column Clinical Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Tactile Trial Collector & BORIS-style ABC Behaviors */}
        <section
          aria-label="Registro rápido de tentativas"
          className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {activeProgram?.title ?? "Selecione um programa"}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {activeProgram?.specialty} · {activeProgram?.domain} · Fase:{" "}
                {activeProgram?.phase} · Critério: {activeProgram?.masteryThresholdPct ?? 80}%
              </p>
            </div>
            <div className="text-right">
              <div
                className="font-mono text-3xl font-bold text-teal-700 tabular-nums"
                data-testid="live-independence-pct"
              >
                {metrics.independencePct}%
              </div>
              <div
                className="text-xs text-slate-500 tabular-nums"
                data-testid="live-trial-count"
              >
                {metrics.total} {metrics.total === 1 ? "tentativa" : "tentativas"}
                {metrics.avgLatencySec !== null
                  ? ` · ${metrics.avgLatencySec}s latência`
                  : ""}
              </div>
            </div>
          </div>

          <p className="text-sm text-slate-600 pb-4 border-b border-slate-100">
            {activeProgram?.targetDescription}
          </p>

          {/* Large Touch-First Response Buttons */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-700">
                Registrar tentativa por toque rápido
              </span>
              <button
                type="button"
                onClick={handleUndoTrial}
                disabled={trials.length === 0}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-40 disabled:pointer-events-none"
              >
                <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                Desfazer última
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {PROMPT_BUTTONS.map((btn) => (
                <button
                  key={btn.level}
                  type="button"
                  onClick={() => handleRecordTrial(btn.level)}
                  className={`min-h-[68px] px-3 py-3 border rounded-lg flex flex-col items-center justify-center gap-1 transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-teal-700 ${btn.classes}`}
                >
                  <span className="font-mono text-lg font-bold leading-none">
                    {btn.shortLabel}
                  </span>
                  <span className="text-xs font-medium text-center leading-tight">
                    {btn.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Prompt Breakdown Strip */}
          <div className="pt-4 border-t border-slate-100 grid grid-cols-5 gap-2 text-center">
            <div>
              <div className="font-mono text-base font-semibold text-teal-700 tabular-nums">
                {metrics.byLevel.independent}
              </div>
              <div className="text-[11px] text-slate-500">Indep.</div>
            </div>
            <div>
              <div className="font-mono text-base font-semibold text-slate-800 tabular-nums">
                {metrics.byLevel.gestural}
              </div>
              <div className="text-[11px] text-slate-500">Gestual</div>
            </div>
            <div>
              <div className="font-mono text-base font-semibold text-slate-800 tabular-nums">
                {metrics.byLevel.verbal}
              </div>
              <div className="text-[11px] text-slate-500">Verbal</div>
            </div>
            <div>
              <div className="font-mono text-base font-semibold text-slate-800 tabular-nums">
                {metrics.byLevel.physical}
              </div>
              <div className="text-[11px] text-slate-500">Física</div>
            </div>
            <div>
              <div className="font-mono text-base font-semibold text-rose-700 tabular-nums">
                {metrics.byLevel.error}
              </div>
              <div className="text-[11px] text-slate-500">Erro</div>
            </div>
          </div>

          {/* BORIS-Inspired Target Behavior Frequency, Duration Stopwatch & ABC */}
          <div className="pt-4 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-slate-700 mb-3">
              Observação Comportamental (Frequência, Duração e Contexto ABC)
            </h3>
            <div className="divide-y divide-slate-100">
              {behaviors.map((beh) => {
                const isRunning = activeBehaviorId === beh.id;
                return (
                  <div key={beh.id} className="py-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium text-slate-900">
                          {beh.behaviorName}
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          {beh.occurrences} ocorrências · {beh.totalDurationSec}s acumulados
                          {isRunning ? ` · gravando ${activeBehaviorSec}s` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleBehaviorStopwatch(beh.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                            isRunning
                              ? "bg-rose-600 text-white hover:bg-rose-700"
                              : "bg-teal-50 text-teal-900 hover:bg-teal-100 border border-teal-200"
                          }`}
                        >
                          {isRunning ? (
                            <>
                              <Square className="w-3 h-3" aria-hidden="true" />
                              Encerrar ({activeBehaviorSec}s)
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3" aria-hidden="true" />
                              Cronometrar episódio
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickBehavior(beh.id, 15)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                        >
                          +1 (15s)
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label
                          htmlFor={`ant-${beh.id}`}
                          className="block text-[11px] text-slate-500 mb-1"
                        >
                          Antecedente (A)
                        </label>
                        <select
                          id={`ant-${beh.id}`}
                          value={beh.antecedent ?? ANTECEDENTS[0]}
                          onChange={(e) =>
                            handleUpdateBehaviorAbc(beh.id, "antecedent", e.target.value)
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-teal-700"
                        >
                          {ANTECEDENTS.map((a) => (
                            <option key={a} value={a}>
                              {a}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor={`con-${beh.id}`}
                          className="block text-[11px] text-slate-500 mb-1"
                        >
                          Consequência (C)
                        </label>
                        <select
                          id={`con-${beh.id}`}
                          value={beh.consequence ?? CONSEQUENCES[0]}
                          onChange={(e) =>
                            handleUpdateBehaviorAbc(beh.id, "consequence", e.target.value)
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-teal-700"
                        >
                          {CONSEQUENCES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right: Deterministic SOAP Structuring + Compliance Audit + Human Sign-off */}
        <section
          aria-label="Documentação SOAP e auditoria de prontuário"
          className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Evolução SOAP e Auditoria Clínica
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Estruturação automática pelos dados coletados, com revisão obrigatória do profissional.
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleVoiceCapture}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                isListening
                  ? "bg-rose-600 text-white border-rose-700"
                  : "bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100"
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                  Parar Ditado
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                  Ditar por Voz
                </>
              )}
            </button>
          </div>

          {voiceMessage && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              {voiceMessage}
            </p>
          )}

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label
                htmlFor="raw-observation-textarea"
                className="text-xs font-semibold text-slate-700"
              >
                Relato da sessão
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {SAMPLE_OBSERVATIONS.map((sample, idx) => (
                  <span key={sample.label} className="inline-flex items-center gap-2">
                    {idx > 0 && (
                      <span className="text-slate-300 text-xs" aria-hidden="true">
                        ·
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setRawObservation(sample.text)}
                      className="text-[11px] font-medium text-teal-800 hover:underline"
                    >
                      {sample.label}
                    </button>
                  </span>
                ))}
              </div>
            </div>
            <textarea
              id="raw-observation-textarea"
              rows={2}
              value={rawObservation}
              onChange={(e) => setRawObservation(e.target.value)}
              placeholder="Fale ou digite o que ocorreu na sessão (motivadores, transições, respostas)..."
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:bg-white"
            />
          </div>

          <button
            type="button"
            onClick={handleBuildStructuredSoap}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors"
          >
            <FileCheck2 className="w-4 h-4 text-teal-700" aria-hidden="true" />
            Gerar Rascunho Estruturado (SOAP)
          </button>

          {/* Editable SOAP & Human Review Fields */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800">
                Revisão Clínica Obrigatória
              </span>
              <span className="text-xs text-amber-800 font-medium whitespace-nowrap">
                {draftGenerated
                  ? "Rascunho preenchido · Revisar"
                  : "Preenchimento manual ou estruturado"}
              </span>
            </div>

            <div>
              <label
                htmlFor="structured-summary-input"
                className="block text-xs text-slate-600 mb-1"
              >
                Resumo evolutivo da sessão
              </label>
              <textarea
                id="structured-summary-input"
                rows={2}
                value={structuredSummary}
                onChange={(e) => setStructuredSummary(e.target.value)}
                placeholder="Resumo técnico revisado pelo profissional..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="soap-objective-input"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  O · Objetivo (Métricas)
                </label>
                <input
                  id="soap-objective-input"
                  type="text"
                  value={soapObjective}
                  onChange={(e) => setSoapObjective(e.target.value)}
                  placeholder="Tentativas e comportamentos..."
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label
                  htmlFor="soap-plan-input"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  P · Plano (Próxima sessão)
                </label>
                <input
                  id="soap-plan-input"
                  type="text"
                  value={soapPlan}
                  onChange={(e) => setSoapPlan(e.target.value)}
                  placeholder="Ajuste de dicas ou fase..."
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="clinical-abc-input"
                className="block text-xs text-slate-600 mb-1"
              >
                Observação ABC e Dicas
              </label>
              <input
                id="clinical-abc-input"
                type="text"
                value={clinicalObservations}
                onChange={(e) => setClinicalObservations(e.target.value)}
                placeholder="Antecedente, comportamento e nível de ajuda..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label
                htmlFor="parent-highlight-input"
                className="block text-xs text-slate-600 mb-1"
              >
                Destaque para Portal da Família
              </label>
              <input
                id="parent-highlight-input"
                type="text"
                value={parentFriendlyHighlight}
                onChange={(e) => setParentFriendlyHighlight(e.target.value)}
                placeholder="Mensagem acessível para os responsáveis..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-teal-700"
              />
            </div>

            {/* Deterministic Pre-Submission Compliance Audit */}
            <div
              className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                complianceAudit.passed
                  ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                  : "bg-amber-50/70 border-amber-200 text-amber-900"
              }`}
              data-testid="compliance-audit-panel"
            >
              <div className="font-semibold flex items-center gap-1.5">
                {complianceAudit.passed ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    Auditoria Documental: Pronta para convênio
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                    Auditoria Documental: {complianceAudit.warningsCount} ponto(s) de atenção
                  </>
                )}
              </div>
              <ul className="space-y-0.5 text-[11px] opacity-90">
                {complianceAudit.findings.slice(0, 3).map((f) => (
                  <li key={f.code}>• {f.message}</li>
                ))}
              </ul>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => handleSave(true)}
                className="flex-1 px-4 py-2.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
              >
                Aprovar e Salvar Sessão
              </button>
              <button
                type="button"
                onClick={() => handleSave(false)}
                className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                Enviar para Supervisor
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Patient Recent Session Ledger */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-bold text-slate-900 mb-4">
          Histórico recente de sessões · {patient.name}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-2.5 pr-4">Data</th>
                <th className="py-2.5 pr-4">Fase</th>
                <th className="py-2.5 pr-4 text-right">Tentativas</th>
                <th className="py-2.5 pr-4 text-right">Independência</th>
                <th className="py-2.5 pr-4">Resumo clínico</th>
                <th className="py-2.5 text-right">Governança</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {patientSessions.map((ses) => (
                <tr key={ses.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                    {ses.date}
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-700 whitespace-nowrap">
                    {ses.phase}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                    {ses.trials.length}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-xs font-semibold text-teal-800 tabular-nums">
                    {ses.independencePct}%
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-600 max-w-md">
                    {ses.structuredSummary}
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    {ses.reviewStatus === "approved" ? (
                      <span className="text-xs font-medium text-emerald-700">
                        Assinada
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onApproveSession(ses.id)}
                        className="px-2.5 py-1 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded transition-colors"
                      >
                        Aprovar agora
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
