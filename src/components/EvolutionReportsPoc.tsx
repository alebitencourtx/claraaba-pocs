import { useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  History,
  Plus,
  Printer,
} from "lucide-react";
import type {
  AbaProgram,
  Patient,
  ProgramPhase,
  ProgramTemplate,
  SessionRecord,
} from "../types/clinical";
import { PROGRAM_LIBRARY_TEMPLATES } from "../data/seedClinicData";
import {
  checkMasteryCriteria,
  evaluateAuthorizationStatus,
  exportSessionsToCsv,
} from "../utils/abaMetrics";

interface EvolutionReportsPocProps {
  patients: Patient[];
  selectedPatient: Patient;
  programs: AbaProgram[];
  sessions: SessionRecord[];
  onAdvanceProgramPhase: (programId: string, nextPhase: ProgramPhase) => void;
  onAddProgramFromTemplate: (patientId: string, template: ProgramTemplate) => void;
}

export function EvolutionReportsPoc({
  patients,
  selectedPatient,
  programs,
  sessions,
  onAdvanceProgramPhase,
  onAddProgramFromTemplate,
}: EvolutionReportsPocProps) {
  const patientPrograms = programs.filter(
    (p) => p.patientId === selectedPatient.id
  );
  const [selectedProgramId, setSelectedProgramId] = useState<string>(
    patientPrograms[0]?.id ?? ""
  );
  const activeProgram =
    patientPrograms.find((p) => p.id === selectedProgramId) ?? patientPrograms[0];

  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [audience, setAudience] = useState<"family" | "insurer">("insurer");
  const [supervisorSigned, setSupervisorSigned] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [libraryNotice, setLibraryNotice] = useState<string | null>(null);

  const programSessions = useMemo(
    () =>
      sessions
        .filter(
          (s) =>
            s.patientId === selectedPatient.id &&
            (!activeProgram || s.programId === activeProgram.id)
        )
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date)),
    [sessions, selectedPatient.id, activeProgram]
  );

  const mastery = checkMasteryCriteria(
    programSessions,
    activeProgram?.masteryThresholdPct ?? 80,
    3
  );

  // Build SVG chart geometry
  const chartW = 680;
  const chartH = 240;
  const padL = 44;
  const padR = 24;
  const padT = 24;
  const padB = 38;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const points = programSessions.map((ses, idx) => {
    const x =
      programSessions.length <= 1
        ? padL + innerW / 2
        : padL + (idx / (programSessions.length - 1)) * innerW;
    const y = padT + innerH - (ses.independencePct / 100) * innerH;
    return { x, y, ses, idx };
  });

  const polylinePoints = points.map((pt) => `${pt.x},${pt.y}`).join(" ");
  const thresholdPct = activeProgram?.masteryThresholdPct ?? 80;
  const thresholdY = padT + innerH - (thresholdPct / 100) * innerH;

  const phaseTransitions = points.filter(
    (pt, i) => i > 0 && pt.ses.phase !== points[i - 1].ses.phase
  );

  const computePatientTotalHours = (patient: Patient) => {
    const newSessionsMinutes = sessions
      .filter(
        (s) =>
          s.patientId === patient.id &&
          !s.id.startsWith("ses-l") &&
          !s.id.startsWith("ses-s") &&
          !s.id.startsWith("ses-g") &&
          !s.id.startsWith("ses-p")
      )
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    return patient.authorization.consumedHoursBase + newSessionsMinutes / 60;
  };

  const handleExportCsv = () => {
    const csvContent = exportSessionsToCsv(patients, sessions);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `claraaba-evolucao-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleAddTemplate = (tpl: ProgramTemplate) => {
    onAddProgramFromTemplate(selectedPatient.id, tpl);
    setLibraryNotice(`Programa "${tpl.title}" (${tpl.specialty}) adicionado ao plano de ${selectedPatient.name}.`);
    setShowLibrary(false);
  };

  const recentAuditEvents = useMemo(() => {
    return sessions
      .filter((s) => s.patientId === selectedPatient.id)
      .flatMap((s) =>
        s.auditTrail.map((ev) => ({
          ...ev,
          sessionDate: s.date,
        }))
      )
      .slice(-6)
      .reverse();
  }, [sessions, selectedPatient.id]);

  const displayedReport = useMemo(() => {
    const consumed = Number(
      computePatientTotalHours(selectedPatient).toFixed(1)
    );
    if (audience === "insurer") {
      return {
        title: `Relatório Técnico de Evolução Terapêutica · ${selectedPatient.name} (${selectedPatient.authorization.insurer})`,
        executiveSummary: `Paciente ${selectedPatient.name} (${selectedPatient.ageYears} anos, ${selectedPatient.diagnosis}) cumpriu ${consumed}h de ${selectedPatient.authorization.authorizedHours}h autorizadas sob guia ${selectedPatient.authorization.authorizationCode}. No programa "${activeProgram?.title ?? "Geral"}" (${activeProgram?.specialty ?? "ABA"}), evoluiu para ${mastery.latestPct}% de respostas independentes ao longo de ${programSessions.length} sessões documentadas.`,
        recommendations: mastery.recommendation,
        complianceNote: `Documento técnico de acompanhamento terapêutico em conformidade com a LGPD e padrões TISS. Requer validação e assinatura do supervisor ${selectedPatient.supervisorName}.`,
      };
    }
    return {
      title: `Acompanhamento de Desenvolvimento · ${selectedPatient.name}`,
      executiveSummary: `Nas últimas ${programSessions.length} sessões do objetivo "${activeProgram?.title ?? "Comunicação"}", ${selectedPatient.name} alcançou ${mastery.latestPct}% de autonomia nas atividades propostas, reduzindo gradualmente a necessidade de apoio do terapeuta.`,
      recommendations:
        activeProgram?.homeTipPt ??
        "Continue estimulando pedidos espontâneos na rotina de casa com pausas de 3 segundos.",
      complianceNote: `Compartilhamento autorizado via termo LGPD assinado por ${selectedPatient.guardianName}.`,
    };
  }, [selectedPatient, audience, activeProgram, mastery, programSessions.length, sessions]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-slate-200 no-print">
        <div>
          <div className="text-xs text-slate-500">
            Evolução Longitudinal, Biblioteca Multidisciplinar e Auditoria
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Gráficos e Relatórios · {selectedPatient.name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setShowLibrary((s) => !s);
              setLibraryNotice(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            Biblioteca de Programas
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            Imprimir / PDF
          </button>
        </div>
      </div>

      {libraryNotice && (
        <div
          role="status"
          className="flex items-center gap-2 px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-900 no-print"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>{libraryNotice}</span>
        </div>
      )}

      {/* Multidisciplinary Program Library Drawer */}
      {showLibrary && (
        <section
          aria-label="Biblioteca de protocolos clínicos"
          className="bg-white border border-teal-200 rounded-xl p-6 space-y-4 no-print"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Biblioteca de Protocolos (ABA, Fonoaudiologia e Terapia Ocupacional)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Adicione objetivos prontos ao plano terapêutico individualizado de {selectedPatient.name}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowLibrary(false)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Fechar
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {PROGRAM_LIBRARY_TEMPLATES.map((tpl) => {
              const alreadyAdded = patientPrograms.some((p) => p.title === tpl.title);
              return (
                <div
                  key={tpl.id}
                  className="p-4 border border-slate-200 rounded-lg flex flex-col justify-between gap-3 bg-slate-50/50"
                >
                  <div>
                    <div className="text-[11px] font-semibold text-teal-800">
                      {tpl.specialty} · {tpl.domain}
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">
                      {tpl.title}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      {tpl.targetDescription}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                    <span className="text-[11px] font-mono text-slate-500">
                      Critério: {tpl.masteryThresholdPct}%
                    </span>
                    <button
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => handleAddTemplate(tpl)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-teal-700 text-white hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      {alreadyAdded ? "Já no plano" : "Adicionar ao plano"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Longitudinal Mastery Chart */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Curva de Aquisição e Mudança de Fase
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Percentual de respostas independentes por sessão · Linha pontilhada indica critério de domínio ({thresholdPct}%).
            </p>
          </div>
          <div>
            <label htmlFor="evolution-program-select" className="sr-only">
              Selecionar programa para gráfico
            </label>
            <select
              id="evolution-program-select"
              value={activeProgram?.id ?? ""}
              onChange={(e) => setSelectedProgramId(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
            >
              {patientPrograms.map((prog) => (
                <option key={prog.id} value={prog.id}>
                  [{prog.specialty}] {prog.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="relative overflow-x-auto">
          {programSessions.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Nenhuma sessão registrada para este programa ainda. Inicie a coleta na aba &ldquo;Coleta em Sessão&rdquo;.
            </div>
          ) : (
            <svg
              data-testid="evolution-chart"
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full max-w-4xl h-auto overflow-visible"
              role="img"
              aria-label={`Gráfico de evolução de ${selectedPatient.name}`}
            >
              {[0, 25, 50, 75, 100].map((val) => {
                const y = padT + innerH - (val / 100) * innerH;
                return (
                  <g key={val}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-500 text-[10px] font-mono"
                    >
                      {val}%
                    </text>
                  </g>
                );
              })}

              <line
                x1={padL}
                y1={thresholdY}
                x2={chartW - padR}
                y2={thresholdY}
                stroke="#0f766e"
                strokeWidth="1.5"
                strokeDasharray="5 4"
              />
              <text
                x={chartW - padR}
                y={thresholdY - 6}
                textAnchor="end"
                className="fill-teal-800 text-[10px] font-semibold"
              >
                Critério {thresholdPct}%
              </text>

              {phaseTransitions.map((pt) => {
                const prevX = points[pt.idx - 1].x;
                const midX = (prevX + pt.x) / 2;
                return (
                  <g key={`phase-${pt.ses.id}`}>
                    <line
                      x1={midX}
                      y1={padT}
                      x2={midX}
                      y2={chartH - padB}
                      stroke="#64748b"
                      strokeWidth="1.25"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={midX + 4}
                      y={padT + 10}
                      className="fill-slate-600 text-[10px] font-medium"
                    >
                      {pt.ses.phase}
                    </text>
                  </g>
                );
              })}

              {points.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#0f766e"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={polylinePoints}
                />
              )}

              {points.map((pt) => {
                const isHovered = hoveredIndex === pt.idx;
                return (
                  <g key={pt.ses.id}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 6.5 : 5}
                      fill={pt.ses.independencePct >= thresholdPct ? "#0f766e" : "#ffffff"}
                      stroke="#0f766e"
                      strokeWidth="2.5"
                      className="cursor-pointer transition-all"
                      onMouseEnter={() => setHoveredIndex(pt.idx)}
                      onMouseLeave={() => setHoveredIndex(null)}
                      onClick={() => setHoveredIndex(pt.idx)}
                    />
                    <text
                      x={pt.x}
                      y={chartH - 14}
                      textAnchor="middle"
                      className="fill-slate-500 text-[10px] font-mono"
                    >
                      {pt.ses.date.slice(5)}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
          <div className="text-slate-700">
            {hoveredIndex !== null && points[hoveredIndex] ? (
              <span>
                <strong>{points[hoveredIndex].ses.date}</strong> ·{" "}
                <span className="font-mono font-semibold text-teal-800">
                  {points[hoveredIndex].ses.independencePct}% independência
                </span>{" "}
                ({points[hoveredIndex].ses.trials.length} tentativas) ·{" "}
                {points[hoveredIndex].ses.structuredSummary}
              </span>
            ) : (
              <span>
                <strong>Diagnóstico de tendência:</strong> {mastery.recommendation}
              </span>
            )}
          </div>

          {activeProgram && mastery.nextPhase !== activeProgram.phase && (
            <button
              type="button"
              onClick={() => onAdvanceProgramPhase(activeProgram.id, mastery.nextPhase)}
              className="px-3 py-1.5 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Avançar fase para {mastery.nextPhase}
            </button>
          )}
        </div>
      </section>

      {/* Authorization & Glosa Control Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Controle de Autorizações e Risco de Glosa (Convênios)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Monitoramento automático do consumo de horas autorizadas na unidade para evitar perda de faturamento.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-2.5 pr-4">Paciente</th>
                <th className="py-2.5 pr-4">Convênio · Guia</th>
                <th className="py-2.5 pr-4 text-right">Autorizadas</th>
                <th className="py-2.5 pr-4 text-right">Consumidas</th>
                <th className="py-2.5 pr-4 text-right">Saldo</th>
                <th className="py-2.5">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {patients.map((pat) => {
                const consumed = computePatientTotalHours(pat);
                const evalAuth = evaluateAuthorizationStatus(
                  pat.authorization.authorizedHours,
                  consumed
                );
                return (
                  <tr key={pat.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-semibold text-slate-900 whitespace-nowrap">
                      {pat.name}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600 whitespace-nowrap">
                      {pat.authorization.insurer} ·{" "}
                      <span className="font-mono">{pat.authorization.authorizationCode}</span>
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {evalAuth.authorizedHours.toFixed(1)}h
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {evalAuth.consumedHours.toFixed(1)}h ({evalAuth.utilizationPct}%)
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {evalAuth.remainingHours.toFixed(1)}h
                    </td>
                    <td className="py-3 whitespace-nowrap">
                      {evalAuth.status === "nominal" && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          {evalAuth.label}
                        </span>
                      )}
                      {evalAuth.status === "warning" && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          {evalAuth.label}
                        </span>
                      )}
                      {evalAuth.status === "critical" && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          {evalAuth.label}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Clinical Report Preview & Immutable Audit Trail */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 no-print">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-900">
                Relatório Estruturado de Evolução
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              <button
                type="button"
                onClick={() => setAudience("insurer")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  audience === "insurer"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Para Convênio / Auditoria
              </button>
              <button
                type="button"
                onClick={() => setAudience("family")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  audience === "family"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Para Família
              </button>
            </div>
          </div>

          <article className="border border-slate-200 rounded-lg p-6 bg-slate-50/40 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {displayedReport.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Responsável técnico: {selectedPatient.supervisorName} · Terapeuta: {selectedPatient.assignedTherapist}
                </p>
              </div>
              <span className="text-xs font-mono text-slate-600">
                {supervisorSigned ? "Assinado digitalmente" : "Aguardando assinatura"}
              </span>
            </div>

            <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
              <div>
                <h4 className="text-xs font-semibold text-slate-900 mb-1">
                  Síntese Evolutiva
                </h4>
                <p>{displayedReport.executiveSummary}</p>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-slate-900 mb-1">
                  Recomendações Terapêuticas
                </h4>
                <p>{displayedReport.recommendations}</p>
              </div>
              <p className="text-xs text-slate-500 pt-2 border-t border-slate-200">
                {displayedReport.complianceNote}
              </p>
            </div>

            <div className="pt-2 flex items-center justify-end no-print">
              <button
                type="button"
                onClick={() => setSupervisorSigned((s) => !s)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  supervisorSigned
                    ? "bg-emerald-700 text-white"
                    : "bg-slate-900 hover:bg-slate-800 text-white"
                }`}
              >
                {supervisorSigned
                  ? "Relatório Assinado pelo Supervisor"
                  : "Assinar e Validar Relatório"}
              </button>
            </div>
          </article>
        </section>

        {/* Immutable Audit Trail */}
        <section
          aria-label="Trilha de auditoria clínica"
          className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4 no-print"
        >
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-teal-700" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              Trilha de Auditoria Clínica
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Registro cronológico de autoria, alterações e assinaturas em prontuário.
          </p>

          {recentAuditEvents.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              Nenhum evento de auditoria registrado ainda para este paciente.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentAuditEvents.map((ev) => (
                <div key={ev.id} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-800">{ev.action}</span>
                    <span className="font-mono tabular-nums">{ev.timestamp}</span>
                  </div>
                  <p className="text-xs text-slate-600">{ev.detail}</p>
                  <div className="text-[11px] text-slate-400">Autor: {ev.actor}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
