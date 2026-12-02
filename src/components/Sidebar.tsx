import { useState } from "react";
import { Building2, Search, X } from "lucide-react";
import type { ClinicTenant, Patient, PocModuleId } from "../types/clinical";

interface SidebarProps {
  clinics: ClinicTenant[];
  selectedClinicId: string;
  onSelectClinic: (clinicId: string) => void;
  patients: Patient[];
  selectedPatientId: string;
  onSelectPatient: (id: string) => void;
  activePoc: PocModuleId;
  onSelectPoc: (poc: PocModuleId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  pendingReviewCount: number;
}

const MOBILE_NAV: { id: PocModuleId; label: string }[] = [
  { id: "session", label: "Coleta em Sessão" },
  { id: "evolution", label: "Evolução & Convênios" },
  { id: "family", label: "Portal da Família" },
  { id: "management", label: "Gestão & ROI" },
];

export function Sidebar({
  clinics,
  selectedClinicId,
  onSelectClinic,
  patients,
  selectedPatientId,
  onSelectPatient,
  activePoc,
  onSelectPoc,
  mobileOpen,
  onCloseMobile,
  pendingReviewCount,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [therapistImgFailed, setTherapistImgFailed] = useState(false);
  const [supervisorImgFailed, setSupervisorImgFailed] = useState(false);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredPatients = patients.filter(
    (p) =>
      p.name.toLowerCase().includes(normalizedQuery) ||
      p.authorization.insurer.toLowerCase().includes(normalizedQuery) ||
      p.diagnosis.toLowerCase().includes(normalizedQuery)
  );

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-64">
      {/* Mobile-only module navigation */}
      <div className="md:hidden border-b border-slate-200 p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold text-slate-500">Módulos</span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Fechar menu lateral"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex flex-col gap-1">
          {MOBILE_NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectPoc(item.id);
                onCloseMobile();
              }}
              className={`text-left px-3 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                activePoc === item.id
                  ? "bg-teal-50 text-teal-800 font-semibold"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Multi-tenant Clinic Selector */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/60">
        <label
          htmlFor="clinic-tenant-select"
          className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mb-1.5"
        >
          <Building2 className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
          Unidade clínica (Multi-tenant)
        </label>
        <select
          id="clinic-tenant-select"
          value={selectedClinicId}
          onChange={(e) => onSelectClinic(e.target.value)}
          className="w-full px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-teal-700"
        >
          {clinics.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Patient Selector */}
      <div className="p-4 border-b border-slate-200">
        <label
          htmlFor="patient-search-input"
          className="block text-xs font-semibold text-slate-600 mb-2"
        >
          Pacientes da unidade ({patients.length})
        </label>
        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="patient-search-input"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar nome ou convênio..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:bg-white"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1" role="list" aria-label="Lista de pacientes">
        {filteredPatients.length === 0 ? (
          <div className="px-3 py-6 text-center">
            <p className="text-xs text-slate-500 mb-3">
              Nenhum paciente encontrado para &ldquo;{searchQuery}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-md transition-colors"
            >
              Limpar busca
            </button>
          </div>
        ) : (
          filteredPatients.map((patient) => {
            const isSelected = patient.id === selectedPatientId;
            return (
              <button
                key={patient.id}
                type="button"
                onClick={() => {
                  onSelectPatient(patient.id);
                  onCloseMobile();
                }}
                aria-pressed={isSelected}
                className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-teal-700 ${
                  isSelected
                    ? "bg-teal-50 border border-teal-200 text-slate-900"
                    : "border border-transparent hover:bg-slate-50 text-slate-700"
                }`}
              >
                <div className="text-sm font-semibold text-slate-900 truncate">
                  {patient.name}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 truncate">
                  {patient.ageYears} anos · {patient.authorization.insurer}
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Pending Human Reviews Reminder */}
      {pendingReviewCount > 0 && (
        <div className="mx-3 mb-3 p-3 bg-amber-50 border border-amber-200 rounded-lg">
          <div className="text-xs font-semibold text-amber-900">
            Revisão Clínica Pendente
          </div>
          <p className="text-xs text-amber-800 mt-0.5 tabular-nums">
            {pendingReviewCount} {pendingReviewCount === 1 ? "sessão aguarda" : "sessões aguardam"} assinatura do supervisor.
          </p>
        </div>
      )}

      {/* Clinical Team Profile Footer */}
      <div className="p-4 border-t border-slate-200 space-y-3 bg-slate-50/70">
        <div className="flex items-center gap-2.5">
          {therapistImgFailed ? (
            <div className="w-8 h-8 rounded-full bg-teal-700 text-white text-xs font-semibold flex items-center justify-center shrink-0">
              AP
            </div>
          ) : (
            <img
              src="/src/assets/images/avatar_therapist_ana_1796242184206.jpg"
              alt="Dra. Ana Paula Ribeiro"
              referrerPolicy="no-referrer"
              onError={() => setTherapistImgFailed(true)}
              className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
            />
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">
              Dra. Ana Paula Ribeiro
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              Aplicadora ABA · CRP 06/148290
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {supervisorImgFailed ? (
            <div className="w-8 h-8 rounded-full bg-slate-700 text-white text-xs font-semibold flex items-center justify-center shrink-0">
              CE
            </div>
          ) : (
            <img
              src="/src/assets/images/avatar_supervisor_carlos_1796242184706.jpg"
              alt="Dr. Carlos Eduardo Martins"
              referrerPolicy="no-referrer"
              onError={() => setSupervisorImgFailed(true)}
              className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
            />
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">
              Dr. Carlos E. Martins
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              Supervisor BCBA · Validação
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside
        className="hidden lg:block shrink-0 lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] no-print"
        aria-label="Navegação lateral de pacientes"
      >
        {sidebarContent}
      </aside>

      {/* Mobile slide-over */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de pacientes e módulos"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
