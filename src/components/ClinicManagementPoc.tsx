import { useState } from "react";
import { RotateCcw, Upload } from "lucide-react";
import type {
  ClinicRoiInput,
  ClinicTenant,
  Patient,
  SessionRecord,
} from "../types/clinical";
import {
  calculateClinicRoi,
  evaluateAuthorizationStatus,
  parsePatientCsv,
} from "../utils/abaMetrics";

interface ClinicManagementPocProps {
  clinic: ClinicTenant;
  patients: Patient[];
  sessions: SessionRecord[];
  onImportPatients: (newPatients: Patient[]) => void;
  onResetDemoData: () => void;
}

const SAMPLE_CSV = `Nome,Idade,Diagnostico,Responsavel,Convenio,Horas
Helena Martins,6,TEA Nível 1,Juliana Martins,Unimed Paulistana,32
Matheus Rocha,4,TEA Nível 2,Bruno Rocha,Amil,40`;

const BENCHMARK_ROWS = [
  {
    reference: "TallyFlex (EUA)",
    focus: "Coleta rápida em sessão e operação offline em tablets",
    claraAdaptation: "Toque rápido + latência por tentativa e fila offline local em PT-BR",
  },
  {
    reference: "BORIS / Datavyu",
    focus: "Cronometragem precisa de duração e eventos comportamentais",
    claraAdaptation: "Cronômetro de episódios com contexto ABC (Antecedente e Consequência)",
  },
  {
    reference: "SessionABA / Marley Health",
    focus: "Biblioteca pronta de protocolos e arquitetura multidisciplinar",
    claraAdaptation: "Protocolos de ABA, Fono e TO + preço previsível para clínicas brasileiras",
  },
  {
    reference: "OpenEMR / Cadence",
    focus: "Prontuário auditável, evolução SOAP e proteção de dados",
    claraAdaptation: "Nota SOAP determinística, trilha de auditoria e validação pré-convênio (TISS)",
  },
];

export function ClinicManagementPoc({
  clinic,
  patients,
  sessions,
  onImportPatients,
  onResetDemoData,
}: ClinicManagementPocProps) {
  const [roiInput, setRoiInput] = useState<ClinicRoiInput>({
    therapistsCount: clinic.activeProfessionals,
    patientsCount: 45,
    sessionsPerTherapistPerWeek: 20,
    minutesSavedPerSession: 12,
    pricingModel: "per_therapist",
    monthlyDenialRateBeforePct: 8,
    averageMonthlyRevenuePerPatientBrl: 2500,
  });

  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [csvStatus, setCsvStatus] = useState<{
    message: string;
    errors: string[];
  } | null>(null);

  const roi = calculateClinicRoi(roiInput);

  const totalBaseHours = patients.reduce(
    (sum, p) => sum + p.authorization.consumedHoursBase,
    0
  );
  const newSessionHours = sessions
    .filter(
      (s) =>
        !s.id.startsWith("ses-l") &&
        !s.id.startsWith("ses-s") &&
        !s.id.startsWith("ses-g") &&
        !s.id.startsWith("ses-p")
    )
    .reduce((sum, s) => sum + s.durationMinutes / 60, 0);
  const totalRegisteredHours = (totalBaseHours + newSessionHours).toFixed(1);

  const pendingReviews = sessions.filter(
    (s) => s.reviewStatus === "pending_review"
  ).length;

  const authAlertsCount = patients.filter((pat) => {
    const newMins = sessions
      .filter(
        (s) =>
          s.patientId === pat.id &&
          !s.id.startsWith("ses-l") &&
          !s.id.startsWith("ses-s") &&
          !s.id.startsWith("ses-g") &&
          !s.id.startsWith("ses-p")
      )
      .reduce((acc, s) => acc + s.durationMinutes, 0);
    const evalAuth = evaluateAuthorizationStatus(
      pat.authorization.authorizedHours,
      pat.authorization.consumedHoursBase + newMins / 60
    );
    return evalAuth.status !== "nominal";
  }).length;

  const handleImportCsv = () => {
    const result = parsePatientCsv(csvText, clinic.id);
    if (result.imported.length > 0) {
      onImportPatients(result.imported);
    }
    setCsvStatus({
      message:
        result.imported.length > 0
          ? `${result.imported.length} paciente(s) importado(s) para ${clinic.name}.`
          : "Nenhum paciente importado.",
      errors: result.errors,
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <div className="text-xs text-slate-500">
            {clinic.name} · {clinic.city}
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Painel Executivo da Clínica e Simulador de ROI
          </h1>
        </div>

        <button
          type="button"
          onClick={onResetDemoData}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors self-start sm:self-center whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Restaurar dados iniciais
        </button>
      </div>

      {/* 4-Column North Star KPI Strip */}
      <section
        aria-label="Indicadores principais da clínica"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            North Star · Horas Registradas
          </div>
          <div
            className="font-mono text-2xl font-bold text-teal-700 mt-1.5 tabular-nums"
            data-testid="north-star-hours"
          >
            {totalRegisteredHours}h
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {sessions.length} sessões na unidade
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Pacientes em Acompanhamento
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {patients.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            100% com termo LGPD ativo
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Alertas de Reautorização
          </div>
          <div className="font-mono text-2xl font-bold text-amber-700 mt-1.5 tabular-nums">
            {authAlertsCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Guias acima de 85% do saldo
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Revisões Clínicas Pendentes
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {pendingReviews}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Supervisão humana obrigatória
          </div>
        </div>
      </section>

      {/* ROI Simulator & CSV Onboarding Fallback */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Simulador de Retorno e Modelos de Precificação
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Compare assinatura por profissional, por paciente ou taxa fixa por clínica.
              </p>
            </div>

            <div className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() =>
                  setRoiInput((p) => ({ ...p, pricingModel: "per_therapist" }))
                }
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  roiInput.pricingModel === "per_therapist"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                R$ 150 / prof.
              </button>
              <button
                type="button"
                onClick={() =>
                  setRoiInput((p) => ({ ...p, pricingModel: "per_patient" }))
                }
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  roiInput.pricingModel === "per_patient"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                R$ 79 / pac.
              </button>
              <button
                type="button"
                onClick={() =>
                  setRoiInput((p) => ({ ...p, pricingModel: "per_clinic" }))
                }
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  roiInput.pricingModel === "per_clinic"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                R$ 1.200 / clínica
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="roi-therapists-input"
                className="flex justify-between text-xs font-medium text-slate-700 mb-1.5"
              >
                <span>Terapeutas ativos</span>
                <span className="font-mono tabular-nums">{roiInput.therapistsCount}</span>
              </label>
              <input
                id="roi-therapists-input"
                type="range"
                min={2}
                max={50}
                value={roiInput.therapistsCount}
                onChange={(e) =>
                  setRoiInput((p) => ({
                    ...p,
                    therapistsCount: Number(e.target.value),
                  }))
                }
                className="w-full accent-teal-700"
              />
            </div>

            <div>
              <label
                htmlFor="roi-patients-input"
                className="flex justify-between text-xs font-medium text-slate-700 mb-1.5"
              >
                <span>Pacientes em terapia</span>
                <span className="font-mono tabular-nums">{roiInput.patientsCount}</span>
              </label>
              <input
                id="roi-patients-input"
                type="range"
                min={10}
                max={200}
                value={roiInput.patientsCount}
                onChange={(e) =>
                  setRoiInput((p) => ({
                    ...p,
                    patientsCount: Number(e.target.value),
                  }))
                }
                className="w-full accent-teal-700"
              />
            </div>

            <div>
              <label
                htmlFor="roi-minutes-input"
                className="flex justify-between text-xs font-medium text-slate-700 mb-1.5"
              >
                <span>Minutos economizados / sessão</span>
                <span className="font-mono tabular-nums">{roiInput.minutesSavedPerSession} min</span>
              </label>
              <input
                id="roi-minutes-input"
                type="range"
                min={5}
                max={25}
                value={roiInput.minutesSavedPerSession}
                onChange={(e) =>
                  setRoiInput((p) => ({
                    ...p,
                    minutesSavedPerSession: Number(e.target.value),
                  }))
                }
                className="w-full accent-teal-700"
              />
            </div>

            <div>
              <label
                htmlFor="roi-denial-input"
                className="flex justify-between text-xs font-medium text-slate-700 mb-1.5"
              >
                <span>Taxa atual de glosas (%)</span>
                <span className="font-mono tabular-nums">{roiInput.monthlyDenialRateBeforePct}%</span>
              </label>
              <input
                id="roi-denial-input"
                type="range"
                min={0}
                max={20}
                value={roiInput.monthlyDenialRateBeforePct}
                onChange={(e) =>
                  setRoiInput((p) => ({
                    ...p,
                    monthlyDenialRateBeforePct: Number(e.target.value),
                  }))
                }
                className="w-full accent-teal-700"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <div className="text-xs text-slate-500">Investimento SaaS</div>
              <div
                className="font-mono text-base sm:text-lg font-bold text-slate-900 mt-1 tabular-nums whitespace-nowrap"
                data-testid="roi-monthly-cost"
              >
                R$ {roi.monthlySaasCostBrl.toLocaleString("pt-BR")}/mês
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Horas poupadas</div>
              <div className="font-mono text-base sm:text-lg font-bold text-teal-700 mt-1 tabular-nums whitespace-nowrap">
                {roi.monthlyHoursSaved}h/mês
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Capacidade extra</div>
              <div className="font-mono text-base sm:text-lg font-bold text-slate-900 mt-1 tabular-nums whitespace-nowrap">
                +{roi.clinicalCapacityGainSessions} sessões
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Glosas evitadas est.</div>
              <div className="font-mono text-base sm:text-lg font-bold text-emerald-700 mt-1 tabular-nums whitespace-nowrap">
                R$ {roi.monthlyGlosaSavingsBrl.toLocaleString("pt-BR")}
              </div>
            </div>
          </div>
        </section>

        {/* CSV Patient Onboarding */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Importação Rápida via CSV
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Migração direta de planilhas para {clinic.name} sem depender de ERP legado.
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer whitespace-nowrap shrink-0">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Arquivo .CSV
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>

          <div>
            <label htmlFor="csv-import-textarea" className="sr-only">
              Conteúdo CSV de pacientes
            </label>
            <textarea
              id="csv-import-textarea"
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full px-3 py-2 font-mono text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-teal-700 focus:bg-white"
            />
          </div>

          <button
            type="button"
            onClick={handleImportCsv}
            className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
          >
            Importar Pacientes para Clínica
          </button>

          {csvStatus && (
            <div className="text-xs space-y-1 p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="font-semibold text-slate-900">
                {csvStatus.message}
              </div>
              {csvStatus.errors.map((err, i) => (
                <div key={i} className="text-rose-700">
                  {err}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Benchmark Architecture Alignment Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Referências de Mercado e Arquitetura Aplicadas às POCs
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Síntese das práticas validadas nos principais softwares verticais e projetos de análise comportamental adaptadas ao contexto brasileiro.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-2.5 pr-4">Referência estudada</th>
                <th className="py-2.5 pr-4">Força principal</th>
                <th className="py-2.5">Aplicação direta no ClaraABA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {BENCHMARK_ROWS.map((row) => (
                <tr key={row.reference} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4 font-semibold text-slate-900 whitespace-nowrap">
                    {row.reference}
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-600">
                    {row.focus}
                  </td>
                  <td className="py-3 text-xs font-medium text-teal-800">
                    {row.claraAdaptation}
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
