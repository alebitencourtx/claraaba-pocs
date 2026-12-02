import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDeterministicSoapDraft,
  calculateClinicRoi,
  checkMasteryCriteria,
  computeTrialMetrics,
  evaluateAuthorizationStatus,
  exportSessionsToCsv,
  parsePatientCsv,
  runSentinelComplianceAudit,
} from "./abaMetrics";
import type { Patient, SessionRecord, TrialEntry } from "../types/clinical";

test("computeTrialMetrics calculates percentages, prompt counts, and average latency", () => {
  const trials: TrialEntry[] = [
    { id: "1", prompt: "independent", timestamp: "10:00", latencySec: 2 },
    { id: "2", prompt: "independent", timestamp: "10:01", latencySec: 4 },
    { id: "3", prompt: "independent", timestamp: "10:02", latencySec: 3 },
    { id: "4", prompt: "gestural", timestamp: "10:03" },
    { id: "5", prompt: "error", timestamp: "10:04" },
  ];

  const metrics = computeTrialMetrics(trials);
  assert.equal(metrics.total, 5);
  assert.equal(metrics.independent, 3);
  assert.equal(metrics.prompted, 1);
  assert.equal(metrics.errors, 1);
  assert.equal(metrics.independencePct, 60);
  assert.equal(metrics.avgLatencySec, 3);
});

test("computeTrialMetrics handles empty trial list safely", () => {
  const metrics = computeTrialMetrics([]);
  assert.equal(metrics.total, 0);
  assert.equal(metrics.independencePct, 0);
  assert.equal(metrics.avgLatencySec, null);
});

test("evaluateAuthorizationStatus flags warning at >=85% and critical at 100%", () => {
  const nominal = evaluateAuthorizationStatus(40, 20);
  assert.equal(nominal.status, "nominal");
  assert.equal(nominal.remainingHours, 20);

  const warning = evaluateAuthorizationStatus(40, 35);
  assert.equal(warning.status, "warning");
  assert.equal(warning.utilizationPct, 88);

  const critical = evaluateAuthorizationStatus(40, 42);
  assert.equal(critical.status, "critical");
  assert.equal(critical.remainingHours, 0);
});

test("checkMasteryCriteria recommends Generalização after 3 consecutive sessions >= 80%", () => {
  const result = checkMasteryCriteria(
    [
      { independencePct: 45, phase: "Linha de Base" },
      { independencePct: 68, phase: "Intervenção" },
      { independencePct: 82, phase: "Intervenção" },
      { independencePct: 85, phase: "Intervenção" },
      { independencePct: 90, phase: "Intervenção" },
    ],
    80,
    3
  );

  assert.equal(result.achieved, true);
  assert.equal(result.consecutiveAboveThreshold, 3);
  assert.equal(result.nextPhase, "Generalização");
});

test("runSentinelComplianceAudit flags missing ABC context and short summaries, passes complete sessions", () => {
  const incomplete = runSentinelComplianceAudit({
    trialsCount: 2,
    durationMinutes: 50,
    structuredSummary: "Curto",
    clinicalObservations: "Ok",
    behaviorsWithOccurrences: [{ behaviorName: "Fuga de demanda" }],
  });
  assert.equal(incomplete.passed, false);
  assert.equal(incomplete.warningsCount, 4);

  const complete = runSentinelComplianceAudit({
    trialsCount: 10,
    durationMinutes: 50,
    structuredSummary: "Sessão concluída com 80% de mandos independentes em ambiente natural.",
    clinicalObservations: "Antecedente: item motivador visível. Dica gestual apenas no bloco inicial.",
    behaviorsWithOccurrences: [
      {
        behaviorName: "Fuga de demanda",
        antecedent: "Solicitação de tarefa",
        consequence: "Redirecionamento visual",
      },
    ],
  });
  assert.equal(complete.passed, true);
  assert.equal(complete.warningsCount, 0);
});

test("calculateClinicRoi supports per_therapist, per_patient, and per_clinic pricing", () => {
  const perTherapist = calculateClinicRoi({
    therapistsCount: 10,
    patientsCount: 40,
    sessionsPerTherapistPerWeek: 20,
    minutesSavedPerSession: 12,
    pricingModel: "per_therapist",
    monthlyDenialRateBeforePct: 8,
    averageMonthlyRevenuePerPatientBrl: 2500,
  });
  assert.equal(perTherapist.monthlySaasCostBrl, 1500);
  assert.equal(perTherapist.monthlyHoursSaved, 173.2);

  const perClinic = calculateClinicRoi({
    therapistsCount: 18,
    patientsCount: 60,
    sessionsPerTherapistPerWeek: 20,
    minutesSavedPerSession: 12,
    pricingModel: "per_clinic",
    monthlyDenialRateBeforePct: 8,
    averageMonthlyRevenuePerPatientBrl: 2500,
  });
  assert.equal(perClinic.monthlySaasCostBrl, 1200);
});

test("parsePatientCsv imports valid rows and reports malformed rows", () => {
  const csv = [
    "Nome,Idade,Diagnostico,Responsavel,Convenio,Horas",
    "Pedro Silva,6,TEA Nível 1,Mariana Silva,Unimed,30",
    "Linha Invalida,abc,TEA,Sem Dados",
  ].join("\n");

  const parsed = parsePatientCsv(csv);
  assert.equal(parsed.imported.length, 1);
  assert.equal(parsed.imported[0].name, "Pedro Silva");
  assert.equal(parsed.imported[0].authorization.authorizedHours, 30);
  assert.equal(parsed.errors.length, 1);
});

test("exportSessionsToCsv generates properly escaped CSV rows", () => {
  const patients: Patient[] = [
    {
      id: "p1",
      clinicId: "clinic-desenvolver",
      name: "Lucas Mendes",
      ageYears: 5,
      diagnosis: "TEA Nível 2",
      guardianName: "Camila Mendes",
      assignedTherapist: "Dra. Ana",
      supervisorName: "Dr. Carlos",
      authorization: {
        insurer: "Unimed",
        authorizationCode: "UNI-1",
        authorizedHours: 40,
        consumedHoursBase: 10,
        renewalDate: "2026-12-20",
      },
      consent: {
        lgpdSigned: true,
        guardianName: "Camila Mendes",
        signedAt: "2026-10-01",
        scope: "Clínico",
      },
    },
  ];
  const sessions: SessionRecord[] = [
    {
      id: "s1",
      clinicId: "clinic-desenvolver",
      patientId: "p1",
      programId: "prog1",
      therapistName: "Dra. Ana",
      date: "2026-11-28",
      durationMinutes: 50,
      phase: "Intervenção",
      trials: [{ id: "t1", prompt: "independent", timestamp: "09:10", latencySec: 2 }],
      independencePct: 100,
      avgLatencySec: 2,
      behaviors: [],
      rawObservation: "Boa sessão",
      structuredSummary: "Resumo",
      clinicalObservations: "ABC",
      suggestedPhaseAction: "Manter",
      parentFriendlyHighlight: "Ótimo progresso",
      reviewStatus: "approved",
      auditTrail: [],
    },
  ];

  const csv = exportSessionsToCsv(patients, sessions);
  assert.match(csv, /"Lucas Mendes"/);
  assert.match(csv, /"Unimed"/);
  assert.match(csv, /"Aprovada"/);
});

test("buildDeterministicSoapDraft formats SOAP sections and ABC behavior metrics in Portuguese", () => {
  const metrics = computeTrialMetrics([
    { id: "1", prompt: "independent", timestamp: "10:00", latencySec: 2 },
    { id: "2", prompt: "independent", timestamp: "10:01", latencySec: 2 },
    { id: "3", prompt: "gestural", timestamp: "10:02", latencySec: 3 },
    { id: "4", prompt: "independent", timestamp: "10:03", latencySec: 2 },
    { id: "5", prompt: "independent", timestamp: "10:04", latencySec: 1 },
  ]);

  const draft = buildDeterministicSoapDraft({
    patientName: "Lucas Mendes",
    programTitle: "Mando Vocal Espontâneo",
    phase: "Intervenção",
    masteryThresholdPct: 80,
    metrics,
    durationMinutes: 50,
    behaviors: [
      {
        behaviorName: "Fuga de demanda",
        occurrences: 1,
        totalDurationSec: 20,
        antecedent: "Transição",
        consequence: "Redirecionamento visual",
      },
    ],
    rawObservation: "Respondeu bem ao reforço social.",
  });

  assert.match(draft.structuredSummary, /80% de respostas independentes/);
  assert.match(draft.soap.objective, /Fuga de demanda: 1 ocorrência\(s\) \(20s\)/);
  assert.match(draft.soap.assessment, /igual ou superior ao critério/);
  assert.match(draft.parentFriendlyHighlight, /80% de autonomia/);
});

