# TEST_PLAN.md — Teststrategi og Testmatrise (T0–T6)

Dette dokumentet definerer den obligatoriske testplanen for **Cisco Switch Interface Studio**.
Alle nye funksjoner, feilrettinger og Pull Requests skal verifiseres mot trinnene **T0 til T6** gjennom hele livssyklusen — fra før første kodelinje skrives til funksjonen er live på GitHub Pages.

Relaterte dokumenter:
- Komplett utviklings-, PR- og merge-oppskrift: [`CONTRIBUTING.md`](./CONTRIBUTING.md)
- Oppgaveregister og akseptansekriterier per oppgave: [`TASKS.md`](./TASKS.md)

---

## Oversikt over Testfasene (T0–T6)

```text
[T0: Baseline før start]
         ↓
[T1: Testdesign & Kanttilfeller før/under koding]
         ↓
[T2: Syntaks & Automatiske Enhetstester (Node.js)]
         ↓
[T3: Interaktiv Nettleser-, Dialekt- og Temamatrise]
         ↓
[T4: Sikkerhet, XSS-injekson & Anonymiseringskontroll]
         ↓
[T5: Post-Rebase Regresjonsgate & GitHub Actions CI på PR]
         ↓
[T6: Post-Merge Røyktest på Live GitHub Pages]
```

---

## T0 — Baseline-sjekk (Før du endrer kode)

Formål: Bekreft at utgangspunktet på maskinen din er 100 % friskt før du begynner å kode, slik at du aldri feilsøker eksisterende feil blandet med egen kode.

1. **Kjør kjerne-testsuiten:**
   ```bash
   node tests/parser-test.js
   ```
   *Akseptansekriterium:* Exit-kode `0` og `All 7 tests passed!`.
2. **Valider repository-skills:**
   ```bash
   python .github/skills/skill-validator/scripts/validate_skill.py --all
   ```
   *Akseptansekriterium:* Exit-kode `0` og `ALL PASSED`.
3. **Start lokal webserver på loopback (`127.0.0.1`) og bekreft `HTTP 200`:**
   ```bash
   python -m http.server 8088 --bind 127.0.0.1
   ```
   Åpne `http://127.0.0.1:8088` i nettleseren og sjekk at svitsjpanelet vises uten feil i nettleserens konsoll (`F12 -> Console`).

---

## T1 — Testdesign & Kanttilfeller (Planlegges før/sammen med koden)

Hver ny funksjon skal ha en egen enhetstestfil `tests/<funksjonsnavn>-test.js` (bruker kun innebygd `node:assert/strict`). Før implementeringen regnes som komplett, må testene dekke disse **6 kategorier av testtilfeller**:

| # | Testkategori | Hva som MÅ testes | Hvorfor det feiler i praksis uten test |
| --- | --- | --- | --- |
| **1** | **Normaltilfelle (`ios` + `smb`)** | Funksjonen kjørt mot både Catalyst IOS-XE (`GigabitEthernet1/0/1`, `Vlan99`) og Cisco SMB (`gigabitethernet1`, `vlan 10`, `Port-channel5`). | Ulik navngivning (`Gi1/0/1` vs `gi1`), quoting av mellomrom og trunk-syntaks. |
| **2** | **Null-telemetri (`port.telemetry === null`)** | Innliming av ren `show running-config` eller enkelt-stanza uten `show tech`-seksjoner. | Manglende `?.` optional chaining gir `TypeError: Cannot read properties of null`! |
| **3** | **Tom / ufullstendig input** | Tom tekststreng `""` (`0` porter, kun default VLAN 1) eller kun 1 enkelt `interface`-stanza. | UI eller løkker krasjer ved deling på `0` (f.eks. prosent-score `NaN%`) eller manglende porter. |
| **4** | **Null falsk delta (Zero False Delta)** | Å laste inn et urørt preset og aktivere visningen din skal **ikke** mutere `port.current` utilsiktet slik at CLI-output viser endringer brukeren ikke har bedt om. | Mutering av refererte arrays (`trunkVlans.sort()` eller direkte endring av `port.current` under lesing). |
| **5** | **Grensesnitt- og VLAN-yttergrenser** | VLAN `1` (default), VLAN `4094` (maks), `Port-channel`, `SVI` (`kind === 'svi'`), `routed` port (`no switchport`) og `shutdown`-porter. | L2-funksjoner forsøker å sette switchport-kommandoer på en `SVI` eller `routed` port. |
| **6** | **Rollback / Tilbakestilling** | Dersom funksjonen muterer `port.current`: verifiser at `↺ Nullstill alle` og fanen **Rollback CLI** gir forventet reversering. | Nye felter glemmer kloning i `clonePortConfig()` eller mangler tilbakestilling. |

---

## T2 — Syntaks- og Enhetstest-gate (Under utvikling)

Kjøres etter hver kodeendring:

```bash
# 1. Statisk syntakssjekk av alle JS-filer i rot og tests/
node --check presets.js
node --check cisco-parser.js
node --check app.js
# + node --check <din-nye-modul>.js

# 2. Kjør eksisterende regresjonstester
node tests/parser-test.js

# 3. Kjør din nye funksjonstest
node tests/<din-nye-modul>-test.js
```

*Akseptansekriterium:* Samtlige kommandoer returnerer exit-kode `0` med `0` feilmelding.

---

## T3 — Interaktiv Nettleser-, Dialekt- og Temamatrise

Alle UI-endringer skal sjekkes manuelt (eller med AI-verktøyets Browser-inspektør) i `http://127.0.0.1:8088` mot denne testmatrisen:

| Test-ID | Scenario i nettleseren | Steg | Forventet resultat |
| --- | --- | --- | --- |
| **UI-01** | **SG300 m/ `show tech`** | Velg `Demo: Cisco SG300-28 (show tech m/ Live Status)` og bruk den nye funksjonen. | Viser riktige verdier; eventuelle portendringer gir gyldig SMB-CLI (`add`/`remove`, anførselstegn rundt mellomrom). |
| **UI-02** | **Catalyst C9300 `IOS-XE`** | Bytt dropdown øverst til `Demo: Catalyst C9300-24P (IOS-XE + PoE/802.1X)`. | Funksjonen oppdaterer seg rent til den nye switchen uten hengende tilstand fra forrige preset. |
| **UI-03** | **Ren `running-config` (uten telemetri)** | Bytt til `Demo: Cisco SG300-28 (kun running-config)`. | Ingen krasj når link-status, LLDP/CDP og tellere mangler. |
| **UI-04** | **Tøm-knapp (0 porter)** | Klikk `Tøm` i venstre input-panel og åpne/bruk funksjonen din. | Viser ryddig tom-melding («Ingen porter lastet») uten JS-feil i Console. |
| **UI-05** | **Mørk vs. Lys modus (Projektor)** | Klikk `☀️ Lys modus` og tilbake til `🌙 Mørk modus`. | God lesbarhet, ingen hvit tekst på lys bakgrunn eller hardkodede mørke bokser. |
| **UI-06** | **Flervalg (`interface range`) & Nullstill** | Gjør en endring, sjekk `Diff (Før/Etter)` og `Rollback CLI`, klikk deretter `↺ Nullstill alle`. | Tilstand går tilbake til `Ingen endringer`, og ny funksjon synkroniseres. |
| **UI-07** | **Direkte `file://`-kompatibilitet** | Åpne `index.html` rett fra filutforsker uten webserver (eller verifiser at ingen `fetch()` / ES `import` brukes). | Siden laster uten CORS- eller modulfeil. |
| **UI-08** | **DevTools Console-sjekk** | Åpne `F12 -> Console` gjennom hele testen over. | **0** røde feil (`Uncaught TypeError` / `ReferenceError`). |

---

## T4 — Sikkerhet, XSS-payload & Anonymiseringskontroll

Siden applikasjonen leser vilkårlige tekstfiler fra brukere og ligger i et offentlig GitHub-repo, skal følgende to sikkerhetstester alltid kjøres før commit:

### 4.1 XSS-injeksjonstest i Input-panelet
Lim inn denne syntetiske testkonfigurasjonen i venstre input-vindu i nettleseren og åpne funksjonen din:

```text
hostname <img src=x onerror=alert('XSS-HOST')>
!
interface GigabitEthernet1/0/1
 description "<script>alert('XSS-DESC')</script><img src=x onerror=alert('XSS-IMG')>"
 switchport mode access
 switchport access vlan 10
!
```

*Akseptansekriterium:* Ingen popup/script kjøres; strengen vises som ren, ufarlig tekst i grensesnittet fordi `escapeHtml(...)` er brukt overalt. Klikk tilbake til vanlig preset etter testen.

### 4.2 Anonymiserings- og Diff-hygiene i terminalen
```bash
# Sjekk for whitespace-feil og gjenglemte merge-markører (<<<<<<<)
git diff --check

# Sjekk hvilke filer som er endret/opprettet (ingen midlertidige råfiler eller logger!)
git status --short
```

Kontroller manuelt i `git diff` at testfiler og kode kun inneholder syntetiske navn (`LAB-SW01`, `FW-Node-A`) og dokumentasjonsadresser (`192.0.2.x`, `198.51.100.x`, `203.0.113.x`, `172.16.x.x`, MAC `00:00:5e:00:53:xx`).

---

## T5 — Post-Rebase Gate & Automatisk GitHub Actions CI

Rett før du pusher branchen og åpner Pull Request (og hver gang du oppdaterer branchen mot `upstream/main`):

1. **Rebase mot siste `upstream/main` og kjør alle tester på nytt:**
   ```bash
   git fetch upstream main
   git rebase upstream/main
   for f in tests/*-test.js; do node "$f"; done
   python .github/skills/skill-validator/scripts/validate_skill.py --all
   ```
   *(På PowerShell: `Get-ChildItem tests\*-test.js | ForEach-Object { node $_.FullName; if ($LASTEXITCODE -ne 0) { throw "Test failed: $_" } }`)*
2. **GitHub Actions CI (`.github/workflows/ci.yml`):**
   Når Pull Requesten er opprettet på GitHub, kjører arbeidsflyten **CI Quality Gate** automatisk:
   - `node --check` på alle `.js`-filer
   - Alle `tests/*-test.js`-suiter i Node.js
   - `validate_skill.py --all`
   - `git diff --check`
   *En PR skal ha grønn CI-sjekk (✅) før den merges inn i `main`.*

---

## T6 — Post-Merge Produksjonsverifisering (Maintainer / Felles på storskjerm)

Umiddelbart etter at en Pull Request er merget til `main`:

1. **Sjekk at GitHub Pages bygger ferdig (~20–45 sekunder):**
   ```bash
   gh api repos/kjartanohr/cisco-interface-studio/pages --jq '.status'
   ```
   *(Skal vise `built`.)*
2. **Hard-refresh den offentlige nettsiden (`Ctrl+F5` / `Cmd+Shift+R`):**
   - Åpne https://kjartanohr.github.io/cisco-interface-studio/
   - Verifiser at den nye funksjonen laster, fungerer med ett klikk og at `F12 -> Console` har `0` feil.
3. **Hurtig Rollback-prosedyre ved feil i produksjon:**
   Dersom en merget PR mot formodning knekker noe på live-siden under workshopen:
   ```bash
   git checkout main
   git pull origin main
   git revert -m 1 HEAD --no-edit # (eller uten -m 1 ved squash-merge: git revert HEAD --no-edit)
   git push origin main
   ```
   Deltakeren kan deretter fikse feilen i ro og mak på en ny PR.
