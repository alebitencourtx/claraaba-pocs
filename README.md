# ClaraABA — Provas de Conceito (POCs) para Gestão Clínica de Terapia ABA e TEA

**ClaraABA** é um conjunto integrado de **4 Provas de Conceito (POCs)** interativas para um SaaS B2B voltado a clínicas de **Análise do Comportamento Aplicada (ABA)** e centros multidisciplinares de atendimento ao **Transtorno do Espectro Autista (TEA)** no Brasil.

O sistema unifica coleta de dados à beira do atendimento, documentação clínica estruturada no padrão SOAP com auditoria anti-glosa, acompanhamento longitudinal com biblioteca multidisciplinar de protocolos, portal transparente para famílias e painel de gestão multi-tenant com simulador de ROI.

---

## 1. Origem do Pedido, Escopo e Restrições

Este projeto nasceu a partir de um **Plano de Negócios para SaaS de Clínicas de Autismo** e evoluiu em três etapas de especificação:

1. **Estruturação das POCs iniciais**: transformar as dores operacionais e clínicas (JTBD) em quatro módulos navegáveis e integrados em um único fluxo de dados.
2. **Enriquecimento com benchmarks de mercado**: incorporar padrões funcionais e arquiteturais de plataformas líderes nos EUA (*CentralReach, Ensora Health/Catalyst, RethinkBH, Motivity, Passage Health, AlohaABA*), micro-SaaS ágeis (*TallyFlex, Coralia, SessionABA, Cadence ABA, VGPM, Therapz*) e projetos open-source (*OpenEMR, Marley Health/Frappe, OpenMRS, BORIS, Datavyu*).
3. **Diretriz explícita de produto**:
   - **Sem inteligência artificial nas POCs**: toda estruturação de notas SOAP, auditoria documental, checagem de critério de maestria e geração de relatórios ocorre por **regras determinísticas e auditáveis** em TypeScript puro, sem chamadas a LLMs ou assistentes de IA na interface.
   - **Foco 100% em Português (BR)**: terminologia clínica, relatórios para operadoras de saúde (padrão TISS), orientações às famílias e governança LGPD adaptados à realidade brasileira.

---

## 2. Contexto de Negócio e Mercado

### 2.1 Oportunidade e Mercado Inicial (*Beachhead Market*)

- **Demanda reprimida no Brasil**: estimativas apontam milhões de pessoas no espectro autista com forte carência de centros especializados e alta pressão regulatória (SUS, ANS e judicialização/cobertura obrigatória de terapias TEA).
- **Pressão de custos e glosas**: o aumento expressivo da participação de terapias TEA nos custos assistenciais levou operadoras de saúde a intensificar auditorias e negativas de cobertura quando a documentação clínica é incompleta ou subjetiva.
- **Segmento inicial escolhido (*Beachhead*)**: **clínicas ABA privadas e centros de desenvolvimento infantil multidisciplinares** (tipicamente entre 20 e 100 pacientes ativos), que operam com faturamento por convênio/reembolso e particular, sofrem com alta rotatividade de aplicadores e precisam comprovar resultados clínicos para fidelizar famílias e evitar glosas.

### 2.2 Dores Mapeadas (*Jobs-to-be-Done*)

| Dor / Problema | Impacto na Clínica | Solução Demonstrada nas POCs |
| :--- | :--- | :--- |
| **Coleta manual em papel ou planilhas** | Aplicadores perdem foco do paciente e gastam horas semanais transcrevendo sessões | Coleta por toque rápido (`+`, `G`, `V`, `F`, `-`) com cálculo automático de latência e modo offline |
| **Burocracia na evolução clínica** | Notas genéricas geram retrabalho para supervisores e risco de glosa em convênios | Geração determinística de rascunho **SOAP** + **Auditoria Documental** pré-assinatura |
| **Falta de visão longitudinal** | Dificuldade de provar evolução ou decidir quando avançar de fase terapêutica | Gráfico longitudinal com mudança de fase e alerta automático de maestria (`>= 80%`) |
| **Ruptura de continuidade e glosas de guias** | Sessões executadas além do saldo autorizado ou sem justificativa técnica | Painel de saldo de guias com alertas preventivos em `85%` e críticos em `100%` |
| **Comunicação informal com pais** | Uso de WhatsApp pessoal fere privacidade e expõe dados não validados | Portal da Família 100% em português exibindo apenas sessões aprovadas + checklist diário em casa |
| **Falta de clareza sobre ROI da operação** | Dificuldade de justificar assinatura por terapeuta, paciente ou clínica | Simulador financeiro comparando 3 modelos comerciais + KPI Norte-Estrela (*Horas Registradas*) |

---

## 3. Fundamentação Clínica e Neurodesenvolvimento (TEA & ABA)

A modelagem dos dados e das telas reflete os fundamentos práticos da intervenção baseada em evidências no neurodesenvolvimento infantil (TEA), especialmente **ABA**, **Fonoaudiologia** e **Terapia Ocupacional**:

### 3.1 Coleta de Habilidades Tentativa a Tentativa (*Trial-by-Trial*)

Cada oportunidade de ensino registrada em sessão armazena o nível de ajuda (*prompting*) necessário para a resposta do paciente, seguindo a hierarquia clínica de esvanecimento de dicas (*prompt fading*):

- **`+` Independente (`independent`)**: resposta emitida sem dica adicional do aplicador dentro da janela esperada.
- **`G` Dica Gestual (`gestual`)**: apontar, olhar direcionado ou gesto contextual.
- **`V` Dica Verbal (`verbal`)**: pista vocal parcial ou completa.
- **`F` Ajuda Física (`fisica`)**: direcionamento motor parcial ou total.
- **`-` Sem Resposta / Erro (`erro`)**: ausência de resposta ou emissão incorreta.

Além do percentual de independência (`independentes / total`), o sistema calcula a **latência média entre tentativas** (em segundos, limitada a janela ativa de até 120s por tentativa) para apoiar avaliações de fluência e tempo de resposta.

### 3.2 Observação Comportamental Funcional (Modelo ABC + Duração)

Inspirado em ferramentas de etologia e registro observacional (**BORIS**), o módulo de comportamentos-alvo permite mensurar:
- **Frequência e Duração em Tempo Real**: cronômetro dedicado por episódio (ex.: *Fuga de demanda*, *Estereotipia motora*, *Autoagressão / Crise sensorial*) + registro rápido (`+1 (15s)`).
- **Análise Funcional ABC**:
  - **A — Antecedente**: contexto imediato antes do comportamento (ex.: *Solicitação de tarefa*, *Transição de atividade*, *Atraso no reforço*, *Negação de item*).
  - **B — Comportamento**: topografia observada, frequência e duração acumulada em segundos.
  - **C — Consequência**: manejo clínico aplicado (ex.: *Redirecionamento visual*, *Pausa breve programada*, *Reforço diferencial*, *Extinção planejada*).

### 3.3 Fases Terapêuticas e Critério Automático de Maestria

Os programas seguem progressão clínica estruturada em `ProgramPhase`:
1. **`Linha de Base`**: coleta sem intervenção ativa para mensurar o nível inicial de desempenho.
2. **`Intervenção`**: ensino sistemático com protocolo de dicas e reforçamento.
3. **`Generalização`**: aplicação da habilidade adquirida com novos interlocutores, materiais e ambientes (inclusive em casa).
4. **`Dominado`**: habilidade consolidada conforme critério objetivo.

**Regra de Maestria**: a função `checkMasteryCriteria` verifica as últimas sessões do programa ordenadas cronologicamente e recomenda automaticamente a transição para **`Generalização`** quando o paciente atinge **3 sessões consecutivas com independência `>= 80%`** (ou o critério específico do programa) durante a fase de Intervenção.

### 3.4 Atuação Multidisciplinar e Padrão SOAP

- **Especialidades suportadas**: **ABA** (VB-MAPP, comunicação funcional, mando, ecoico), **Fonoaudiologia** (praxia de fala, compreensão auditiva, comunicação alternativa CAA) e **Terapia Ocupacional** (integração sensorial, regulação, autonomia e AVDs).
- **Documentação SOAP**:
  - **S (Subjetivo)**: relato clínico da sessão (digitado ou ditado por voz).
  - **O (Objetivo)**: contagem de tentativas, percentual de independência, perfil de dicas, latência média e registros ABC.
  - **A (Avaliação)**: síntese evolutiva determinística comparando desempenho com a meta do programa.
  - **P (Plano)**: definição objetiva da próxima conduta (manter nível de dica, iniciar esvanecimento ou revisar reforçadores/antecedentes).

### 3.5 Governança Clínica, Auditoria Anti-Glosa (TISS) e LGPD

- **Revisão Humana Obrigatória (*Human-in-the-Loop*)**: nenhum registro vai para o histórico definitivo ou para o Portal da Família sem aprovação do aplicador (`signed`) ou validação do supervisor clínico BCBA (`pending_review -> signed`).
- **Auditoria Documental Pré-Envio (`runSentinelComplianceAudit`)**: valida automaticamente antes da assinatura se há mínimo de tentativas (>= 5), se o resumo evolutivo tem densidade técnica suficiente (>= 25 caracteres), se o campo ABC/dicas foi detalhado e se eventos comportamentais registrados têm explicação clínica compatível.
- **Trilha de Auditoria Imutável (`auditTrail`)**: cada sessão registra eventos cronológicos (`timestamp`, `actor`, `role`, `action`, `details`) para rastreabilidade em auditorias de convênios.
- **LGPD e Portal da Família**: responsáveis visualizam apenas dados clínicos já assinados e traduzidos para linguagem acessível, com registro explícito de consentimento (`granted` / `pending`).

---

## 4. Referências de Mercado e Arquitetura Aplicadas às POCs

| Referência de Mercado / Open-Source | Ideia Aproveitada nas POCs | Aplicação Direta no ClaraABA |
| :--- | :--- | :--- |
| **TallyFlex** | Coleta móvel ultrarrápida com resiliência sem internet | Botões de toque rápido + **Modo Offline** com fila local e botão *Sincronizar* |
| **BORIS** | Cronometragem contínua de episódios e codificação de eventos | Cronômetro ao vivo por episódio comportamental + contexto **ABC** |
| **Motivity / Catalyst (Ensora)** | Registro de tentativas em tela única + gráfico com linha de mudança de fase | Coleta por toque com latência + gráfico SVG longitudinal com marcador de mudança de fase |
| **SessionABA / Marley Health** | Biblioteca pronta de protocolos e arquitetura multidisciplinar | **Biblioteca de Programas** (ABA, Fonoaudiologia e Terapia Ocupacional) aplicável em 1 clique |
| **CentralReach / Passage Health** | Governança de supervisão, controle de autorizações e auditoria documental | Saldo de guias TISS, trilha de auditoria clínica (`auditTrail`) e conferência pré-envio |
| **Coralia / AlohaABA** | Comunicação com famílias e modelos comerciais enxutos | Portal da Família com checklist de prática diária + simulador com opção fixa por clínica |

---

## 5. Detalhamento Funcional das 4 POCs

### POC 1 — Coleta em Sessão (`SessionCollectorPoc`)
- **Cronômetro de sessão** e seletor de programa ativo do paciente.
- **Modo Offline** alternável: simula perda de conexão enfileirando sessões localmente com contador e ação manual de sincronização em lote.
- **Painel de Tentativas por Toque**: botões táteis (`+`, `G`, `V`, `F`, `-`), botão *Desfazer última*, cálculo instantâneo de `% Independência`, total de tentativas e **latência média**.
- **Painel de Observação Comportamental (ABC)**: cronômetro individual por comportamento + `+1 (15s)` + seletores de **Antecedente (A)** e **Consequência (C)**.
- **Ditado por Voz**: integração com Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) em `pt-BR` com fallback transparente quando indisponível no navegador.
- **Gerador Determinístico de SOAP + Auditoria Documental**: botão `Gerar Rascunho Estruturado (SOAP)` preenche campos editáveis de resumo, Objetivo (O), Plano (P), observação ABC e destaque amigável para a família, exibindo em tempo real os pontos de atenção da auditoria TISS antes de `Aprovar e Salvar Sessão` ou `Enviar para Supervisor`.

### POC 2 — Evolução Longitudinal & Convênios (`EvolutionReportsPoc`)
- **Biblioteca de Programas Multidisciplinar**: drawer expansível com protocolos prontos de ABA, Fonoaudiologia e Terapia Ocupacional adicionáveis diretamente ao plano do paciente selecionado.
- **Gráfico SVG Longitudinal**: plotagem por sessão com cores de fase (`Linha de Base`, `Intervenção`, `Generalização`), linha tracejada do critério de maestria (`80%`), marcadores de mudança de fase e tooltip de detalhe por sessão.
- **Banner Automático de Maestria**: sinaliza quando o paciente atinge 3 sessões consecutivas acima da meta e permite avançar o programa para `Generalização` em 1 clique.
- **Controle de Autorizações / Guias (Convênios)**: tabela por paciente com saldo consumido/autorizado, barra de progresso, status (`Em dia`, `Atenção >= 85%`, `Crítico 100%`) e histórico de aprovações pendentes.
- **Prévia de Relatório (Convênio TISS vs. Família) + Exportação**: geração instantânea de relatório técnico ou resumido, botão de **Imprimir / PDF** (`@media print` dedicado) e **Exportar CSV** com escape completo para planilhas.
- **Trilha de Auditoria Clínica**: feed consolidado de eventos de registro, revisão e aprovação por profissional.

### POC 3 — Portal da Família (`FamilyPortalPoc`)
- **100% Português (BR)** e acessível aos responsáveis legais.
- **Filtro Estrito de Governança**: exibe exclusivamente sessões com status `signed` (aprovadas pelo supervisor/profissional); sessões em `pending_review` nunca vazam para os pais.
- **Checklist Diário de Prática em Casa**: exibe orientações práticas vinculadas aos programas ativos do paciente com botão interativo `Marcar praticado hoje` / `Praticado hoje` e contador diário (`X/Y Atividades praticadas em casa hoje`) persistido no navegador.
- **Canal de Mensagens Clínica–Família**: troca de mensagens persistida entre responsável e equipe clínica.
- **Controle de Consentimento LGPD**: visualização e alternância do status de autorização para compartilhamento clínico com a família.

### POC 4 — Gestão da Clínica & ROI (`ClinicManagementPoc`)
- **Operação Multi-Tenant**: seletor de unidade clínica na barra lateral (`Clínica Desenvolver · Unidade Jardins` e `Instituto Girassol · Núcleo TEA`), isolando pacientes, programas, sessões e contadores por unidade.
- **KPI Norte-Estrela (*Horas Registradas*)**: métricas consolidadas de horas clínicas estruturadas, sessões registradas, saldo de guias e horas administrativas economizadas.
- **Simulador Interativo de ROI e Precificação**: sliders para número de terapeutas, pacientes ativos, sessões/mês e minutos economizados por sessão, comparando:
  - `R$ 150 / profissional ativo`
  - `R$ 79 / paciente ativo`
  - `R$ 1.200 / clínica` (taxa fixa)
- **Importação CSV de Pacientes (Onboarding)**: parser robusto (`parsePatientCsv`) com validação por linha e carregamento imediato na unidade clínica ativa.
- **Tabela de Referências de Mercado**: síntese das práticas aplicadas às POCs.

---

## 6. Arquitetura Técnica

### 6.1 Stack Tecnológica

| Camada | Tecnologia | Função |
| :--- | :--- | :--- |
| **Frontend** | React 19 + TypeScript + Vite 8 | SPA modular e tipada com componentes funcionais |
| **Estilização** | Tailwind CSS v4 (`@tailwindcss/vite`) | Design system clínico, `tabular-nums` e regras `@media print` |
| **Ícones** | `lucide-react` | Iconografia técnica consistente |
| **Backend / Dev Server** | Express 4 + `tsx` (`server.ts`) | API `/api/health`, middleware Vite em dev e serving estático de `dist/` em produção na porta `3000` |
| **Persistência (POC)** | `window.localStorage` (`claraaba_poc_state_v2`) | Persistência imediata de sessões, programas, fila offline, mensagens, consentimento LGPD e práticas diárias |
| **Testes Unitários** | `node:test` + `node:assert/strict` via `tsx` | Suíte determinística das regras de negócio em `src/utils/abaMetrics.test.ts` |

### 6.2 Fluxo de Dados e Separação de Responsabilidades

```text
+-------------------------------------------------------------------+
|  src/App.tsx (Estado Global + Multi-Tenant + localStorage v2)     |
|   ├── patients, programs, sessions, messages, homePractices       |
|   └── offlineQueueIds                                             |
+------------------+------------------------------------------------+
                   | props + callbacks
     +-------------+-------------+--------------+-------------------+
     v             v             v              v                   v
Sidebar.tsx   POC 1:        POC 2:         POC 3:              POC 4:
(Unidade +    Coleta        Evolução &     Portal da           Gestão
Pacientes)    em Sessão     Convênios      Família             & ROI
                   \             |
                    v            v
          src/utils/abaMetrics.ts (Lógica Pura e Auditável)
          ├── computeTrialMetrics()        (indep. + latência)
          ├── buildDeterministicSoapDraft() (rascunho SOAP PT-BR)
          ├── runSentinelComplianceAudit() (auditoria pré-envio)
          ├── checkMasteryCriteria()       (3 sessões >= 80%)
          ├── evaluateAuthorizationStatus()(alertas 85% / 100%)
          ├── calculateClinicRoi()         (3 modelos de preço)
          └── parsePatientCsv() / exportSessionsToCsv()
```

### 6.3 API e Servidor (`server.ts`)

- Em desenvolvimento (`NODE_ENV !== "production"`): Express sobe na porta `3000`, expõe `GET /api/health` (`{ ok: true }`) e monta `vite.middlewares` para servir a SPA.
- Em produção (`NODE_ENV === "production"`): Express serve os artefatos compilados de `dist/` com fallback para `index.html`.
- Não há chaves de API de LLM nem rotas `/api/ai/*`: toda inteligência operacional da POC é determinística no cliente.

---

## 7. Estrutura de Diretórios e Arquivos

```text
.
├── .env.example                    # Variáveis de ambiente de referência (sem segredos)
├── index.html                      # Entrypoint HTML (PT-BR + Google Fonts: Plus Jakarta Sans, DM Sans, IBM Plex Mono)
├── metadata.json                   # Metadados do aplicativo
├── package.json                    # Scripts (dev, start, build, lint) e dependências
├── server.ts                       # Servidor Express + Vite middleware / static dist (porta 3000)
├── tsconfig.json                   # Configuração TypeScript strict/bundler
├── vite.config.ts                  # Configuração Vite + Tailwind v4
└── src/
    ├── App.tsx                     # Orquestração dos 4 módulos POC, multi-tenancy e persistência
    ├── index.css                   # Tokens tipográficos, tabular-nums e folha @media print
    ├── main.tsx                    # Bootstrap React 19
    ├── assets/images/              # Avatares da equipe clínica e fotografia do consultório
    ├── types/
    │   └── clinical.ts             # Contratos TypeScript (Patient, AbaProgram, SessionRecord, SoapNote, AuditEvent...)
    ├── data/
    │   └── seedClinicData.ts       # Unidades multi-tenant, biblioteca multidisciplinar, pacientes e sessões seed
    ├── utils/
    │   ├── abaMetrics.ts           # Funções puras de cálculo ABA, SOAP, auditoria, ROI e CSV
    │   └── abaMetrics.test.ts      # 9 testes unitários cobrindo todas as funções puras
    └── components/
        ├── TopBar.tsx              # Barra superior em 3 zonas (marca, 4 abas POC e CTA Nova Sessão)
        ├── Sidebar.tsx             # Seletor de unidade clínica, busca de pacientes e perfis da equipe
        ├── SessionCollectorPoc.tsx # POC 1: coleta tátil, cronômetro BORIS/ABC, modo offline e SOAP
        ├── EvolutionReportsPoc.tsx # POC 2: gráfico longitudinal, biblioteca de programas, guias e auditoria
        ├── FamilyPortalPoc.tsx     # POC 3: portal em PT-BR, checklist diário em casa, chat e LGPD
        └── ClinicManagementPoc.tsx # POC 4: KPIs, simulador de ROI, importação CSV e tabela de benchmarks
```

---

## 8. Como Executar, Testar e Compilar Localmente

### Pré-requisitos
- **Node.js** 20+ (ou 22+)
- **npm** (ou bun)

### Instalação e Execução em Desenvolvimento

```bash
# 1. Instalar dependências
npm install

# 2. Subir o servidor de desenvolvimento (Express + Vite na porta 3000)
npm run dev
```

Acesse `http://localhost:3000` no navegador.

### Testes Unitários, Verificação de Tipos e Build

```bash
# Executar a suíte de 9 testes unitários da regra de negócio (abaMetrics)
npx tsx --test src/utils/abaMetrics.test.ts

# Verificar tipagem TypeScript
npm run lint

# Gerar build de produção em dist/
npm run build

# Servir build de produção
NODE_ENV=production npm start
```

> **Nota sobre testes de interface**: se desejar restaurar os dados iniciais de demonstração a qualquer momento, limpe a chave `claraaba_poc_state_v2` no `localStorage` do navegador.

---

## 9. Diretrizes de Interface e Escopo Atual

- **Design clínico de alta legibilidade**: hierarquia tipográfica clara (`Plus Jakarta Sans` + `DM Sans` + `IBM Plex Mono` com `tabular-nums` para métricas numéricas), cartões planos sem caixas aninhadas excessivas, ausência de badges decorativos e controles de ação direta em linha única.
- **Escopo de POC**: nesta fase de validação, a persistência ocorre localmente no navegador (`localStorage`) com dados iniciais realistas para demonstração imediata. A evolução para produção multi-clínica prevê persistência em banco relacional/Firebase com controle de acesso por perfil (RBAC), assinatura eletrônica ICP-Brasil/CFP e integração direta ao padrão TISS de faturamento de operadoras.
