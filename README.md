# ENDUR

App de treino (PWA) para iPhone: abre pelo ícone da Tela de Início, em tela cheia e offline.

**Abrir:** https://souzakaique.github.io/ENDUR/ (no iPhone, use o Safari e adicione à Tela de Início; veja o passo 4)
Só HTML, CSS e JavaScript puro. Não tem framework nem etapa de build.

```
ENDUR/
├─ index.html              página única
├─ css/styles.css          visual (tema escuro fixo)
├─ js/data.js              ← treino padrão (edite aqui ou pelo app)
├─ js/app.js               lógica da interface
├─ js/icons.js             ícones em SVG
├─ js/parser.js            leitor de treino colado em texto
├─ js/share.js             card de compartilhamento (imagem)
├─ manifest.webmanifest    dados do app instalado (nome, ícones, cores)
├─ sw.js                   service worker (cache offline)
├─ icons/                  icon.svg + PNGs gerados
└─ tools/make_icons.py     script que gera os PNGs a partir do desenho
```

## O que o app faz

Visual no estilo de app do iPhone: barra de abas embaixo, título grande que encolhe ao rolar, janelas que sobem de baixo e tema escuro.

**Perfil:** na primeira abertura o app pergunta seu nome. Ele aparece na saudação ("Boa tarde, Kaique"), no avatar e no card de compartilhamento. Dá para mudar em Ajustes.

**Treino**
- Seletor da semana SEG a SEX (Treinos A a E), com ✓ nos treinos já feitos nesta semana. O app abre no treino do dia, e no sábado e no domingo abre no Treino A.
- Resumo do dia com anel de progresso e **cronômetro da sessão**. Ele começa ao tocar em "Iniciar treino" ou ao marcar a primeira série.
- Cartões compactos com séries, carga com botões **− / +** (2,5 kg), nota e a **última carga** usada. Quando todas as séries estão feitas, o cartão fecha sozinho. Toque no título para abrir de novo.
- Cardio combinado (ex.: "Corrida na esteira · 500 m") aparece em laranja, e cada série vale um round. Exercícios com tempo (Escalada, Prancha, Remo, Air bike) têm um timer no próprio cartão.
- Descanso flutuante acima da barra de abas (60 s / 90 s / 2 min), que começa sozinho ao marcar uma série.
- **Concluir treino** mostra um resumo (duração, séries, exercícios) e salva no histórico.
- **Compartilhar (estilo Strava):** ao concluir, o app gera uma imagem 1080×1350 com seu nome, treino, duração, séries, distância corrida e cargas de destaque. No iPhone o botão abre o menu de compartilhar (Instagram, WhatsApp, Salvar imagem...). Treinos antigos também podem ser compartilhados pelo Histórico.
- Bloco de condicionamento opcional em `data.js`: EMOM, AMRAP, intervalado ou cronômetro, com contador de rounds.

**Histórico:** estatísticas (treinos nesta semana, semanas seguidas, total) e lista por mês com duração e cargas.

**Progresso:** escolha um exercício e veja o gráfico de evolução da carga, com recorde, primeira carga, variação e registros.

**Ajustes:** nome, **editar treinos**, **importar treino por texto**, descanso padrão, descanso automático, sons, manter tela ligada, exportar/importar backup e apagar dados.

**Editar treinos pelo app:** em Ajustes → Editar treinos você muda letra, nome e cor de cada dia (até 6, de SEG a SÁB), e adiciona, remove ou reordena exercícios (séries, reps, cardio combinado e timer). Ao salvar, esse plano fica no aparelho e vale no lugar do `data.js`. "Restaurar treino padrão" volta ao `data.js`.

**Importar treino por texto:** em Ajustes → Importar treino por texto, cole o treino como veio do treinador. Exemplo:

```
Treino A - Peito e Tríceps
● Supino reto articulado - 4x8 a 10
● Sled push and pull (3x2 ida e volta) + Corrida na esteira (3x500metros)
● Air bike (90 segundos) + Rosca alternada com halter - 4x10 a 12
```

Cada "Treino X - nome" vira um dia. Os combinados com "+" viram exercício + cardio, e tempos ("90 segundos", "5 minutos") viram timer. O resultado abre no editor para você revisar antes de salvar.

- Bipes nas trocas. O áudio é liberado no primeiro toque na tela, por exigência do iOS.
  > No iPhone o **botão de silencioso (lateral)** também silencia o Web Audio. Para ouvir os bipes, deixe o som ligado.
- A tela fica ligada durante o treino (Screen Wake Lock, iOS 16.4+). Se o aparelho não suportar, o app segue sem isso.
- Aberto pelo Safari, o app mostra um aviso ensinando a instalar na Tela de Início.

Os dados ficam no `localStorage` do aparelho, na chave `endur.v1`. Não tem login nem servidor.
**Faça backup de vez em quando** (Ajustes → Exportar backup → "Salvar em Arquivos"). Se você apagar o app da Tela de Início, o iOS apaga os dados junto.

---

## Editar o treino padrão no código

O jeito mais fácil é editar pelo próprio app (veja acima). Para mudar o treino **padrão** (o que aparece para quem abre o app pela primeira vez), abra `js/data.js`. Cada dia tem este formato:

```js
{
  id: "seg", label: "SEG", title: "Treino A · Peito e tríceps", color: "forca", // forca | cond | bracos
  exercises: [
    { id: "supino-reto-articulado", name: "Supino reto articulado", sets: 4, reps: "8–10" },
    { id: "sled-push-pull", name: "Sled push & pull", sets: 3, reps: "2 ida e volta",
      cardio: "Corrida na esteira · 500 m" },                     // parte de cardio combinada (opcional)
    { id: "elev-lateral-halter", name: "Elevação lateral com halter", sets: 3, reps: "10–12",
      cardio: "Escalada · 5 min", timer: { seconds: 300, label: "Escalada" } } // botão de timer (opcional)
  ],
  conditioning: null   // ou um bloco de timer no fim do dia (veja abaixo)
}
```

A ordem dos dias segue a semana: o 1º é segunda, o 2º é terça, e assim por diante. Num dia sem treino, o app abre no 1º.

O bloco `conditioning` é opcional. Hoje nenhum treino usa, mas ele continua disponível:

```js
conditioning: { label: "Condicionamento", title: "EMOM 12'", desc: "…",
  timer: { type: "emom", minutes: 12, stations: ["Wall ball", "Airbike", "KB swing"] } }
```

Tipos de timer do bloco:

| type        | campos                                                     |
|-------------|------------------------------------------------------------|
| `emom`      | `minutes`, `stations` (lista que gira a cada minuto)       |
| `amrap`     | `minutes`                                                  |
| `interval`  | `work`, `rest` (segundos), `rounds`, `workLabel`, `restLabel` |
| `stopwatch` | `rounds` (meta, opcional)                                  |

Use `conditioning: null` para um dia sem bloco.

> ⚠️ Não mude o `id` de um exercício que você já usa. As cargas salvas e o histórico ficam ligados a esse `id`.

### ⚠️ Toda vez que mudar QUALQUER arquivo: suba a versão do cache

No início do `sw.js`:

```js
const CACHE_NAME = 'endur-v5';   // → mude para 'endur-v6', depois 'endur-v7'...
```

O service worker serve tudo do cache (é isso que faz funcionar offline). Se a versão não mudar, o iPhone continua mostrando os arquivos antigos.
Depois de publicar, abra o app **duas vezes**: na primeira ele baixa a versão nova e na segunda ela já aparece. Se não aparecer, feche o app pelo seletor de apps e abra de novo.

---

## 1. Testar no PC

Abra o **PowerShell** dentro da pasta `ENDUR`. No Explorador de Arquivos, entre na pasta, clique na barra de endereço, digite `powershell` e aperte Enter. Depois rode:

```powershell
python -m http.server 8000
```

Resultado esperado: `Serving HTTP on :: port 8000 (http://[::]:8000/) ...`. Deixe essa janela aberta, pois fechar a janela desliga o servidor. Para parar, use `Ctrl + C`.

Abra **http://localhost:8000** no Chrome ou no Edge e confira:

- [ ] Abre no treino de hoje (no sábado e no domingo, Treino A). O dia de hoje tem um pontinho no seletor da semana.
- [ ] Marcar uma série pinta o botão, atualiza "X de Y séries feitas" e inicia o descanso flutuante e o cronômetro da sessão, com bipes no 3‑2‑1 e no fim.
- [ ] Digitar uma carga e apertar **F5** mantém a carga e as séries.
- [ ] Os botões de timer dos exercícios funcionam (ex.: SEG "⏱ Escalada 5:00", QUA "⏱ Remo 1:30"): contam regressivamente, bipam no 3‑2‑1 e no fim, e param quando tocados de novo.
- [ ] **Concluir treino** mostra o resumo e, ao salvar, o treino aparece em **Histórico**, a carga aparece como "Últ. X kg" no exercício e o gráfico aparece em **Progresso**.
- [ ] Em **Ajustes**, "Exportar backup" baixa o `.json`, e "Importar backup" com esse arquivo restaura tudo.
- [ ] F12 → aba **Application**: em *Manifest*, o nome ENDUR e os ícones aparecem sem erro. Em *Service workers*, o `sw.js` está "activated". Marque *Offline* e recarregue: o app continua abrindo.
- [ ] F12 → ícone de celular (Ctrl+Shift+M) → escolha "iPhone 14 Pro" para ver o layout no tamanho do iPhone.

Para gerar os ícones de novo (só precisa se mudar o desenho):

```powershell
python -m pip install pillow
```
```powershell
python tools/make_icons.py
```

## 2. Teste rápido no iPhone pelo Wi‑Fi (só layout)

Com o servidor do passo 1 rodando, descubra o IP do PC num **segundo** PowerShell:

```powershell
ipconfig
```

Procure o "Endereço IPv4" do adaptador Wi‑Fi (ex.: `192.168.0.15`). No iPhone, ligado na **mesma rede Wi‑Fi**, abra no Safari `http://192.168.0.15:8000`.

- Se não abrir, o Firewall do Windows pode estar bloqueando. Na primeira vez que o Python rodar, permita o acesso em "Redes privadas".
- ⚠️ Por **HTTP** o iPhone **não ativa o service worker**, então o modo offline não funciona por aqui. Esse teste serve só para ver o layout, os toques e os timers. O teste offline de verdade é pelo GitHub Pages (HTTPS).

## 3. Publicação (GitHub Pages)

- Repositório: https://github.com/SouzaKaique/ENDUR
- App no ar: **https://souzakaique.github.io/ENDUR/**

### Ativar o Pages (só uma vez)

No GitHub, abra o repositório e vá em **Settings → Pages**. Em *Build and deployment* → *Source*, escolha **Deploy from a branch**. Em *Branch*, escolha **main** e a pasta **/ (root)**, e clique em **Save**. Em 1 ou 2 minutos o endereço acima passa a funcionar. O andamento aparece na aba **Actions** do repositório.

### Publicar alterações

1. Suba a versão do cache no `sw.js` (ex.: `endur-v5` → `endur-v6`).
2. No PowerShell, dentro da pasta `ENDUR`, rode um comando de cada vez:

```powershell
git add .
```
```powershell
git commit -m "Atualiza treinos"
```
```powershell
git push
```

Depois de 1 ou 2 minutos a nova versão está no ar.

## 4. Instalar no iPhone

1. No **Safari** (precisa ser o Safari), abra **https://souzakaique.github.io/ENDUR/**.
2. Toque no botão **Compartilhar** (quadrado com seta) e depois em **Adicionar à Tela de Início**. O nome sugerido é "ENDUR". Toque em **Adicionar**.
3. Abra pelo **ícone**. O app deve aparecer em tela cheia, sem a barra do Safari.
4. Use o app uma vez com internet, para ele guardar tudo no cache. Depois ative o **modo avião**, feche o app pelo seletor de apps e abra de novo pelo ícone. Ele deve continuar funcionando.

**Receber atualizações:** depois de um `git push` (com a versão do cache aumentada), abra o app com internet, feche pelo seletor de apps e abra de novo. A segunda abertura já mostra a versão nova. Não precisa remover nem reinstalar o ícone, e se remover, perde os dados.

> O app instalado e o Safari guardam dados **separados**. Os treinos salvos no ícone não aparecem se você abrir o site pelo Safari, e vice‑versa. Para passar dados de um para o outro, use Exportar/Importar.
