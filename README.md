# ENDUR

App de treino (PWA) para iPhone: abre pelo ícone da Tela de Início, em tela cheia e offline.
Só HTML, CSS e JavaScript puro. Não tem framework nem etapa de build.

```
ENDUR/
├─ index.html              página única
├─ css/styles.css          visual (tema escuro fixo)
├─ js/data.js              ← OS TREINOS (edite aqui)
├─ js/app.js               lógica da interface
├─ manifest.webmanifest    dados do app instalado (nome, ícones, cores)
├─ sw.js                   service worker (cache offline)
├─ icons/                  icon.svg + PNGs gerados
└─ tools/make_icons.py     script que gera os PNGs a partir do desenho
```

## O que o app faz

- Abas SEG a SÁB. O app abre no dia de hoje, e no domingo abre na segunda.
- Cada exercício tem botões de série, campo de carga (kg) e campo de observação. Ao lado do campo de carga aparece a **última carga usada** (vinda do histórico).
- Barra de progresso do dia, botão **Recomeçar o dia** (zera as séries e mantém cargas e observações) e botão **Concluir treino** (salva no histórico).
- Descanso fixo no rodapé (60 s / 90 s / 2 min). Ele começa sozinho quando você marca uma série.
- Timer do condicionamento conforme `data.js`: EMOM (minuto atual + estação da vez), AMRAP (regressivo), intervalado (forte/leve com rounds) e cronômetro progressivo. Todos têm contador de rounds e contagem 3‑2‑1 antes de começar.
- Bipes nas trocas. O áudio é liberado no primeiro toque na tela, por exigência do iOS.
  > No iPhone o **botão de silencioso (lateral)** também silencia o Web Audio. Para ouvir os bipes, deixe o som ligado.
- A tela fica ligada durante o treino (Screen Wake Lock, iOS 16.4+). Se o aparelho não suportar, o app simplesmente segue sem isso.
- **Histórico** com os treinos concluídos, do mais recente para o mais antigo. Toque num treino para ver os detalhes.
- **Exportar / Importar dados** em `.json`.

Os dados ficam no `localStorage` do aparelho, na chave `endur.v1`. Não tem login nem servidor.
**Faça backup de vez em quando** (Histórico → Exportar dados → "Salvar em Arquivos"). Se você apagar o app da Tela de Início, o iOS apaga os dados junto.

---

## Editar os treinos

Abra `js/data.js`. Cada dia tem este formato:

```js
{
  id: "seg", label: "SEG", title: "Empurrar + tríceps", color: "forca", // forca | cond | bracos
  exercises: [
    { id: "supino-reto", name: "Supino reto", sets: 4, reps: "6–8", note: "opcional" }
  ],
  conditioning: {
    label: "Condicionamento", title: "EMOM 12'", desc: "…",
    timer: { type: "emom", minutes: 12, stations: ["Wall ball", "Airbike", "KB swing"] }
  }
}
```

Tipos de timer:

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
const CACHE_NAME = 'endur-v1';   // → mude para 'endur-v2', depois 'endur-v3'...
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

- [ ] Abre na aba do dia de hoje (no domingo, SEG). A aba de hoje tem um pontinho.
- [ ] Marcar uma série pinta o botão, atualiza "X de Y séries feitas" e inicia o descanso no rodapé, com bipes no 3‑2‑1 e no fim.
- [ ] Digitar uma carga e apertar **F5** mantém a carga e as séries.
- [ ] O timer de condicionamento funciona: SEG = EMOM, TER/QUI = cronômetro, QUA = AMRAP, SEX = intervalado. Os botões + / − de rounds funcionam.
- [ ] **Concluir treino** leva o treino para a tela **Histórico**, e a carga aparece como "últ. X kg" no exercício.
- [ ] **Exportar dados** baixa o `.json`, e **Importar dados** com esse arquivo restaura tudo.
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

## 3. Publicar no GitHub Pages

1. Crie uma conta em github.com, se ainda não tiver.
2. Clique em **New repository**, com o nome **`treino-app`**, **Public** e **sem** README (o projeto já tem um). Clique em *Create repository*.
3. No PowerShell, dentro da pasta `ENDUR`, rode um comando de cada vez (troque `SEU-USUARIO`):

```powershell
git init
```
```powershell
git add .
```
```powershell
git commit -m "ENDUR: primeira versão"
```
```powershell
git branch -M main
```
```powershell
git remote add origin https://github.com/SEU-USUARIO/treino-app.git
```
```powershell
git push -u origin main
```

   Se o git pedir nome e e‑mail no commit, configure uma vez com `git config --global user.name "Seu Nome"` e `git config --global user.email "seu@email"`. No `push`, vai abrir uma janela de login do GitHub.

4. No GitHub, abra o repositório e vá em **Settings → Pages**. Em *Build and deployment* → *Source*, escolha **Deploy from a branch**. Em *Branch*, escolha **main** e a pasta **/ (root)**, e clique em **Save**.
5. Espere 1 ou 2 minutos. O endereço aparece no topo da página: **https://SEU-USUARIO.github.io/treino-app/**

Para publicar alterações depois (lembre de subir a versão do cache no `sw.js`):

```powershell
git add .
```
```powershell
git commit -m "Atualiza treinos"
```
```powershell
git push
```

## 4. Instalar no iPhone

1. No **Safari** (precisa ser o Safari), abra `https://SEU-USUARIO.github.io/treino-app/`.
2. Toque no botão **Compartilhar** (quadrado com seta) e depois em **Adicionar à Tela de Início**. O nome sugerido é "ENDUR". Toque em **Adicionar**.
3. Abra pelo **ícone**. O app deve aparecer em tela cheia, sem a barra do Safari.
4. Use o app uma vez com internet, para ele guardar tudo no cache. Depois ative o **modo avião**, feche o app pelo seletor de apps e abra de novo pelo ícone. Ele deve continuar funcionando.

> O app instalado e o Safari guardam dados **separados**. Os treinos salvos no ícone não aparecem se você abrir o site pelo Safari, e vice‑versa. Para passar dados de um para o outro, use Exportar/Importar.
