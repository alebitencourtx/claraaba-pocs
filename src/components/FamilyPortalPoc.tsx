import { useState } from "react";
import { Check, CheckCircle2, Lock, Send, ShieldCheck } from "lucide-react";
import type {
  AbaProgram,
  FamilyMessage,
  HomePracticeLog,
  Patient,
  SessionRecord,
} from "../types/clinical";

interface FamilyPortalPocProps {
  patient: Patient;
  programs: AbaProgram[];
  sessions: SessionRecord[];
  messages: FamilyMessage[];
  homePractices: HomePracticeLog[];
  onToggleHomePractice: (programId: string) => void;
  onSendMessage: (patientId: string, text: string) => void;
  onToggleConsent: (patientId: string) => void;
}

export function FamilyPortalPoc({
  patient,
  programs,
  sessions,
  messages,
  homePractices,
  onToggleHomePractice,
  onSendMessage,
  onToggleConsent,
}: FamilyPortalPocProps) {
  const [messageDraft, setMessageDraft] = useState("");
  const [messageError, setMessageError] = useState<string | null>(null);
  const [bannerImgFailed, setBannerImgFailed] = useState(false);

  const todayIso = new Date().toISOString().slice(0, 10);
  const patientPrograms = programs.filter((p) => p.patientId === patient.id);
  const approvedSessions = sessions
    .filter((s) => s.patientId === patient.id && s.reviewStatus === "approved")
    .slice()
    .reverse();
  const patientMessages = messages.filter((m) => m.patientId === patient.id);

  const practicedTodayCount = patientPrograms.filter((prog) =>
    homePractices.some((lp) => lp.programId === prog.id && lp.date === todayIso)
  ).length;

  const handleSubmitMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageDraft.trim()) {
      setMessageError("Digite uma mensagem antes de enviar.");
      return;
    }
    setMessageError(null);
    onSendMessage(patient.id, messageDraft.trim());
    setMessageDraft("");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <div className="text-xs text-slate-500">
            Portal da Família · Linguagem Acessível em Português
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Acompanhamento de {patient.name}
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Relatórios traduzidos para o dia a dia em casa, registro de prática familiar e comunicação direta com a equipe terapêutica.
          </p>
        </div>

        <div className="text-right shrink-0">
          <div className="font-mono text-lg font-bold text-teal-700 tabular-nums">
            {practicedTodayCount}/{patientPrograms.length}
          </div>
          <div className="text-xs text-slate-500">
            Atividades praticadas em casa hoje
          </div>
        </div>
      </div>

      {/* Editorial Therapy Banner Split */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Transparência entre clínica e família
            </h2>
            <p className="text-sm text-slate-600 mt-1.5">
              Somente sessões revisadas e assinadas pelo supervisor clínico são exibidas neste painel.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
            {patientPrograms.map((prog) => {
              const progSessions = approvedSessions.filter(
                (s) => s.programId === prog.id
              );
              const latestPct = progSessions[0]?.independencePct;
              return (
                <div key={prog.id} className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-500">
                    {prog.specialty} · {prog.domain}
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {prog.title}
                  </div>
                  {latestPct !== undefined ? (
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-xl font-bold text-teal-700 tabular-nums">
                        {latestPct}%
                      </span>
                      <span className="text-xs text-slate-500">
                        de autonomia atual
                      </span>
                    </div>
                  ) : (
                    <div className="text-xs font-medium text-slate-500">
                      Aguardando 1ª sessão aprovada
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 min-h-[200px] bg-slate-100">
          {bannerImgFailed ? (
            <div className="w-full h-full flex items-center justify-center p-6 bg-gradient-to-br from-teal-50 to-slate-100 text-teal-900 text-xs font-medium">
              {patient.name} · {patient.assignedTherapist}
            </div>
          ) : (
            <img
              src="/src/assets/images/therapy_room_editorial_1796242185450.jpg"
              alt="Ambiente de terapia infantil estruturado com materiais lúdicos"
              referrerPolicy="no-referrer"
              onError={() => setBannerImgFailed(true)}
              className="w-full h-full object-cover"
            />
          )}
        </div>
      </section>

      {/* Two-Column Family Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Como estimular em casa esta semana
            </h2>
            <div className="divide-y divide-slate-100">
              {patientPrograms.map((prog) => {
                const isPracticedToday = homePractices.some(
                  (lp) => lp.programId === prog.id && lp.date === todayIso
                );
                return (
                  <div
                    key={prog.id}
                    className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-teal-800">
                        {prog.title}
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed">
                        {prog.homeTipPt}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleHomePractice(prog.id)}
                      aria-pressed={isPracticedToday}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        isPracticedToday
                          ? "bg-emerald-700 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      {isPracticedToday ? "Praticado hoje" : "Marcar praticado hoje"}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Resumos aprovados das últimas sessões
            </h2>
            {approvedSessions.length === 0 ? (
              <p className="text-sm text-slate-500">
                Nenhuma sessão aprovada para exibição familiar ainda.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {approvedSessions.slice(0, 4).map((ses) => (
                  <div key={ses.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-mono tabular-nums">{ses.date}</span>
                      <span>{ses.therapistName}</span>
                    </div>
                    <p className="text-sm text-slate-800">
                      {ses.parentFriendlyHighlight}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Messaging + LGPD */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Canal direto com a equipe
            </h2>

            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {patientMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-3 rounded-lg text-sm ${
                    msg.senderRole === "family"
                      ? "bg-teal-50/80 ml-4"
                      : "bg-slate-100/80 mr-4"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                    <span className="font-semibold text-slate-800">
                      {msg.senderName}
                    </span>
                    <span className="font-mono tabular-nums">{msg.sentAt}</span>
                  </div>
                  <p className="text-slate-800 leading-snug">{msg.text}</p>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleSubmitMessage}
              className="space-y-2 pt-2 border-t border-slate-100"
            >
              <label htmlFor="family-message-input" className="sr-only">
                Escreva uma dúvida ou conte como foi em casa
              </label>
              <textarea
                id="family-message-input"
                rows={2}
                value={messageDraft}
                onChange={(e) => setMessageDraft(e.target.value)}
                placeholder="Escreva uma dúvida ou conte como foi em casa..."
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:bg-white"
              />
              {messageError && (
                <p className="text-xs text-rose-700" role="alert">
                  {messageError}
                </p>
              )}
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Enviar mensagem
              </button>
            </form>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="flex items-center gap-2">
              {patient.consent.lgpdSigned ? (
                <ShieldCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              ) : (
                <Lock className="w-4 h-4 text-amber-700" aria-hidden="true" />
              )}
              <h2 className="text-sm font-bold text-slate-900">
                Privacidade e Consentimento (LGPD)
              </h2>
            </div>

            <div className="text-xs text-slate-600 space-y-1">
              <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                {patient.consent.lgpdSigned ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    <span className="text-emerald-800">
                      Consentimento ativo e registrado
                    </span>
                  </>
                ) : (
                  <span className="text-amber-800">
                    Compartilhamento pausado pelo responsável
                  </span>
                )}
              </p>
              <p>
                Responsável: {patient.consent.guardianName} · Data:{" "}
                <span className="font-mono tabular-nums">{patient.consent.signedAt}</span>
              </p>
              <p className="text-slate-500">{patient.consent.scope}</p>
            </div>

            <button
              type="button"
              onClick={() => onToggleConsent(patient.id)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
            >
              {patient.consent.lgpdSigned
                ? "Pausar compartilhamento"
                : "Reativar consentimento"}
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
