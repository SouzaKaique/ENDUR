/*
 * ENDUR — dados dos treinos
 * --------------------------------------------------------------
 * Edite aqui os dias e exercícios.
 * Depois de editar, suba a versão do cache em sw.js (ex.: endur-v2 → endur-v3).
 *
 * A ordem dos dias segue a semana: 1º = segunda, 2º = terça...
 * No fim de semana (ou em qualquer dia sem treino), o app abre no 1º.
 *
 * Campos de cada dia:
 *   id      → identificador único (não mude depois de usar, senão perde o progresso salvo)
 *   label   → texto da aba (SEG, TER...)
 *   tag     → letra do treino (A, B, C…), aparece como "Treino A"
 *   title   → nome do treino
 *   color   → "forca" (azul), "cond" (laranja) ou "bracos" (verde-limão)
 *   exercises → lista de exercícios:
 *       id     → identificador único (usado para salvar cargas e histórico)
 *       name   → nome exibido
 *       sets   → número de séries/rounds (gera os botões 1, 2, 3…)
 *       reps   → repetições/distância/tempo (texto livre)
 *       cardio → opcional: parte de cardio combinada, feita a cada série (aparece em laranja)
 *       timer  → opcional: { seconds: 90, label: "Remo" } → botão de contagem regressiva no cartão
 *       note   → observação opcional
 *   conditioning → bloco de timer no fim do dia (opcional, use null se não tiver):
 *       { label, title, desc, timer }, com timer de um destes tipos:
 *         { type: "emom",     minutes: 12, stations: ["A", "B", "C"] }
 *         { type: "amrap",    minutes: 12 }
 *         { type: "interval", work: 20, rest: 40, rounds: 10, workLabel: "Forte", restLabel: "Leve" }
 *         { type: "stopwatch", rounds: 5 }   // rounds = meta (opcional)
 */
var CORRIDA = "Corrida na esteira · 500 m";

window.ENDUR_DATA = {
  footer: "",
  days: [
    {
      id: "seg",
      label: "SEG",
      tag: "A",
      title: "Peito e tríceps",
      color: "forca",
      exercises: [
        { id: "supino-reto-articulado", name: "Supino reto articulado", sets: 4, reps: "8–10" },
        { id: "supino-incl-barra", name: "Supino inclinado barra", sets: 4, reps: "8–10" },
        { id: "sled-push-pull", name: "Sled push & pull", sets: 3, reps: "2 ida e volta", cardio: CORRIDA },
        { id: "triceps-frances-halter", name: "Tríceps francês com halter", sets: 4, reps: "10–12" },
        { id: "elev-lateral-halter", name: "Elevação lateral com halter", sets: 3, reps: "10–12", cardio: "Escalada · 5 min", timer: { seconds: 300, label: "Escalada" } }
      ],
      conditioning: null
    },
    {
      id: "ter",
      label: "TER",
      tag: "B",
      title: "Costas e bíceps",
      color: "forca",
      exercises: [
        { id: "remada-baixa-unilateral", name: "Remada baixa unilateral máquina", sets: 4, reps: "8–10" },
        { id: "prancha", name: "Prancha", sets: 3, reps: "1 min", cardio: CORRIDA, timer: { seconds: 60, label: "Prancha" } },
        { id: "remada-pronada-articulada", name: "Remada pronada articulada", sets: 4, reps: "8–10" },
        { id: "puxada-pronada-articulada", name: "Puxada pronada articulada", sets: 4, reps: "10–12" },
        { id: "wall-ball", name: "Wall ball", sets: 3, reps: "15", cardio: CORRIDA },
        { id: "rosca-scott", name: "Rosca Scott", sets: 4, reps: "10–12" }
      ],
      conditioning: null
    },
    {
      id: "qua",
      label: "QUA",
      tag: "C",
      title: "Ombro, abdômen e panturrilha",
      color: "cond",
      exercises: [
        { id: "flexao-chao", name: "Flexão de braço no chão", sets: 3, reps: "10", cardio: CORRIDA },
        { id: "thruster-halter", name: "Thruster com halter", sets: 3, reps: "20", cardio: "Remo · 90 s", timer: { seconds: 90, label: "Remo" } },
        { id: "elev-lateral-polia", name: "Elevação lateral na polia", sets: 4, reps: "8–10" },
        { id: "elev-frontal-alternada", name: "Elevação frontal alternada (halter, pegada neutra)", sets: 3, reps: "10–12", cardio: CORRIDA },
        { id: "facepull", name: "Facepull", sets: 3, reps: "10–12" },
        { id: "panturrilha-leg-horizontal", name: "Panturrilha no leg horizontal", sets: 3, reps: "10–12" }
      ],
      conditioning: null
    },
    {
      id: "qui",
      label: "QUI",
      tag: "D",
      title: "Membros inferiores",
      color: "forca",
      exercises: [
        { id: "agachamento-smith-livre", name: "Agachamento Smith ou livre", sets: 4, reps: "8–10" },
        { id: "elevacao-pelvica", name: "Elevação pélvica", sets: 3, reps: "10–12" },
        { id: "cadeira-extensora", name: "Cadeira extensora", sets: 4, reps: "10–12" },
        { id: "avanco", name: "Avanço", sets: 3, reps: "12", cardio: CORRIDA },
        { id: "cadeira-flexora", name: "Cadeira flexora", sets: 4, reps: "10–12" },
        { id: "stiff", name: "Stiff", sets: 4, reps: "8–10" },
        { id: "cadeira-abdutora", name: "Cadeira abdutora", sets: 3, reps: "12–15", cardio: CORRIDA }
      ],
      conditioning: null
    },
    {
      id: "sex",
      label: "SEX",
      tag: "E",
      title: "Upper",
      color: "bracos",
      exercises: [
        { id: "remada-curvada-supinada", name: "Remada curvada pegada supinada", sets: 3, reps: "8–10", cardio: CORRIDA },
        { id: "supino-reto-barra", name: "Supino reto com barra", sets: 3, reps: "8–10" },
        { id: "rosca-alternada-halter", name: "Rosca alternada com halter", sets: 4, reps: "10–12", cardio: "Air bike · 90 s", timer: { seconds: 90, label: "Air bike" } },
        { id: "farmers-carry", name: "Farmer's carry", sets: 4, reps: "2 ida e volta", cardio: CORRIDA },
        { id: "triceps-testa-polia", name: "Tríceps testa polia", sets: 4, reps: "12–15" },
        { id: "abdominal-remador", name: "Abdominal remador", sets: 3, reps: "15", cardio: CORRIDA }
      ],
      conditioning: null
    }
  ]
};
