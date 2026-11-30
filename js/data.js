/*
 * ENDUR — dados dos treinos
 * --------------------------------------------------------------
 * Edite aqui os dias, exercícios e o bloco de condicionamento.
 * Depois de editar, suba a versão do cache em sw.js (ex.: endur-v1 → endur-v2).
 *
 * Campos de cada dia:
 *   id      → identificador único (não mude depois de usar, senão perde o progresso salvo)
 *   label   → texto da aba (SEG, TER...)
 *   title   → nome do treino
 *   color   → "forca" (azul), "cond" (laranja) ou "bracos" (verde-limão)
 *   exercises → lista de exercícios:
 *       id    → identificador único dentro do dia (usado para salvar cargas e histórico)
 *       name  → nome exibido
 *       sets  → número de séries (gera os botões 1, 2, 3…)
 *       reps  → repetições/distância/tempo (texto livre)
 *       note  → observação opcional
 *   conditioning → bloco do timer (ou null se não tiver):
 *       label → título pequeno (ex.: "Condicionamento")
 *       title → resumo do bloco
 *       desc  → detalhes opcionais
 *       timer → um dos tipos:
 *         { type: "emom",     minutes: 12, stations: ["A", "B", "C"] }
 *         { type: "amrap",    minutes: 12 }
 *         { type: "interval", work: 20, rest: 40, rounds: 10, workLabel: "Forte", restLabel: "Leve" }
 *         { type: "stopwatch", rounds: 5 }   // rounds = meta (opcional)
 */
window.ENDUR_DATA = {
  footer: "Aquecimento 5–8 min antes de todo treino · 75–90 min por sessão",
  days: [
    {
      id: "seg",
      label: "SEG",
      title: "Empurrar + tríceps",
      color: "forca",
      exercises: [
        { id: "supino-reto", name: "Supino reto", sets: 4, reps: "6–8" },
        { id: "supino-incl-halter", name: "Supino inclinado halter", sets: 3, reps: "8–10" },
        { id: "desenv-halter", name: "Desenvolvimento halter", sets: 3, reps: "8–10" },
        { id: "elev-lateral-polia", name: "Elevação lateral polia", sets: 3, reps: "12–15" },
        { id: "triceps-testa-frances", name: "Tríceps testa + francês polia", sets: 3, reps: "10–12", note: "Bi-set: um logo após o outro" }
      ],
      conditioning: {
        label: "Condicionamento",
        title: "EMOM 12'",
        desc: "Wall ball · Airbike · KB swing — troca de estação a cada minuto",
        timer: { type: "emom", minutes: 12, stations: ["Wall ball", "Airbike", "KB swing"] }
      }
    },
    {
      id: "ter",
      label: "TER",
      title: "Pernas + trenó + corrida",
      color: "forca",
      exercises: [
        { id: "agachamento", name: "Agachamento", sets: 4, reps: "6–8" },
        { id: "leg-press", name: "Leg press", sets: 3, reps: "10–12" },
        { id: "afundo-kb", name: "Afundo com KB", sets: 3, reps: "20 passos" },
        { id: "cadeira-flexora", name: "Cadeira flexora", sets: 3, reps: "10–12" }
      ],
      conditioning: {
        label: "Condicionamento",
        title: "5 rounds",
        desc: "Sled push/pull 20 m + 400 m trote",
        timer: { type: "stopwatch", rounds: 5 }
      }
    },
    {
      id: "qua",
      label: "QUA",
      title: "Puxar + bíceps",
      color: "forca",
      exercises: [
        { id: "puxada-pronada", name: "Puxada pronada", sets: 4, reps: "8–10" },
        { id: "remada-curvada", name: "Remada curvada", sets: 4, reps: "8" },
        { id: "remada-unilateral", name: "Remada unilateral", sets: 3, reps: "10" },
        { id: "facepull", name: "Facepull", sets: 3, reps: "15" },
        { id: "rosca-direta-martelo", name: "Rosca direta + martelo", sets: 3, reps: "10–12", note: "Bi-set" }
      ],
      conditioning: {
        label: "Condicionamento",
        title: "AMRAP 12'",
        desc: "Farmer 40 m · Remo 250 m · KB swing",
        timer: { type: "amrap", minutes: 12 }
      }
    },
    {
      id: "qui",
      label: "QUI",
      title: "Motor (simulado Hyrox)",
      color: "cond",
      exercises: [
        { id: "est-sled-push", name: "500 m corrida + Sled push", sets: 1, reps: "1 round" },
        { id: "est-wall-ball", name: "500 m corrida + Wall ball", sets: 1, reps: "1 round" },
        { id: "est-farmer", name: "500 m corrida + Farmer", sets: 1, reps: "1 round" },
        { id: "est-afundo", name: "500 m corrida + Afundo", sets: 1, reps: "1 round" },
        { id: "est-sled-pull", name: "500 m corrida + Sled pull", sets: 1, reps: "1 round" },
        { id: "est-remo", name: "500 m corrida + Remo 500 m", sets: 1, reps: "1 round" },
        { id: "prancha", name: "Core: prancha", sets: 3, reps: "45 s" },
        { id: "abdominal-polia", name: "Core: abdominal polia", sets: 3, reps: "15" },
        { id: "elev-pernas", name: "Core: elevação de pernas", sets: 3, reps: "12" }
      ],
      conditioning: {
        label: "Simulado Hyrox",
        title: "6× 500 m corrida + 1 estação",
        desc: "Cronometre o simulado inteiro e marque cada round",
        timer: { type: "stopwatch", rounds: 6 }
      }
    },
    {
      id: "sex",
      label: "SEX",
      title: "Full body força",
      color: "forca",
      exercises: [
        { id: "terra", name: "Terra", sets: 4, reps: "5" },
        { id: "supino-incl-barra", name: "Supino inclinado barra", sets: 3, reps: "8" },
        { id: "bulgaro-smith", name: "Búlgaro Smith", sets: 3, reps: "8" },
        { id: "puxada-supinada", name: "Puxada supinada", sets: 3, reps: "8–10" },
        { id: "elevacao-pelvica", name: "Elevação pélvica", sets: 3, reps: "10" }
      ],
      conditioning: {
        label: "Condicionamento",
        title: "Airbike 10× 20\" forte / 40\" leve",
        desc: "",
        timer: { type: "interval", work: 20, rest: 40, rounds: 10, workLabel: "Forte", restLabel: "Leve" }
      }
    },
    {
      id: "sab",
      label: "SÁB",
      title: "Superiores · foco braços",
      color: "bracos",
      exercises: [
        { id: "supino-incl-remada-artic", name: "Supino inclinado + remada articulada", sets: 3, reps: "10–12", note: "Bi-set" },
        { id: "desenv-maq-elev-lateral", name: "Desenvolvimento máquina + elevação lateral", sets: 3, reps: "10–12", note: "Bi-set" },
        { id: "scott-frances-halter", name: "Scott + francês halter", sets: 4, reps: "10–12", note: "Bi-set" },
        { id: "rosca-polia-triceps-corda", name: "Rosca polia + tríceps corda", sets: 3, reps: "12–15", note: "Bi-set" },
        { id: "martelo-cross-mergulho", name: "Martelo cross + mergulho", sets: 3, reps: "12 / máx.", note: "Bi-set" }
      ],
      conditioning: null
    }
  ]
};
