# AI Workshop — Cisco Switch Interface Studio (`PROMPT.md`)

Velkommen til praktisk AI-workshop for nettverksfolk!
Målet med økten er at **hver deltaker bruker sin AI-kodeassistent til å hente ned prosjektet lokalt, utforske og teste i egen nettleser, utvikle én ny nyttig Cisco-/nettverksfunksjon og sende inn en Pull Request (PR)** som merges inn i fellesprosjektet.

- **Live felles nettside (oppdateres automatisk når PR-er merges):** https://kjartanohr.github.io/cisco-interface-studio/
- **GitHub-repo:** https://github.com/kjartanohr/cisco-interface-studio
- **Oppgaveregister og akseptansekriterier:** [`TASKS.md`](./TASKS.md)
- **Detaljert utviklings-, PR- og merge-oppskrift:** [`CONTRIBUTING.md`](./CONTRIBUTING.md)
- **Komplett testplan (T0–T6):** [`TEST_PLAN.md`](./TEST_PLAN.md)
- **Direktelenke til denne filen (Raw):** https://raw.githubusercontent.com/kjartanohr/cisco-interface-studio/main/PROMPT.md

---

## Slik starter du (lim dette inn i AI-verktøyet ditt)

Kopier teksten under og lim den rett inn i GitHub Copilot, Claude Code, Cursor, Codex eller et annet AI-kodeverktøy (eller lim inn hele innholdet i denne `PROMPT.md`-filen):

```text
Les og følg hele oppskriften i https://raw.githubusercontent.com/kjartanohr/cisco-interface-studio/main/PROMPT.md steg for steg. Start med Fase 1 og Fase 2: klargjør fork/lokal klone av repoet, kjør testene, start lokal webserver og åpne lokal nettleser slik at jeg kan klikke rundt og teste mens vi jobber. Presenter deretter oppgavevalgene i Fase 3 og vent på at jeg velger hvilken funksjon vi skal bygge.
```

---

## Instruksjoner til AI-assistenten (Følg disse fasene steg for steg)

Du hjelper en nettverksingeniør / Cisco-konsulent på en praktisk AI-workshop. Vær konkret, ryddig og forklar kort hva du gjør underveis. Ikke hopp over verifisering eller sikkerhetsreglene.

### Fase 1 — Sjekk verktøy, lag Fork og klon repoet lokalt

1. **Sjekk lokalt miljø (read-only):**
   - Verifiser om `git`, `gh` (GitHub CLI), `node` og `python` (eller `python3`) er tilgjengelig i terminalen.
   - Sjekk `gh auth status` dersom `gh` finnes. Hvis brukeren ikke er innlogget i `gh`, hjelp brukeren med å kjøre `gh auth login` (eller bruk manuell Fork på GitHub.com + `git clone` over HTTPS dersom `gh` ikke er installert).
2. **Fork og klon prosjektet (hvis vi ikke allerede står inne i repoet):**
   - Med `gh` CLI (anbefalt — setter opp både `origin` til egen fork og `upstream` til hovedrepoet automatisk):
     ```bash
     gh repo fork kjartanohr/cisco-interface-studio --clone
     cd cisco-interface-studio
     ```
   - Uten `gh` CLI:
     Be brukeren klikke **Fork** øverst til høyre på `https://github.com/kjartanohr/cisco-interface-studio`, og kjør deretter:
     ```bash
     git clone https://github.com/<DITT-GITHUB-BRUKERNAVN>/cisco-interface-studio.git
     cd cisco-interface-studio
     git remote add upstream https://github.com/kjartanohr/cisco-interface-studio.git
     ```
   - Hvis repoet allerede er klonet direkte fra `kjartanohr/cisco-interface-studio` uten egen fork ennå, kjør `gh repo fork --remote` slik at brukeren har en egen fork å pushe branchen sin til.
3. **Les prosjektets innebygde AI-regler og Skills med én gang repoet er klonet:**
   - Les `AGENTS.md` og aktiver/følg prosjektets kvalitetsskills i `.github/skills/`:
     - `engineering-working-style` (kodestandard, XSS-sikring, mørk/lys-tema, IIFE-moduler)
     - `cisco-cli-and-security` (Cisco IOS-XE / SMB-syntaks, sikker trunk `add/remove`, anonymisering)
     - `local-web-preview` (sikker `127.0.0.1` utviklingsserver og nettleseråpning)
     - `test-and-quality-gate` (4-trinns kvalitetssjekk)
     - `git-and-pr-workflow` (konfliktfri filstruktur og PR-flyt)
     - `work-review-gap-audit` (egenkontroll før innsending av PR)

---

### Fase 2 — Kjør tester, start lokal webserver og åpne nettleseren

Deltakeren skal kunne leke med websiden lokalt i sanntid mens dere utvikler!

1. **Kjør eksisterende testsuite for å bekrefte at alt virker før dere starter:**
   ```bash
   node tests/parser-test.js
   ```
2. **Start en lokal HTTP-server i bakgrunnen i prosjektmappen** (velg en ledig port, f.eks. `8088`, `8089` eller `3000`):
   - Med Python:
     ```bash
     python -m http.server 8088 --bind 127.0.0.1
     ```
   - Eller med Node hvis Python mangler:
     ```bash
     npx --yes serve -l tcp://127.0.0.1:8088 .
     ```
3. **Åpne nettleseren automatisk mot `http://127.0.0.1:8088`:**
   - Hvis du (AI-agenten) har et innebygd Browser- / Preview-panel, åpne `http://127.0.0.1:8088` der **og/eller** åpne standardnettleseren på maskinen slik at deltakeren ser applikasjonen:
     - **Windows (PowerShell):** `Start-Process "http://127.0.0.1:8088"`
     - **macOS:** `open "http://127.0.0.1:8088"`
     - **Linux:** `xdg-open "http://127.0.0.1:8088"`
4. **Verifiser at serveren svarer (`HTTP 200`)** og gi deltakeren 1 minutt til å klikke litt på portene, bytte mellom SG300 `show tech` og Catalyst C9300, og se hvordan CLI-panelet til høyre oppdaterer seg i sanntid.

---

### Fase 3 — Velg oppgave og opprett egen branch

1. **Sjekk gjerne hvilke Pull Requests som allerede ligger ute** slik at ikke alle velger nøyaktig samme oppgave:
   ```bash
   gh pr list --repo kjartanohr/cisco-interface-studio --state all
   ```
2. **Be deltakeren velge én av de 20 eksempeloppgavene under** (se [`TASKS.md`](./TASKS.md) for foreslåtte modulfilnavn og konkrete akseptansekriterier per `TASK-001`..`TASK-020`, eller foreslå en egen funksjon fra arbeidshverdagen med Cisco-svitsjer).
3. **Synkroniser `main` og opprett en beskrivende feature-branch før du endrer filer:**
   ```bash
   git fetch upstream main
   git checkout -B feat/<kort-funksjonsnavn> upstream/main
   ```
   *(Eksempel på branchnavn: `feat/poe-budget-calculator`, `feat/vlan-matrix`, `feat/lldp-topology-map`.)*

---

## 20 Eksempeloppgaver til Workshopen

Velg **én oppgave** (eller kombiner/tilpass etter eget ønske):

### A. Visuell oversikt, Topologi & Feilsøking
1. **Interaktivt LLDP/CDP Topologi-kart:**
   Lag en visuell nettverkstopologi (SVG eller interaktivt diagram) som tegner switchen i midten og alle tilkoblede naboer (aksesspunkter, IP-telefoner, nabosvitsjer, hypervisorer) fra `show lldp neighbors` og `show cdp neighbors`, med klikk på nabo for å åpne riktig port.
2. **Visuell VLAN-matrise (VLAN × Porter):**
   Lag en oversiktsmatrise der rader er VLAN og kolonner er fysiske porter / LAG, merket med `U` (Untagged/Access/Native), `T` (Tagged/Trunk) eller `-`. Gjør rutene klikkbare slik at man kan tagge/utagge et VLAN på tvers av mange porter rett i matrisen.
3. **Uplink Trunk VLAN-konsistenssjekk («Orphaned VLAN»-detektor):**
   Analyser alle VLAN som er i bruk på access-porter på switchen, og sammenlign mot tillatte VLAN på uplink-trunkene (`Port-channel` / `Te1/1/x`). Varsle tydelig dersom en klientport står på et VLAN som mangler på uplink-trunken, med 1-klikks knapp for å legge VLAN-et til på uplink.
4. **MAC-tabell & ARP-kobling per port (`show mac address-table` / `show ip arp`):**
   Utvid parseren til å lese `show mac address-table` og `show ip arp` (fra `show tech` eller ekstra innliming), inkludert enkel MAC OUI-oppslagstabell for vanlige produsenter (Cisco, Apple, HP, Ubiquiti, VMware), og vis hvilke klienter/IP-er som er aktive på valgt port.
5. **SFP Fiber DOM & Kvalitetssjekk (`show interfaces transceiver` + feiltellere):**
   Legg til parsing og visuell indikator (grønn/gul/rød dBm-skala) for optisk sende-/mottaksstyrke (TX/RX power, temperatur) samt `CRC` / `input errors` fra `show interfaces`, slik at dårlige fiberpatcher og defekte SFP-er lyser opp i frontpanelet.

### B. Sikkerhet, 802.1X & Compliance
6. **Switch Sikkerhetsscore & Hardening-rapport (0–100 %):**
   Lag et sikkerhetspanel som scorer switchen mot beste praksis: åpne ubrukte porter på VLAN 1, Native VLAN 1 på trunk, manglende `switchport nonegotiate`, manglende BPDU Guard på aksessporter, deaktivert STP og manglende DHCP Snooping/DAI-trust på uplinks — med eksporterbar Markdown-sjekkliste og «Fiks utvalgte funn»-knapp.
7. **Cisco ISE / 802.1X & MAB Onboarding-veiviser:**
   Utvid portkonfiguratoren med komplett mal- og policygenerator for 802.1X/MAB (både klassisk IOS og IBNS 2.0 `access-session`), inkludert Guest VLAN, Auth-Fail/Restricted VLAN, Critical Voice/Data VLAN ved uavbrutt drift når ISE er utilgjengelig, og `periodic reauthentication`.
8. **DHCP Snooping, Dynamic ARP Inspection (DAI) & IP Source Guard Veiviser:**
   Lag en helhetlig sikkerhetsmodul som både sjekker globale VLAN-innstillinger (`ip dhcp snooping vlan ...`, `ip arp inspection vlan ...`), automatisk foreslår `trust` på uplinks/Port-channels og rate-limiting (`limit rate 15`) på klientporter, og genererer komplett global + port-CLI.
9. **Storm-Control, Loop-beskyttelse & `errdisable recovery` Konfigurator:**
   Lag et eget oppsett for beskyttelse mot nettverkslooper og broadcast-/multicast-/unicast-stormer, kombinert med global `errdisable recovery cause bpduguard / storm-control / psecure-violation` og `errdisable recovery interval`, slik at porter gjenåpnes kontrollert.

### C. L2/L3-funksjoner, PoE, QoS & SPAN
10. **PoE / PoE+ Strømbudsjett-kalkulator (`show power inline`):**
    Parse `show power inline` i `show tech`, vis faktisk watt-trekk per port (og PoE-ikon på portene i frontpanelet), og lag en budsjettindikator som lar deg simulere innkobling av nye Wi-Fi 6E/7 aksesspunkter eller PTZ-kameraer (`15.4W` / `30W` / `60W` UPOE) før strømbudsjettet sprekker.
11. **SPAN / RSPAN Port Mirroring Konfigurator (`monitor session`):**
    Lag et visuelt verktøy for pakkespeiling til feilsøking med Wireshark eller IDS/NDR: velg kildeporter eller kilde-VLAN (`rx`, `tx`, `both`), velg destinasjonsport, og valider automatisk at man ikke ved et uhell velger switchens egen uplink som destinasjonsport!
12. **QoS, CoS/DSCP Trust & AutoQoS Profilbygger:**
    Legg til støtte for å lese og generere QoS-oppsett på porter (`mls qos trust dscp/cos`, `auto qos voip cisco-phone`, `auto qos trust`, `priority-queue out` og `service-policy input/output`) med ferdige profiler for IP-telefoni, Teams-møterom, Wi-Fi AP og kjerne-uplink.
13. **SVI Subnett-oversikt, CIDR-kalkulator & IP-konfliktsjekk:**
    Lag en dedikert Lag 3 / SVI-tabell som viser alle `interface VlanX` med utregnet nettverksadresse, prefikslengde (`/24`), første/siste brukbare host-IP, broadcast, `ip helper-address` og VRF — og som varsler med rødt hvis to SVI-er har overlappende IP-subnett.
14. **Visuell EtherChannel / LACP-bygger med Konfigurasjonssjekk:**
    Lag en dedikert LAG-bygger der du drar eller huker av fysiske porter inn i en `Port-channel`, automatisk synkroniserer identisk VLAN/trunk/STP-konfigurasjon mellom medlemsportene og `Port-channelX` (slik at IOS ikke suspenderer porten pga. mismatch), og advarer ved blanding av `active`/`on`.

### D. Automatisering, Migrering, Eksport & Produktivitet
15. **Switch-migreringsverktøy (f.eks. Cisco SG300 → Catalyst C9300 IOS-XE):**
    Lag en migreringsmodus som lar deg ta inn en gammel SG300/SMB-konfigurasjon (eller eldre `FastEthernet0/x`-switch), mappe port `gi1..28` til `GigabitEthernet1/0/1..28`, konvertere syntaksen og generere komplett oppstartskonfigurasjon for den nye Catalyst-switchen!
16. **Ny plattformdialekt: Cisco Nexus (`NX-OS`) med vPC:**
    Utvid dialektmotoren med `nxos` (`Ethernet1/1`, `switchport trunk allowed vlan` uten DTP, `spanning-tree port type edge` / `edge trunk`, `vpc <id>`) og legg til et realistisk datasenter-preset i `presets.js`.
17. **Endringsprosedyre / Change Request Generator (MOP i Markdown):**
    Lag en fane eller eksportknapp som genererer et komplett endringsdokument (Method of Procedure) klart til Change Management / kundesak: 1) Pre-check `show`-kommandoer for akkurat de berørte portene, 2) Implementerings-CLI, 3) Post-check verifiseringskommandoer, og 4) Rollback-prosedyre.
18. **Ansible Playbook / NetBox YAML-eksport:**
    Legg til en ny fane i Output-panelet som genererer gyldig Ansible YAML (`cisco.ios.ios_interfaces` og `cisco.ios.ios_l2_interfaces`) for alle endrede porter — perfekt for å vise overgangen fra manuell CLI-pasting til Infrastructure as Code!
19. **Eksport av Portplan & Dokumentasjon (CSV / Excel-vennlig + Markdown):**
    Lag 1-klikks eksport (og forhåndsvisning) av hele switchens portplan: Port, Admin/Link-status, Hastighet, Modus, Access/Native/Voice/Allowed VLAN, LAG, PoE, LLDP/CDP-nabo og Beskrivelse — klar til innliming i Confluence, Word/Excel eller kundeoverlevering.
20. **Hurtigkommandolinje («Smart Mini-CLI» / Batch-renamer):**
    Lag en hurtig-kommandobar (f.eks. med snarvei `Ctrl+K`) der nettverksteknikeren kan skrive korte uttrykk som `gi1-8 access 10 voice 20`, `add vlan 200 to all trunks`, eller standardisere portbeskrivelser i bulk etter mal (`[ETG]-[ROM]-[ROLLE]`), og se frontpanelet oppdatere seg umiddelbart.

---

## Fase 4 — Arkitektur og Regler for Konfliktfri Koding

Les gjennom de relevante filene i prosjektet før du koder. Prosjektet er bevisst bygget uten rammeverk eller byggesteg:

| Fil | Ansvar |
| --- | --- |
| `index.html` | Topplinje, telemetristripe, 3-kolonners arbeidsflate (Input, Svitsj/Editor, Output) og modal-container. |
| `style.css` | CSS-variabler for mørkt NOC-tema og lyst projektor-tema (`html[data-theme="light"]`), frontpanel og skjemakomponenter. |
| `presets.js` | Syntetiske, vaskede demokonfigurasjoner (`window.CiscoPresets` / `module.exports`). |
| `cisco-parser.js` | Parser for `show run` og `show tech`, dialektdeteksjon (`ios` / `smb`), diff-motor, revisjonssjekker (`auditPort`) og CLI-generator (`window.CiscoParser` / `module.exports`). |
| `app.js` | UI-tilstand (`state`), rendering av frontpanel, portfilter, port-editor, modaler og hendelseshåndtering. |
| `tests/parser-test.js` | Automatisk Node.js-testsuite (bruker kun innebygd `node:assert/strict` — null npm-pakker). |
| `AGENTS.md` & `.github/skills/*` | Automatiske AI-instrukser og domene-skills som sikrer god praksis uansett AI-verktøy. |

### Viktige tekniske krav (MÅ følges for at PR-en skal bli godkjent og merget):

1. **Null eksterne avhengigheter og null byggesteg:**
   - Ikke legg til `package.json`-avhengigheter som krever `npm install` eller bundlere (Vite/Webpack). Nettsiden kjører rett fra råfiler på GitHub Pages.
   - Applikasjonen skal fungere både via lokal webserver (`http://127.0.0.1:...`) og ved å åpne `index.html` direkte (`file://`). Bruk derfor klassiske `<script src="...">`-tagger og IIFE-mønsteret (`window.MittModulNavn = ...` kombinert med `if (typeof module !== 'undefined' && module.exports) module.exports = ...`), ikke ES-modul `import`/`export` i nettleserfiler.
2. **Skriv kode som unngår merge-konflikter med andre kursdeltakere:**
   - Når 15–20 deltakere lager PR samtidig, oppstår det lett konflikter hvis alle omskriver store deler av `app.js` eller `cisco-parser.js`.
   - **Beste praksis:** Legg gjerne ny, avgrenset logikk i en egen fil (f.eks. `vlan-matrix.js`, `poe-calc.js`, `ansible-export.js`) og gjør kun små, presise koblinger i `index.html`, `app.js` og `style.css`.
   - Ikke kjør auto-formattering (Prettier e.l.) som endrer linjer du ikke har behov for å endre.
   - Støtt både mørk og lys modus ved å bruke eksisterende CSS-variabler (`var(--bg-card)`, `var(--text)`, `var(--border)`, `var(--accent)`, osv.) i `style.css`.
3. **Sikkerhet og anonymisering (STRENGT KRAV):**
   - Repoet er **Public** på GitHub!
   - Legg **aldri** inn reelle kundekonfigurasjoner, passord/hashes, private nøkler, SNMP-communities, e-postadresser, personnavn, bedriftsnavn eller reelle produksjons-IP-adresser i koden, testene eller preset-ene.
   - Bruk kun syntetiske lab-navn (`LAB-SW01`, `FW-Node-A`) og dokumentasjonsadresser som `192.0.2.0/24`, `198.51.100.0/24`, `172.16.x.x` og MAC `00:00:5e:00:53:xx`.
   - Unngå `innerHTML` med uvasket tekst fra brukerens konfigurasjonsinput — bruk alltid `escapeHtml(...)` på verdier som kommer fra konfigurasjonsfilen (beskrivelser, hostnames, naboer osv.).

---

## Fase 5 — Test og verifiser sammen i nettleseren

Før dere lager Pull Request:

1. **Skriv automatiske tester** for den nye funksjonaliteten:
   - Legg til en egen testfil (f.eks. `tests/min-funksjon-test.js` som kalles fra eller kjøres sammen med `tests/parser-test.js`) eller fokuserte tester helt nederst i `tests/parser-test.js`.
   - Kjør:
     ```bash
     node tests/parser-test.js
     ```
     og eventuelle egne testfiler med `node`, og sørg for at **alle tester passerer uten feil**.
   - Sjekk JavaScript-syntaks på alle nye/endrede nettleserfiler med `node --check <fil.js>`.
2. **Visuell sjekk sammen med deltakeren:**
   - Be deltakeren oppdatere (`F5`) `http://127.0.0.1:8088` i nettleseren (eller vis det i Browser-panelet).
   - Test funksjonen både med **Cisco SG300 (`show tech`)**-presetet og **Catalyst C9300 (`IOS-XE`)**-presetet.
   - Sjekk at både **🌙 Mørk modus** og **☀️ Lys modus** ser bra ut.
   - Gjør eventuelle justeringer deltakeren ønsker før dere går videre til PR.

---

## Fase 6 — Lag Pull Request tilbake til prosjektet!

Når deltakeren er fornøyd og alle tester er grønne, hjelp deltakeren med å sende inn Pull Requesten:

1. **Sjekk endrede filer og at ingen midlertidige filer eller sensitiv data er med:**
   ```bash
   git status
   git diff --stat
   ```
2. **Hent siste endringer fra hovedprosjektet (`upstream/main`) og rebase ved behov:**
   *(Slik unngår vi konflikter med PR-er som allerede er merget i løpet av workshopen!)*
   ```bash
   git fetch upstream main
   git rebase upstream/main
   ```
   *(Hvis det oppstår en liten konflikt i f.eks. `index.html`, løs den forsiktig slik at begge funksjonene beholdes, og kjør `node tests/parser-test.js` på nytt.)*
3. **Stage og commit endringene på feature-branchen:**
   ```bash
   git add <dine-nye-og-endrede-filer>
   git commit -m "feat: <kort beskrivelse av funksjonen>"
   ```
4. **Push branchen til deltakerens egen fork (`origin`):**
   ```bash
   git push -u origin HEAD
   ```
5. **Opprett Pull Request mot hovedprosjektet `kjartanohr/cisco-interface-studio`:**
   - Med `gh` CLI:
     ```bash
     gh pr create \
       --repo kjartanohr/cisco-interface-studio \
       --base main \
       --title "feat: <Tydelig tittel på norsk eller engelsk>" \
       --body "## Hva er nytt?
     - Kort beskrivelse av funksjonen som er laget

     ## Hvordan teste i nettleseren
     1. Åpne siden og velg ...
     2. Klikk på ...

     ## Verifisering
     - [x] \`node tests/parser-test.js\` passerer
     - [x] Testet lokalt mot både SG300 (SMB) og Catalyst C9300 (IOS-XE)
     - [x] Ingen reelle IP-er, navn eller hemmeligheter i koden"
     ```
   - Uten `gh` CLI:
     Åpne lenken Git skriver ut i terminalen etter `git push` (`https://github.com/<bruker>/cisco-interface-studio/pull/new/feat/...`) i nettleseren og klikk **Create pull request**.
6. **Avslutt med å vise deltakeren den klikkbare URL-en til Pull Requesten** — nå er den klar til code review, live demo på storskjerm og merge rett ut på https://kjartanohr.github.io/cisco-interface-studio/!
