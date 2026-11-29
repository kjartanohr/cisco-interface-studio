# TASKS.md — Oppgaveregister og Backlog

Dette er det autoritative oppgaveregisteret for **Cisco Switch Interface Studio**.
Hver workshop-deltaker (sammen med sin AI-assistent) velger **én `OPEN` oppgave** (eller legger til en egen `TASK-021+`), utvikler den på en egen feature-branch i sin fork, og leverer den som en Pull Request mot `main`.

Relaterte dokumenter:
- Onboarding og steg-for-steg AI-prompt: [`PROMPT.md`](./PROMPT.md)
- Detaljert oppskrift for utvikling, opplasting, merge og CI: [`CONTRIBUTING.md`](./CONTRIBUTING.md)
- Komplett testplan og testmatrise (T0–T6): [`TEST_PLAN.md`](./TEST_PLAN.md)
- AI-regler og kvalitetskrav: [`AGENTS.md`](./AGENTS.md) og [`.github/skills/`](./.github/skills/)

---

## Statusverdier og Spilleregler

| Status | Betydning |
| --- | --- |
| `OPEN` | Ledig oppgave klar til å velges på workshop eller av bidragsytere. |
| `IN_PROGRESS` | Under arbeid i en aktiv fork / åpen utkast-PR. |
| `IN_REVIEW` | Pull Request er sendt inn og klar for gjennomgang/demo. |
| `DONE` | Akseptansekriterier og tester er verifisert, og PR er merget til `main`. |
| `BLOCKED` | Avventer avklaring eller avhengighet (beskriv årsak). |

### Slik unngår vi merge-konflikter mellom deltakere
1. Sjekk åpne PR-er først (`gh pr list --repo kjartanohr/cisco-interface-studio --state all`) for å se hvilke `TASK-ID`-er andre allerede jobber med.
2. Bruk det foreslåtte **modulfilnavnet** og **testfilnavnet** på oppgaven slik at hovedlogikken ligger i egne filer, med kun minimale koblinger i `index.html`, `app.js` og `style.css`.
3. Oppgi `TASK-ID` i PR-tittelen, f.eks.: `feat(TASK-003): uplink trunk orphaned VLAN check`.

---

## Ferdigstilt Grunnmur (Baseline)

| ID | Tittel | Leveranse / Bevis | Status |
| --- | --- | --- | --- |
| `BASE-001` | Kjerneapplikasjon, parser (`show run` + `show tech`) og sanntids CLI-generator | `index.html`, `style.css`, `app.js`, `cisco-parser.js`, `presets.js`, `tests/parser-test.js` (7/7 PASS) | `DONE` |
| `BASE-002` | Anonymisering av presets og publisering på GitHub Pages | RFC 5737 / RFC 7042 syntetiske presets + `.nojekyll` + live HTTPS-side | `DONE` |
| `BASE-003` | Workshop-oppskrift og innebygde AI-skills | `PROMPT.md`, `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, `.github/skills/*` (7/7 validert) | `DONE` |

---

## Workshop-oppgaver (`TASK-001` – `TASK-020`)

Alle oppgavene under er uavhengige av hverandre (`Avhengigheter: BASE-001`) og kan løses i parallell.

### A. Visuell oversikt, Topologi & Feilsøking

#### `TASK-001` — Interaktivt LLDP/CDP Topologi-kart
- **Status:** `OPEN` | **Nivå:** Middels | **Foreslåtte filer:** `topology-map.js`, `tests/topology-map-test.js`
- **Mål:** Tegn et visuelt topologikart (SVG eller interaktiv graf) med switchen i sentrum og alle oppdagede naboer fra `show lldp neighbors` og `show cdp neighbors` rundt.
- **Akseptansekriterier:**
  - Viser naboens systemnavn, lokal port, fjernport og plattform/type-ikon (Switch, Router, AP, IP Phone, Hypervisor).
  - Klikk på en node i kartet velger tilhørende port i portkonfiguratoren.
  - Håndterer konfigurasjoner uten LLDP/CDP-data uten feil (tom-tilstand med forklaring).
  - Alle nabostrenger escapes med `escapeHtml(...)`; enhetstest dekker både SG300 LLDP og IOS-XE CDP.

#### `TASK-002` — Visuell VLAN-matrise (VLAN × Porter)
- **Status:** `OPEN` | **Nivå:** Middels | **Foreslåtte filer:** `vlan-matrix.js`, `tests/vlan-matrix-test.js`
- **Mål:** Tabell/matrisevisning med VLAN som rader og fysiske porter + `Port-channel` som kolonner.
- **Akseptansekriterier:**
  - Viser `U` (Untagged: Access VLAN eller Trunk Native VLAN), `T` (Tagged på Trunk) og `-` (ikke medlem).
  - Klikk på en celle endrer VLAN-medlemskapet på porten og oppdaterer sanntids-CLI i høyre panel umiddelbart.
  - Fungerer i både mørk og lys modus med horisontal scrolling ved mange porter.

#### `TASK-003` — Uplink Trunk VLAN-konsistenssjekk («Orphaned VLAN»-detektor)
- **Status:** `OPEN` | **Nivå:** Lett / Middels | **Foreslåtte filer:** `uplink-check.js`, `tests/uplink-check-test.js`
- **Mål:** Oppdag aksess-VLAN som er i bruk på klient-/serverporter, men som mangler i `allowed vlan`-listen på switchens uplink-trunk(er).
- **Akseptansekriterier:**
  - Identifiserer uplink-porter automatisk (aktive `Port-channel`-trunker, `Te`/`SFP+`-trunker eller valgbar uplink).
  - Viser varsel når et aktivt access-VLAN ikke transporteres på uplink, med 1-klikks knapp som legger VLAN-et til med inkrementell `switchport trunk allowed vlan add`.
  - Enhetstest verifiserer deteksjon og generert `add`-CLI for både `ios` og `smb`.

#### `TASK-004` — MAC-adresse-tabell & ARP-inspektør per port
- **Status:** `OPEN` | **Nivå:** Middels | **Foreslåtte filer:** `mac-arp-inspector.js`, `tests/mac-arp-test.js`
- **Mål:** Parse `show mac address-table` og `show ip arp` (fra `show tech` eller egen innliming) og vis tilkoblede sluttbrukerenheter inne på hver port.
- **Akseptansekriterier:**
  - Kobler MAC-adresse -> VLAN -> Port og beriker med IP-adresse dersom ARP-oppføring finnes.
  - Inkluderer lokal OUI-produsentoppslag for vanlige syntetiske/kjente prefikser uten eksterne nettverkskall.
  - Søkefeltet i portlisten finner også porter ved søk på MAC- eller klient-IP-adresse.

#### `TASK-005` — SFP Fiber DOM & Feilteller-inspektør (`transceiver` + `CRC`)
- **Status:** `OPEN` | **Nivå:** Middels | **Foreslåtte filer:** `transceiver-dom.js`, `tests/transceiver-dom-test.js`
- **Mål:** Utvid telemetri-visningen med optiske dBm-verdier (`show interfaces transceiver` / `show fiber-ports optical-transceiver`) og fysiske feiltellere (`CRC`, `input errors`, `output drops`).
- **Akseptansekriterier:**
  - Klassifiserer RX/TX dBm og feiltellere i `OK` (grønn), `Varsel` (gul) og `Kritisk` (rød).
  - Legger til syntetisk demodata i eller ved siden av preset for enkel demonstrasjon i nettleseren.
  - Enhetstester verifiserer terskelverdier og feilhåndtering når optikkdata mangler.

---

### B. Sikkerhet, 802.1X & Compliance

#### `TASK-006` — Switch Sikkerhetsscore & Hardening-rapport (0–100 %)
- **Status:** `OPEN` | **Nivå:** Lett / Middels | **Foreslåtte filer:** `security-score.js`, `tests/security-score-test.js`
- **Mål:** Beregn en vektet sikkerhetsscore (0–100 %) for switchen med konkret sjekkliste og 1-klikks masseutbedring.
- **Akseptansekriterier:**
  - Kontrollerer minst: åpne ubrukte porter på VLAN 1, Native VLAN 1 på trunk, manglende `switchport nonegotiate` (IOS), manglende BPDU Guard på aksessporter, deaktivert STP og manglende DHCP Snooping/DAI-trust på uplinks.
  - Scoringen oppdaterer seg live i det brukeren lukker/sikrer porter i grensesnittet.
  - Kan eksportere funnlisten som en ren Markdown-rapport.

#### `TASK-007` — Cisco ISE / 802.1X & MAB Onboarding-veiviser
- **Status:** `OPEN` | **Nivå:** Middels / Avansert | **Foreslåtte filer:** `dot1x-wizard.js`, `tests/dot1x-wizard-test.js`
- **Mål:** Veiviser for sikker portautentisering mot Cisco ISE / RADIUS (både klassisk IOS `authentication port-control` og moderne IBNS 2.0 `access-session` / `service-template`).
- **Akseptansekriterier:**
  - Støtter valg av Open Mode (Monitor-modus før håndheving) vs. Closed Mode, Guest VLAN, Auth-Fail VLAN og Critical Voice/Data VLAN ved RADIUS-nedetid.
  - Genererer korrekt paste-klar port-CLI for valgte aksessporter + valgfri global sjekkliste.
  - Enhetstester dekker både Monitor-modus og full håndheving.

#### `TASK-008` — DHCP Snooping, Dynamic ARP Inspection (DAI) & IP Source Guard Veiviser
- **Status:** `OPEN` | **Nivå:** Middels | **Foreslåtte filer:** `first-hop-security.js`, `tests/first-hop-security-test.js`
- **Mål:** Helhetlig oppsett av First-Hop Security på tvers av globale VLAN-innstillinger, uplinks og aksessporter.
- **Akseptansekriterier:**
  - Foreslår automatisk `trust` på oppdagede uplinks/Port-channels og `limit rate` (f.eks. `15` pps) på aksessporter.
  - Genererer både globale kommandoer (`ip dhcp snooping`, `ip dhcp snooping vlan ...`, `ip arp inspection vlan ...`) og grensesnitt-CLI.
  - Advarer dersom DAI aktiveres på et VLAN uten DHCP Snooping.

#### `TASK-009` — Storm-Control, Loop-beskyttelse & `errdisable recovery` Konfigurator
- **Status:** `OPEN` | **Nivå:** Lett / Middels | **Foreslåtte filer:** `storm-errdisable.js`, `tests/storm-errdisable-test.js`
- **Mål:** Visuelt oppsett av broadcast/multicast/unicast storm-control-terskler og kontrollert automatisk gjenåpning av `err-disabled`-porter.
- **Akseptansekriterier:**
  - Lar brukeren velge storm-control-profil per portrolle (Klient, Server/Hypervisor, Uplink) og globale `errdisable recovery cause`-valg (`bpduguard`, `psecure-violation`, `storm-control`) + `interval`.
  - Genererer gyldig CLI tilpasset valgt dialekt (`ios` / `smb`).

---

### C. L2/L3-funksjoner, PoE, QoS & SPAN

#### `TASK-010` — PoE / PoE+ Strømbudsjett-kalkulator (`show power inline`)
- **Status:** `OPEN` | **Nivå:** Middels | **Foreslåtte filer:** `poe-calculator.js`, `tests/poe-calculator-test.js`
- **Mål:** Parse `show power inline` og vis strømtrekk per port + totalt PoE-budsjett med «Hva-hvis»-simulering.
- **Akseptansekriterier:**
  - Viser tilgjengelig, brukt og gjenværende watt-budsjett som fremdriftsindikator, samt PoE-status per port.
  - Lar brukeren simulere tilkobling av utstyrsklasser (Class 2 IP-tlf `7W`, PoE `15.4W`, PoE+ `30W`, UPOE `60W`) på valgte porter og varsler ved overstigning av strømbudsjett.
  - Enhetstester verifiserer parsing og budsjettberegning.

#### `TASK-011` — SPAN / Port Mirroring Konfigurator (`monitor session`)
- **Status:** `OPEN` | **Nivå:** Lett / Middels | **Foreslåtte filer:** `span-mirror.js`, `tests/span-mirror-test.js`
- **Mål:** Visuell bygger for pakkespeiling til Wireshark / IDS (`monitor session <id> source ...` og `destination ...`).
- **Akseptansekriterier:**
  - Støtter valg av én eller flere kildeporter (eller kilde-VLAN) med retning (`both`, `rx`, `tx`) og én destinasjonsport.
  - Blokkere/advare tydelig dersom brukeren forsøker å sette en aktiv uplink eller `Port-channel` som SPAN-destinasjonsport.
  - Genererer både opprettelses-CLI og Rollback (`no monitor session <id>`).

#### `TASK-012` — QoS, CoS/DSCP Trust & AutoQoS Profilbygger
- **Status:** `OPEN` | **Nivå:** Lett / Middels | **Foreslåtte filer:** `qos-profiles.js`, `tests/qos-profiles-test.js`
- **Mål:** Ferdige QoS-maler og visuell editor for tale-, video- og kjerneporter.
- **Akseptansekriterier:**
  - Støtter profiler for Cisco IP-telefon (`auto qos voip cisco-phone`), Softphone/Teams, Wi-Fi AP (`auto qos trust dscp`) og Uplink, samt fjerning (`no auto qos ...`).
  - Parser eksisterende `mls qos trust`, `auto qos` og `service-policy` fra konfigurasjon uten falsk delta.

#### `TASK-013` — SVI Subnett-oversikt, CIDR-kalkulator & IP-konfliktsjekk
- **Status:** `OPEN` | **Nivå:** Middels | **Foreslåtte filer:** `svi-subnet-planner.js`, `tests/svi-subnet-test.js`
- **Mål:** Dedikert oversikts- og planleggingsvisning for alle Lag 3 `interface Vlan` / routed-porter på switchen.
- **Akseptansekriterier:**
  - Regner ut nettverksadresse, `/prefiks`, første/siste brukbare host-adresse, antall hosts og broadcast for hver SVI.
  - Oppdager og markerer overlappende IPv4-subnett eller duplikate IP-adresser på tvers av grensesnitt.
  - Enhetstester dekker `/24`, `/29`, `/30`, `/31` og overlappende subnett.

#### `TASK-014` — Visuell EtherChannel / LACP-bygger med Mismatch-sjekk
- **Status:** `OPEN` | **Nivå:** Middels | **Foreslåtte filer:** `lag-builder.js`, `tests/lag-builder-test.js`
- **Mål:** Visuelt verktøy for å opprette og vedlikeholde `Port-channel`-grupper uten at medlemsportene går i `suspended`-tilstand pga. ulik konfigurasjon.
- **Akseptansekriterier:**
  - Viser alle `Port-channel`-grensesnitt med tilhørende fysiske medlemsporter samlet i kort.
  - Oppdager mismatch i modus, Native VLAN, Allowed VLANs eller hastighet/duplex mellom `Port-channelX` og medlemsportene, med 1-klikks «Synkroniser medlemmer»-knapp.
  - Advarer ved feil kombinasjon av LACP (`active`/`passive`), PAgP (`desirable`) og statisk (`on`).

---

### D. Automatisering, Migrering, Eksport & Produktivitet

#### `TASK-015` — Switch-migreringsverktøy (f.eks. SG300 → Catalyst IOS-XE / 24p → 48p)
- **Status:** `OPEN` | **Nivå:** Avansert | **Foreslåtte filer:** `switch-migrator.js`, `tests/switch-migrator-test.js`
- **Mål:** Konverter en innlimt konfigurasjon fra én switchmodell/portnummerering til ferdig konfigurasjon for en ny målswitch.
- **Akseptansekriterier:**
  - Lar brukeren mappe kildeporter (f.eks. `gigabitethernet1..28`) til målporter (f.eks. `GigabitEthernet1/0/1..24` + `TenGigabitEthernet1/1/1..4`).
  - Konverterer VLAN-databasen, SVI-er, aksess-/trunk-porter og LAG-syntaks til valgt måldialekt (`ios` eller `smb`).
  - Enhetstest verifiserer komplett migrering av et SG300-oppsett til gyldig IOS-XE CLI.

#### `TASK-016` — Ny plattformdialekt: Cisco Nexus (`NX-OS`) med vPC
- **Status:** `OPEN` | **Nivå:** Middels / Avansert | **Foreslåtte filer:** `nxos-dialect.js`, `tests/nxos-dialect-test.js`
- **Mål:** Legg til støtte for Cisco Nexus datasenter-svitsjer (`NX-OS`) i parser, frontpanel og CLI-generator.
- **Akseptansekriterier:**
  - Gjenkjenner `Ethernet1/1`-navngivning, `spanning-tree port type edge` / `edge trunk`, fravær av DTP og `vpc <id>` / `vpc peer-link`.
  - Inkluderer et syntetisk, vasket Nexus 9300-preset i preset-menyen med `0` falske diff-linjer ved innlasting.

#### `TASK-017` — Endringsprosedyre / Change Request Generator (MOP i Markdown)
- **Status:** `OPEN` | **Nivå:** Lett | **Foreslåtte filer:** `mop-generator.js`, `tests/mop-generator-test.js`
- **Mål:** Generer et komplett, overleveringsklart endringsdokument (Method of Procedure) i Markdown basert på endringene brukeren har gjort.
- **Akseptansekriterier:**
  - Inneholder: 1) Sammendrag av berørte porter/VLAN, 2) Eksakte read-only Pre-check `show`-kommandoer for akkurat disse portene, 3) Implementerings-CLI, 4) Post-check verifiseringskommandoer, og 5) Rollback-CLI.
  - Har knapp for kopiering til utklippstavle og nedlasting som `.md`-fil.

#### `TASK-018` — Ansible Playbook / YAML-eksport (`cisco.ios`)
- **Status:** `OPEN` | **Nivå:** Middels | **Foreslåtte filer:** `ansible-export.js`, `tests/ansible-export-test.js`
- **Mål:** Generer gyldig, idempotent Ansible YAML for alle port- og VLAN-endringer som alternativ til manuell CLI-pasting.
- **Akseptansekriterier:**
  - Bruker offisielle `cisco.ios`-moduler (`cisco.ios.ios_vlans`, `cisco.ios.ios_interfaces`, `cisco.ios.ios_l2_interfaces`).
  - Oppdaterer seg i sanntid i Output-panelet når brukeren endrer porter, med kopier- og `.yml`-nedlastingsknapp.
  - Enhetstest verifiserer korrekt YAML-innrykk og feltmapping.

#### `TASK-019` — Eksport av Komplett Portplan & Dokumentasjon (CSV + Markdown)
- **Status:** `OPEN` | **Nivå:** Lett | **Foreslåtte filer:** `portplan-export.js`, `tests/portplan-export-test.js`
- **Mål:** 1-klikks eksport og tabellvisning av komplett portdokumentasjon for hele switchen.
- **Akseptansekriterier:**
  - Inkluderer Port, Admin-status, Operasjonell Link/Hastighet, Modus, Access/Voice/Native/Allowed VLAN, LAG, STP-innstillinger, LLDP/CDP-nabo og Beskrivelse.
  - Støtter både nedlasting som Excel-vennlig `.csv` (UTF-8 BOM, korrekt escaping av semikolon/komma og anførselstegn) og kopierbar Markdown-tabell.

#### `TASK-020` — Hurtigkommandolinje («Smart Mini-CLI» & Bulk-renamer)
- **Status:** `OPEN` | **Nivå:** Middels | **Foreslåtte filer:** `quick-command.js`, `tests/quick-command-test.js`
- **Mål:** Hurtigfelt (åpnes via knapp eller tastatursnarvei `Ctrl+K`) for raske masseoperasjoner uten å klikke port for port.
- **Akseptansekriterier:**
  - Støtter kommandoer som f.eks. `gi1-8 access 10 voice 20`, `trunk add 200 gi11-15`, `shut unused` og malbasert omnavning av beskrivelser, med forhåndsvisning før utførelse.
  - Oppdaterer svitsjpanelet og sanntids-CLI-en umiddelbart, med enhetstester på kommandoparseren.

---

## Infrastruktur- og Kvalitets-backlog (Valgfrie fellesoppgaver)

| ID | Tittel | Beskrivelse og akseptansekriterier | Status |
| --- | --- | --- | --- |
| `INFRA-001` | GitHub Actions PR Kvalitetssjekk (`.github/workflows/ci.yml`) | Kjør `node --check *.js`, `node tests/parser-test.js` (og alle `tests/*-test.js`) samt `python3 .github/skills/skill-validator/scripts/validate_skill.py --all` automatisk på hver Pull Request. | `DONE` |
| `INFRA-002` | Undo / Redo & LocalStorage-utkast | Lag angre/gjenta-stabel (`Ctrl+Z` / `Ctrl+Y`) for portendringer og valgfri mellomlagring i nettleserens `localStorage`. | `OPEN` |
| `INFRA-003` | Pull Request Template (`.github/pull_request_template.md`) | Automatisk sjekkliste når deltakere åpner PR på GitHub (`TASK-ID`, testkjøring, mørk/lys modus og anonymiseringssjekk). | `DONE` |
