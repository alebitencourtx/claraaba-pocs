import type {
  ClinicRoiInput,
  Patient,
  ProgramPhase,
  PromptLevel,
  SentinelFinding,
  SessionRecord,
  TrialEntry,
} from "../types/clinical";

export interface TrialMetrics {
  total: number;
  independent: number;
  prompted: number;
  errors: number;
  independencePct: number;
  avgLatencySec: number | null;
  byLevel: Record<PromptLevel, number>;
}

export function computeTrialMetrics(trials: TrialEntry[]): TrialMetrics {
  const byLevel: Record<PromptLevel, number> = {
    independent: 0,
    gestural: 0,
    verbal: 0,
    physical: 0,
    error: 0,
  };

  let latencySum = 0;
  let latencyCount = 0;

  for (const trial of trials) {
    byLevel[trial.prompt] += 1;
    if (typeof trial.latencySec === "number" && !Number.isNaN(trial.latencySec)) {
      latencySum += trial.latencySec;
      latencyCount += 1;
    }
  }

  const total = trials.length;
  const independent = byLevel.independent;
  const errors = byLevel.error;
  const prompted = byLevel.gestural + byLevel.verbal + byLevel.physical;
  const independencePct = total > 0 ? Math.round((independent / total) * 100) : 0;
  const avgLatencySec =
    latencyCount > 0 ? Number((latencySum / latencyCount).toFixed(1)) : null;

  return {
    total,
    independent,
    prompted,
    errors,
    independencePct,
    avgLatencySec,
    byLevel,
  };
}

export interface AuthorizationEvaluation {
  authorizedHours: number;
  consumedHours: number;
  remainingHours: number;
  utilizationPct: number;
  status: "nominal" | "warning" | "critical";
  label: string;
}

export function evaluateAuthorizationStatus(
  authorizedHours: number,
  consumedHours: number
): AuthorizationEvaluation {
  const safeAuth = Math.max(0, authorizedHours);
  const safeConsumed = Math.max(0, Number(consumedHours.toFixed(1)));
  const remainingHours = Math.max(0, Number((safeAuth - safeConsumed).toFixed(1)));
  const utilizationPct =
    safeAuth > 0 ? Math.round((safeConsumed / safeAuth) * 100) : 100;

  if (utilizationPct >= 100) {
    return {
      authorizedHours: safeAuth,
      consumedHours: safeConsumed,
      remainingHours,
      utilizationPct,
      status: "critical",
      label: "Saldo esgotado · Risco de glosa",
    };
  }

  if (utilizationPct >= 85) {
    return {
      authorizedHours: safeAuth,
      consumedHours: safeConsumed,
      remainingHours,
      utilizationPct,
      status: "warning",
      label: "Solicitar reautorização",
    };
  }

  return {
    authorizedHours: safeAuth,
    consumedHours: safeConsumed,
    remainingHours,
    utilizationPct,
    status: "nominal",
    label: "Autorização vigente",
  };
}

export interface MasteryCheckResult {
  achieved: boolean;
  latestPct: number;
  consecutiveAboveThreshold: number;
  recommendation: string;
  nextPhase: ProgramPhase;
}

export function checkMasteryCriteria(
  sessions: Pick<SessionRecord, "independencePct" | "phase">[],
  thresholdPct = 80,
  consecutiveRequired = 3
): MasteryCheckResult {
  if (sessions.length === 0) {
    return {
      achieved: false,
      latestPct: 0,
      consecutiveAboveThreshold: 0,
      recommendation: "Registre sessões iniciais para estabelecer linha de base.",
      nextPhase: "Linha de Base",
    };
  }

  const latest = sessions[sessions.length - 1];
  let streak = 0;
  for (let i = sessions.length - 1; i >= 0; i--) {
    if (sessions[i].independencePct >= thresholdPct) {
      streak += 1;
    } else {
      break;
    }
  }

  const achieved = streak >= consecutiveRequired;
  let nextPhase: ProgramPhase = latest.phase;
  let recommendation = "Manter protocolo atual e monitorar tendência.";

  if (achieved && latest.phase === "Intervenção") {
    nextPhase = "Generalização";
    recommendation = `Critério de ${thresholdPct}% atingido em ${streak} sessões seguidas. Recomenda-se avançar para Generalização.`;
  } else if (achieved && latest.phase === "Generalização") {
    nextPhase = "Dominado";
    recommendation = `Habilidade consolidada em ${streak} sessões de generalização. Pronta para manutenção.`;
  } else if (latest.phase === "Linha de Base" && sessions.length >= 2) {
    nextPhase = "Intervenção";
    recommendation = "Linha de base registrada. Liberado para iniciar fase de Intervenção.";
  }

  return {
    achieved,
    latestPct: latest.independencePct,
    consecutiveAboveThreshold: streak,
    recommendation,
    nextPhase,
  };
}

export interface SentinelAuditResult {
  passed: boolean;
  warningsCount: number;
  findings: SentinelFinding[];
}

/**
 * Coralia Sentinel-inspired pre-submission compliance audit for ABA documentation.
 * Flags gaps that commonly trigger insurance denials (glosas) before supervisor sign-off.
 */
export function runSentinelComplianceAudit(input: {
  trialsCount: number;
  durationMinutes: number;
  structuredSummary: string;
  clinicalObservations: string;
  behaviorsWithOccurrences: { behaviorName: string; antecedent?: string; consequence?: string }[];
}): SentinelAuditResult {
  const findings: SentinelFinding[] = [];

  if (input.trialsCount < 5) {
    findings.push({
      code: "LOW_TRIAL_DENSITY",
      severity: "warning",
      message: `Apenas ${input.trialsCount} tentativa(s) registrada(s). Convênios costumam exigir mínimo de 5 a 10 oportunidades por objetivo em sessões de ${input.durationMinutes} min.`,
    });
  } else {
    findings.push({
      code: "TRIAL_DENSITY_OK",
      severity: "ok",
      message: `Densidade de coleta adequada (${input.trialsCount} tentativas registradas).`,
    });
  }

  if (input.structuredSummary.trim().length < 25) {
    findings.push({
      code: "SHORT_CLINICAL_SUMMARY",
      severity: "warning",
      message: "Resumo evolutivo muito curto para auditoria TISS. Descreva objetivo trabalhado e resposta observada.",
    });
  } else {
    findings.push({
      code: "SUMMARY_OK",
      severity: "ok",
      message: "Resumo técnico objetivo preenchido para auditoria.",
    });
  }

  const missingAbc = input.behaviorsWithOccurrences.some(
    (b) => !b.antecedent?.trim() || !b.consequence?.trim()
  );
  if (input.behaviorsWithOccurrences.length > 0 && missingAbc) {
    findings.push({
      code: "MISSING_ABC_CONTEXT",
      severity: "warning",
      message: "Comportamento-alvo registrado sem Antecedente ou Consequência (modelo ABC). Complete antes da assinatura.",
    });
  } else if (input.behaviorsWithOccurrences.length > 0) {
    findings.push({
      code: "ABC_COMPLETE",
      severity: "ok",
      message: "Registro comportamental completo com Antecedente, Duração e Consequência.",
    });
  }

  if (input.clinicalObservations.trim().length < 15) {
    findings.push({
      code: "MISSING_PROMPT_NOTES",
      severity: "warning",
      message: "Detalhe o nível de ajuda/dicas (ABC) para justificar necessidade clínica contínua.",
    });
  }

  const warningsCount = findings.filter((f) => f.severity === "warning").length;
  return {
    passed: warningsCount === 0,
    warningsCount,
    findings,
  };
}

export interface DeterministicSoapDraft {
  structuredSummary: string;
  clinicalObservations: string;
  suggestedPhaseAction: string;
  parentFriendlyHighlight: string;
  soap: {
    subjective: string;
    objective: string;
    assessment: string;
    plan: string;
  };
}

export function buildDeterministicSoapDraft(input: {
  patientName: string;
  programTitle: string;
  phase: ProgramPhase;
  masteryThresholdPct: number;
  metrics: TrialMetrics;
  durationMinutes: number;
  behaviors: {
    behaviorName: string;
    occurrences: number;
    totalDurationSec: number;
    antecedent?: string;
    consequence?: string;
  }[];
  rawObservation: string;
}): DeterministicSoapDraft {
  const { patientName, programTitle, phase, masteryThresholdPct, metrics, durationMinutes, behaviors, rawObservation } = input;
  const activeBehaviors = behaviors.filter((b) => b.occurrences > 0);
  const latencyNote =
    metrics.avgLatencySec !== null
      ? ` Latência média de resposta: ${metrics.avgLatencySec}s.`
      : "";

  const behaviorText =
    activeBehaviors.length > 0
      ? activeBehaviors
          .map(
            (b) =>
              `${b.behaviorName}: ${b.occurrences} ocorrência(s) (${b.totalDurationSec}s)${
                b.antecedent ? `, antecedente "${b.antecedent}"` : ""
              }${b.consequence ? ` e consequência "${b.consequence}"` : ""}`
          )
          .join("; ")
      : "Sem registro de comportamentos interferentes durante o atendimento.";

  const obsClean = rawObservation.trim();
  const reachedTarget = metrics.independencePct >= masteryThresholdPct;

  const structuredSummary = `Sessão de ${durationMinutes} min no programa "${programTitle}" (${phase}), com ${metrics.total} tentativas registradas e ${metrics.independencePct}% de respostas independentes.${latencyNote}`;

  const clinicalObservations = [
    `Distribuição de ajudas: ${metrics.independent} independentes, ${metrics.byLevel.gestural} gestual, ${metrics.byLevel.verbal} verbal, ${metrics.byLevel.physical} física, ${metrics.errors} erro(s).`,
    `Eventos comportamentais: ${behaviorText}`,
    obsClean ? `Relato do aplicador: ${obsClean}` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const suggestedPhaseAction =
    metrics.total === 0
      ? "Registrar tentativas discretas ou duração na próxima sessão para acompanhar tendência."
      : reachedTarget
        ? `Desempenho acima do critério de ${masteryThresholdPct}%. Confirmar estabilidade nas próximas sessões para avaliar avanço de fase.`
        : `Manter fase de ${phase} com esvanecimento gradual de dicas (${metrics.prompted} respostas com apoio).`;

  const parentFriendlyHighlight =
    metrics.total > 0
      ? `${patientName} participou das atividades de ${programTitle} e alcançou ${metrics.independencePct}% de autonomia nas respostas desta sessão.`
      : `${patientName} concluiu o atendimento de hoje com acompanhamento estruturado da equipe.`;

  return {
    structuredSummary,
    clinicalObservations,
    suggestedPhaseAction,
    parentFriendlyHighlight,
    soap: {
      subjective: obsClean || `Paciente compareceu para atendimento de ${durationMinutes} minutos e participou da rotina estruturada.`,
      objective: `${metrics.total} tentativas (${metrics.independencePct}% independentes). ${behaviorText}`,
      assessment: reachedTarget
        ? `Desempenho igual ou superior ao critério estabelecido (${masteryThresholdPct}%), indicando boa aquisição na fase de ${phase}.`
        : `Em evolução na fase de ${phase}, ainda demandando suporte pontual para consolidação até ${masteryThresholdPct}%.`,
      plan: suggestedPhaseAction,
    },
  };
}

export interface ClinicRoiOutput {
  monthlySaasCostBrl: number;
  monthlySessionsTotal: number;
  monthlyHoursSaved: number;
  monthlyGlosaSavingsBrl: number;
  clinicalCapacityGainSessions: number;
}

export function calculateClinicRoi(input: ClinicRoiInput): ClinicRoiOutput {
  const therapists = Math.max(1, Math.round(input.therapistsCount));
  const patients = Math.max(1, Math.round(input.patientsCount));
  const weeklySessions = Math.max(1, input.sessionsPerTherapistPerWeek);
  const minsSaved = Math.max(0, input.minutesSavedPerSession);

  let monthlySaasCostBrl = therapists * 150;
  if (input.pricingModel === "per_patient") {
    monthlySaasCostBrl = patients * 79;
  } else if (input.pricingModel === "per_clinic") {
    // SessionABA-inspired flat clinic pricing adapted to BR
    monthlySaasCostBrl = 1200;
  }

  const monthlySessionsTotal = Math.round(therapists * weeklySessions * 4.33);
  const monthlyHoursSaved = Number(((monthlySessionsTotal * minsSaved) / 60).toFixed(1));
  const clinicalCapacityGainSessions = Math.floor((monthlyHoursSaved * 60) / 50);

  const monthlyRevenue = patients * Math.max(0, input.averageMonthlyRevenuePerPatientBrl);
  const denialRate = Math.max(0, Math.min(30, input.monthlyDenialRateBeforePct)) / 100;
  const monthlyGlosaSavingsBrl = Math.round(monthlyRevenue * denialRate * 0.65);

  return {
    monthlySaasCostBrl,
    monthlySessionsTotal,
    monthlyHoursSaved,
    monthlyGlosaSavingsBrl,
    clinicalCapacityGainSessions,
  };
}

export interface CsvImportResult {
  imported: Patient[];
  errors: string[];
}

export function parsePatientCsv(csvText: string, clinicId = "clinic-desenvolver"): CsvImportResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      imported: [],
      errors: ["O arquivo CSV precisa de cabeçalho e pelo menos uma linha de paciente."],
    };
  }

  const imported: Patient[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim());
    if (cols.length < 5) {
      errors.push(`Linha ${i + 1}: esperado mínimo 5 colunas (Nome,Idade,Diagnóstico,Responsável,Convênio,Horas).`);
      continue;
    }

    const [name, ageRaw, diagnosis, guardianName, insurer, hoursRaw] = cols;
    const ageYears = Number.parseInt(ageRaw, 10);
    const authorizedHours = Number.parseFloat(hoursRaw ?? "40");

    if (!name || Number.isNaN(ageYears) || ageYears < 1 || ageYears > 99) {
      errors.push(`Linha ${i + 1}: nome ou idade inválida ("${ageRaw}").`);
      continue;
    }

    imported.push({
      id: `pac-csv-${Date.now()}-${i}`,
      clinicId,
      name,
      ageYears,
      diagnosis: diagnosis || "TEA",
      guardianName: guardianName || "Responsável Legal",
      assignedTherapist: "Dra. Ana Paula Ribeiro",
      supervisorName: "Dr. Carlos Eduardo Martins",
      authorization: {
        insurer: insurer || "Particular",
        authorizationCode: `IMP-${1000 + i}`,
        authorizedHours: Number.isNaN(authorizedHours) ? 40 : authorizedHours,
        consumedHoursBase: 0,
        renewalDate: "2026-12-30",
      },
      consent: {
        lgpdSigned: true,
        guardianName: guardianName || "Responsável Legal",
        signedAt: new Date().toISOString().slice(0, 10),
        scope: "Coleta de dados clínicos ABA e relatórios para responsáveis/convênio",
      },
    });
  }

  return { imported, errors };
}

export function exportSessionsToCsv(
  patients: Patient[],
  sessions: SessionRecord[]
): string {
  const patientMap = new Map(patients.map((p) => [p.id, p]));
  const header = [
    "Data",
    "Paciente",
    "Convenio",
    "Terapeuta",
    "Duracao_Min",
    "Fase",
    "Tentativas",
    "Independencia_Pct",
    "Latencia_Media_s",
    "Status_Revisao",
  ].join(",");

  const rows = sessions.map((s) => {
    const patient = patientMap.get(s.patientId);
    const escape = (val: string | number) =>
      `"${String(val).replaceAll('"', '""')}"`;

    return [
      escape(s.date),
      escape(patient?.name ?? s.patientId),
      escape(patient?.authorization.insurer ?? "N/A"),
      escape(s.therapistName),
      s.durationMinutes,
      escape(s.phase),
      s.trials.length,
      s.independencePct,
      s.avgLatencySec ?? "",
      escape(s.reviewStatus === "approved" ? "Aprovada" : "Aguardando Revisão"),
    ].join(",");
  });

  return [header, ...rows].join("\n");
}
