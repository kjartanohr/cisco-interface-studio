# CONTRIBUTING.md — Detaljert Oppskrift: Utvikle, Teste, Laste opp og Merge Ny Funksjon

Denne guiden beskriver **hele prosessen fra start til mål** — både for deg som kursdeltaker/utvikler (og din AI-kodeassistent) og for den som gjennomgår og merger Pull Requests inn i fellesprosjektet.

> **Hovedregel:** Testplanen ([`TEST_PLAN.md`](./TEST_PLAN.md), trinn **T0–T6**) følger oss i hvert eneste steg. Vi går aldri videre til neste fase før teststeget i nåværende fase er grønt.

---

## Oversikt over Arbeidsflyten

```mermaid
flowchart LR
    A["Fase 1: Fork, Clone & T0 Baseline"] --> B["Fase 2: Oppgavevalg, Branch & T1 Testdesign"]
    B --> C["Fase 3: Modulær Koding + T2/T3/T4 Tester"]
    C --> D["Fase 4: Rebase, T5 Gate, Push & PR"]
    D --> E["Fase 5: CI, Code Review, Merge & T6 Live-sjekk"]
```

---

## Fase 1 — Klargjøring av Miljø, Fork og T0 Baseline-test

### 1.1 Sjekk nødvendige verktøy
Åpne terminalen (PowerShell på Windows, Terminal på macOS/Linux) og bekreft at verktøyene er på plass:

```bash
git --version
node --version
python --version   # (eller python3 --version på macOS/Linux)
gh --version       # Valgfritt, men sterkt anbefalt (GitHub CLI)
```

Hvis du har `gh` installert, sjekk innlogging:
```bash
gh auth status
```
*(Er du ikke innlogget, kjør `gh auth login` og velg `GitHub.com` -> `HTTPS` -> `Login with a web browser`.)*

### 1.2 Lag egen Fork og klon repoet lokalt
Siden alle deltakere leverer kode til samme prosjekt, jobber hver deltaker mot sin **egen Fork (`origin`)**, mens hovedprosjektet heter **`upstream`**.

**Alternativ A — Med GitHub CLI (`gh`):**
```bash
gh repo fork kjartanohr/cisco-interface-studio --clone
cd cisco-interface-studio
```
Dette oppretter automatisk din personlige fork på GitHub, kloner mappen lokalt og setter opp både `origin` (din fork) og `upstream` (`kjartanohr/cisco-interface-studio`).

**Alternativ B — Uten `gh` (via nettleser + vanlig `git`):**
1. Åpne https://github.com/kjartanohr/cisco-interface-studio og klikk **Fork** øverst til høyre.
2. Klon din egen fork og legg til `upstream`:
   ```bash
   git clone https://github.com/<DITT-BRUKERNAVN>/cisco-interface-studio.git
   cd cisco-interface-studio
   git remote add upstream https://github.com/kjartanohr/cisco-interface-studio.git
   ```

Dobbeltsjekk at begge remotes peker riktig:
```bash
git remote -v
```

### 1.3 Kjør Teststeg T0 (Baseline-gate) og start lokal nettleser
Før du endrer noe som helst:

```bash
# 1. Kjør eksisterende enhetstester (skal gi 7/7 PASS)
node tests/parser-test.js

# 2. Valider alle innebygde AI-skills i repoet
python .github/skills/skill-validator/scripts/validate_skill.py --all
```

Start en lokal utviklingsserver bundet kun til `127.0.0.1` i et eget terminalvindu (eller la AI-agenten starte den i bakgrunnen):
```bash
python -m http.server 8088 --bind 127.0.0.1
```
Åpne `http://127.0.0.1:8088` i nettleseren slik at du ser applikasjonen live mens du utvikler.

---

## Fase 2 — Velg Oppgave, Opprett Branch og Planlegg Tester (T1)

### 2.1 Unngå dobbeltarbeid — sjekk åpne PR-er og `TASKS.md`
Se hvilke oppgaver andre deltakere allerede har startet på eller levert:
```bash
gh pr list --repo kjartanohr/cisco-interface-studio --state all --limit 30
```
Åpne [`TASKS.md`](./TASKS.md) og velg en `OPEN` oppgave (f.eks. `TASK-003`, `TASK-006`, `TASK-010`, `TASK-017` eller en egen idé). Merk deg **foreslått modulfilnavn** og **testfilnavn** under oppgaven!

### 2.2 Opprett alltid en egen Feature-branch fra oppdatert `upstream/main`
Jobb **aldri** direkte på `main`-branchen. Kjør:

```bash
git fetch upstream main
git checkout -B feat/TASK-006-security-score upstream/main
```
*(Bytt ut `TASK-006-security-score` med ID og kort navn for din oppgave.)*

### 2.3 Forstå datamodellen du kobler deg på
Når brukeren limer inn en `show running-config` eller `show tech`, bygger `CiscoParser.parseCiscoConfig(rawText)` et `model`-objekt med følgende struktur:

```javascript
// model-objektet fra CiscoParser.parseCiscoConfig(rawText):
{
  hostname: "lab-dist-sw01",
  detectedDialect: "smb", // "ios" (Catalyst IOS/IOS-XE) eller "smb" (SG300/CBS)
  systemInfo: {
    hasShowTech: true,
    description: "28-Port Gigabit Managed Switch",
    uptime: "45d 8t 20m",
    swVersion: "1.4.11.5",
    cpuSummary: "5s: 8% · 1m: 14% · 5m: 19%",
    stpMode: "RSTP",
    stpIsRoot: true
  },
  vlans: [
    { id: 1, name: "default", fromConfig: true },
    { id: 10, name: "Klient_LAN", fromConfig: true }
    // ...
  ],
  interfaces: [
    {
      id: "gigabitethernet1",
      name: "gigabitethernet1",
      meta: {
        kind: "physical",     // "physical" | "port-channel" | "svi" | "other"
        shortLabel: "Gi1",    // Kort visningsnavn ("Gi1", "Gi1/0/1", "Te1/1/1", "Po5", "Vl10")
        portIndex: 1
      },
      telemetry: {            // OBS: Kan være null når bruker kun limer inn show running-config!
        mediaType: "1G-Copper",
        linkState: "up",      // "up" | "down" | "not-present" | "err-disabled" | ""
        operSpeed: "100",
        operDuplex: "Full",
        lagSummary: "",
        errDisableReason: "",
        stpState: "Frw",
        stpRole: "Desg",
        rxBytes: 250000000,
        txBytes: 1800000000,
        neighbors: [
          { proto: "LLDP", deviceId: "00:00:5e:00:53:11", remotePort: "Port 1", systemName: "ACC-SW-ETG1", capabilities: "B" }
        ]
      },
      original: { /* Urørt portkonfigurasjon slik den ble parset fra input */ },
      current: {
        shutdown: false,
        description: "Sensor Gateway 01",
        mode: "access",       // "access" | "trunk" | "general" | "routed" | "default" | ...
        accessVlan: 50,
        voiceVlan: "",
        nativeVlan: 1,
        trunkAllowedAll: true,
        trunkVlans: [],       // Sortert array av heltall når trunkAllowedAll === false
        ipAddress: "",        // f.eks. "172.16.10.2 255.255.255.0"
        portfast: "edge",     // "" | "edge" | "trunk" | "disable"
        bpduguard: "enable",  // "" | "enable" | "disable"
        channelGroup: "",     // f.eks. "5"
        channelMode: "",      // "active" | "passive" | "auto" | "on"
        poe: "",              // "" | "auto" | "never" | "static"
        portSecurity: false,
        dhcpSnoopingTrust: false,
        arpInspectionTrust: false,
        dot1x: "off"          // "off" | "dot1x-mab" | "dot1x-only" | "mab-only"
      }
    }
  ]
}
```

> **Viktig:** Hvis funksjonen din endrer innstillinger på en port (f.eks. en «Fiks nå»-knapp), muterer du `port.current` (aldri `port.original`!), og kaller `renderAll()` i `app.js` — så oppdaterer både svitsjpanelet, sjekkpunktene, Diff-fanen, Rollback-fanen og CLI-vinduet seg helt automatisk!

### 2.4 Planlegg Teststeg T1 før koding
Skriv ned hvilke tester som skal ligge i `tests/<modul>-test.js` (jf. [`TEST_PLAN.md`](./TEST_PLAN.md) T1):
1. Fungerer logikken for både `PRESETS.sg300ShowTech` (`smb`) og `PRESETS.catalyst9300` (`ios`)?
2. Fungerer logikken når `port.telemetry` er `null` (`PRESETS.sg300`)?
3. Fungerer logikken på tom konfigurasjon (`parseCiscoConfig("")`) uten `NaN` eller krasj?
4. Forblir `generatePasteCli(model, dialect).text === ""` (0 falske diff-linjer) så lenge brukeren bare åpner/leser visningen din?

---

## Fase 3 — Konfliktfri Implementering og Løpende Testing (T2–T4)

### 3.1 Gullstandarden for modulfiler (Fungerer i Nettleser, `file://` og Node-tester!)
Opprett en egen JS-fil i prosjektroten (f.eks. `security-score.js`) etter dette mønsteret:

```javascript
// Beskrivelse av modulen — ingen eksterne avhengigheter
(function (root) {
  'use strict';

  function calculateSecurityScore(model, dialect) {
    if (!model || !Array.isArray(model.interfaces) || model.interfaces.length === 0) {
      return { score: 100, findings: [] };
    }
    const findings = [];
    // ... ren, testbar beregningslogikk som IKKE muterer model ...
    return { score: 85, findings };
  }

  const api = {
    calculateSecurityScore
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CiscoSecurityScore = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
```

**Hvorfor denne strukturen er gull verdt på workshopen:**
- Du kan teste all logikk lynraskt fra kommandolinjen med `node tests/security-score-test.js`.
- Nettsiden fungerer både på GitHub Pages, `http://127.0.0.1:8088` og rett fra `file://` uten bundlere.
- Nesten all koden din ligger i **dine egne nye filer**, slik at du unngår merge-konflikter i `app.js` og `cisco-parser.js` når 15 andre deltakere merger sine PR-er!

### 3.2 Skriv enhetstesten (`tests/<funksjon>-test.js`)
Lag en dedikert testfil i `tests/` som bruker innebygd `node:assert/strict`:

```javascript
'use strict';

const assert = require('node:assert/strict');
const { PRESETS } = require('../presets.js');
const Parser = require('../cisco-parser.js');
const SecurityScore = require('../security-score.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

console.log('Running Security Score Tests...\n');

test('Handles empty config without crashing or returning NaN', () => {
  const emptyModel = Parser.parseCiscoConfig('');
  const res = SecurityScore.calculateSecurityScore(emptyModel, 'ios');
  assert.equal(Number.isFinite(res.score), true);
});

test('Works on both SG300 (with & without show tech) and Catalyst C9300 without mutating model', () => {
  for (const preset of Object.values(PRESETS)) {
    const model = Parser.parseCiscoConfig(preset.config);
    const res = SecurityScore.calculateSecurityScore(model, model.detectedDialect);
    assert.ok(res.score >= 0 && res.score <= 100);
    // Sikre 0 falsk delta etter analyse:
    const delta = Parser.generatePasteCli(model, model.detectedDialect);
    assert.equal(delta.text, '');
  }
});

console.log(`\nAll ${passed} tests passed!`);
```

### 3.3 Koble modulen kirurgisk inn i UI (`index.html`, `app.js`, `style.css`)
Gjør kun minimale, målrettede tillegg i fellesfilene:
1. **`index.html`**: Legg til `<script src="din-modul.js"></script>` rett **før** `<script src="app.js"></script>`, og legg til en knapp i verktøylinjen (f.eks. i `.chassis-toolbar`) eller en fane i `.output-tabs`. Du kan gjenbruke den ferdige modal-dialogen (`openModal(title, bodyHtml)` i `app.js`) for rik visning uten å måtte endre sideoppsettet!
2. **`app.js`**: Husk alltid `escapeHtml(...)` rundt alle tekster fra switch-konfigurasjonen før du setter `innerHTML`.
3. **`style.css`**: Legg eventuelle nye CSS-klasser helt nederst med en kommentar `/* === TASK-XXX: Funksjonsnavn === */`, og bruk CSS-variablene (`var(--bg-card)`, `var(--text)`, `var(--border)`, `var(--accent)`) slik at både mørkt og lyst tema fungerer automatisk.

### 3.4 Kjør Teststeg T2, T3 og T4!
1. **T2 — Syntaks & Enhetstester:**
   ```bash
   node --check din-modul.js
   node --check app.js
   node tests/parser-test.js
   node tests/din-modul-test.js
   ```
2. **T3 — Nettlesermatrisen (`http://127.0.0.1:8088`):**
   - Oppdater nettleseren (`Ctrl+F5`).
   - Test funksjonen mot alle 3 presets i toppmenyen + `Tøm`-knappen.
   - Klikk `☀️ Lys modus` og sjekk at farger og kontrast ser bra ut.
   - Sjekk `F12 -> Console` (`0` feil).
3. **T4 — XSS- og Saniteringskontroll:**
   - Test XSS-strengen fra [`TEST_PLAN.md`](./TEST_PLAN.md) seksjon 4.1 i input-feltet.
   - Kjør `git diff --check` i terminalen.

---

## Fase 4 — Opplasting, Rebase og Opprettelse av Pull Request (T5)

Når koden fungerer i nettleseren og alle tester er grønne, er vi klare til å laste opp og lage PR!

### 4.1 Sjekk endrede filer
```bash
git status
git diff --stat
```
Kontroller at kun relevante kode-, test- og dokumentasjonsfiler ligger der (ingen midlertidige filer, skjermskudd eller ekte kundekonfigurasjoner).

### 4.2 Stage og lag en tydelig Commit
```bash
git add <din-modul.js> tests/<din-modul-test.js> index.html app.js style.css
git commit -m "feat(TASK-006): add switch security score and hardening report"
```

### 4.3 Synkroniser mot siste `upstream/main` (Unngå merge-konflikter!)
Mens du har kodet, kan andre deltakere allerede ha fått sine PR-er merget inn i `main`. Hent siste versjon og legg din commit pent på toppen:

```bash
git fetch upstream main
git rebase upstream/main
```

**Hva hvis Git melder en liten konflikt i `index.html`, `app.js` eller `style.css`?**
1. Åpne filen Git peker på (eller be AI-assistenten løse konflikten). Du vil se `<<<<<<< HEAD` (det som nettopp ble merget inn fra en annen deltaker) og `======= ... >>>>>>>` (din nye knapp/script-tag).
2. **Behold begge to!** (F.eks. både kollegaens `<script src="vlan-matrix.js"></script>` og din `<script src="security-score.js"></script>`.)
3. Marker som løst og fullfør rebase:
   ```bash
   git add index.html app.js style.css
   git rebase --continue
   ```

### 4.4 Kjør Teststeg T5 (Post-Rebase Regresjonsgate)
Kjør alltid testene på nytt etter rebase for å bevise at sammenslåingen er 100 % feilfri:

```bash
node --check app.js
node tests/parser-test.js
node tests/<din-modul-test.js>
git diff --check
```

### 4.5 Push til din Fork (`origin`) og opprett Pull Request!
```bash
# 1. Last opp branchen til din egen GitHub-fork
git push -u origin HEAD

# 2. Opprett Pull Request tilbake til hovedprosjektet
gh pr create \
  --repo kjartanohr/cisco-interface-studio \
  --base main \
  --title "feat(TASK-006): Switch sikkerhetsscore og hardening-rapport" \
  --body "## Oppgave
Løser \`TASK-006\` i \`TASKS.md\`.

## Hva er nytt?
- Beregner sikkerhetsscore (0–100 %) med sjekk på åpne ubrukte porter, Native VLAN 1, DTP, STP/BPDU Guard og uplink-trust.
- 1-klikks utbedring som oppdaterer CLI-panelet i sanntid + Markdown-eksport.

## Slik tester du i nettleseren
1. Velg \`Demo: Cisco SG300-28 (show tech)\` eller \`Catalyst C9300\`.
2. Klikk på knappen **🛡 Sikkerhetsscore** i svitsjpanelet.
3. Klikk **Fiks valgte** og se generert CLI i høyre panel.

## Testplan verifisert (T0–T5)
- [x] T1/T2: \`node tests/parser-test.js\` og \`node tests/security-score-test.js\` passerer
- [x] T3: Verifisert i nettleser mot SG300 (\`show tech\` + ren \`run\`), C9300, tom input, samt Mørk & Lys modus
- [x] T4: \`escapeHtml()\` brukt på all config-tekst; kun syntetiske RFC 5737/7042 testdata
- [x] T5: Rebaset mot \`upstream/main\` uten feil"
```

*(Har du ikke `gh` installert? Da åpner du bare URL-en som `git push` skrev ut i terminalen i nettleseren og klikker **Create pull request** — PR-malen fylles ut automatisk!)*

---

## Fase 5 — Code Review, Automatisk CI, Merge og T6 Produksjonssjekk

Denne delen beskriver hvordan kursleder / maintainer gjennomgår, tester og merger PR-er inn i hovedprosjektet (f.eks. live på storskjerm under workshopen).

### 5.1 Automatisk GitHub Actions CI-gate på PR-en
Så snart PR-en åpnes på GitHub, starter arbeidsflyten **`.github/workflows/ci.yml`** automatisk og kjører:
1. `git diff --check` (ingen merge-markører eller formateringsfeil)
2. `node --check` på samtlige `.js`-filer i repoet
3. `node` på `tests/parser-test.js` **og samtlige `tests/*-test.js`**
4. `python3 .github/skills/skill-validator/scripts/validate_skill.py --all`
5. Automatisk sikkerhetssjekk mot kjente hemmelighetsmønstre (private nøkler, u-sladdede passord)

Vent på **grønn hake (✅ CI Quality Gate)** på PR-en før merge.

### 5.2 Sjekke ut og teste en PR lokalt før Merge (Maintainer)
Vil du demonstrere eller prøvekjøre deltakerens PR lokalt før du merger? Med `gh` tar det 5 sekunder:

```bash
# Se alle åpne Pull Requests
gh pr list

# Sjekk ut PR #<nummer> lokalt og kjør alle tester
gh pr checkout <PR-NUMMER>
node tests/parser-test.js
```
Oppdater `http://127.0.0.1:8088` i nettleseren for å vise frem funksjonen på storskjerm!

### 5.3 Rask Code Review-sjekkliste før du trykker Merge
1. **Ingen eksterne bygg-avhengigheter:** Ingen bundlere eller eksterne CDN-script som bryter offlinebruk.
2. **Ingen XSS eller sensitiv info:** Kun syntetiske lab-data og `escapeHtml` på DOM-strenger.
3. **Ren diff:** Ingen utilsiktet omskriving av andre deltakeres funksjoner.

### 5.4 Merge av Pull Request (`Squash and merge`)
Bruk **Squash and merge** slik at hver ny funksjon fra workshopen blir én ren, atomisk commit på `main` (gjør også eventuell tilbakerulling trivielt):

```bash
gh pr merge <PR-NUMMER> --squash --delete-branch
```
*(Eller klikk **Squash and merge** grønn knapp inne på PR-en på GitHub.com.)*

> **Tips når mange PR-er skal merges etter hverandre på workshopen:**
> Etter at PR #1 er merget til `main`, kan PR #2 enten oppdateres rett på GitHub med knappen **Update branch** (hvis GitHub viser at det ikke er linjekonflikt), eller deltakeren på PR #2 kjører:
> ```bash
> git fetch upstream main && git rebase upstream/main && git push --force-with-lease origin HEAD
> ```
> Da trigges CI på nytt og PR #2 kan merges rent sekundet etter!

### 5.5 Kjør Teststeg T6 (Post-Merge Produksjonsverifisering på GitHub Pages)
Hver merge til `main` publiseres automatisk til den offentlige nettsiden innen ca. 30 sekunder:

1. Sjekk byggestatus:
   ```bash
   gh api repos/kjartanohr/cisco-interface-studio/pages --jq '.status'
   ```
2. Åpne https://kjartanohr.github.io/cisco-interface-studio/ og ta en hard refresh (`Ctrl+F5`).
3. Bekreft at alle deltakernes samlede funksjoner nå lever side om side i produksjon med `0` feil i `F12 -> Console`!
