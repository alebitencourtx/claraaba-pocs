import { Menu, Plus } from "lucide-react";
import type { PocModuleId } from "../types/clinical";

interface TopBarProps {
  activePoc: PocModuleId;
  onSelectPoc: (poc: PocModuleId) => void;
  onStartNewSession: () => void;
  onToggleMobileMenu: () => void;
}

const NAV_ITEMS: { id: PocModuleId; label: string }[] = [
  { id: "session", label: "Coleta em Sessão" },
  { id: "evolution", label: "Evolução & Convênios" },
  { id: "family", label: "Portal da Família" },
  { id: "management", label: "Gestão & ROI" },
];

export function TopBar({
  activePoc,
  onSelectPoc,
  onStartNewSession,
  onToggleMobileMenu,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-8 no-print">
      {/* Zone 1: Single-line Brand Wordmark (+ mobile drawer trigger) */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          aria-label="Abrir menu lateral de pacientes"
          className="lg:hidden p-2 -ml-2 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-teal-700"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectPoc("session");
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          ClaraABA
        </a>
      </div>

      {/* Zone 2: 4 single-line text navigation links */}
      <nav
        aria-label="Módulos da prova de conceito"
        className="hidden md:flex items-center gap-6 text-sm font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activePoc === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPoc(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-teal-700 ${
                isActive
                  ? "border-teal-700 text-teal-800 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: 1 primary action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onStartNewSession}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Nova Sessão
        </button>
      </div>
    </header>
  );
}
