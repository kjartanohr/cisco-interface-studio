# Cisco Switch Interface Studio — AI Workshop

Frittstående webapplikasjon (100 % lokal i nettleseren, null eksterne avhengigheter) for visuell portkonfigurasjon, operasjonell `show tech`-analyse og sanntids generering av paste-klar Cisco CLI.

- **Live nettside:** [https://kjartanohr.github.io/cisco-interface-studio/](https://kjartanohr.github.io/cisco-interface-studio/)
- **Deltakeroppskrift & AI-prompt for workshopen:** **[`PROMPT.md`](./PROMPT.md)** ([Raw-lenke til å lime rett i AI-verktøyet](https://raw.githubusercontent.com/kjartanohr/cisco-interface-studio/main/PROMPT.md))
- **Detaljert utviklings-, PR- og merge-guide:** **[`CONTRIBUTING.md`](./CONTRIBUTING.md)**
- **Testplan (T0–T6):** **[`TEST_PLAN.md`](./TEST_PLAN.md)**
- **Oppgaveregister (`TASK-001`–`TASK-020`):** **[`TASKS.md`](./TASKS.md)**

## Oppstart

Du kan åpne siden direkte uten webserver ved å dobbeltklikke på:

- `index.html`

Eller kjøre en lokal webserver i mappen:

```powershell
python -m http.server 8088 --bind 127.0.0.1
```

Åpne deretter `http://127.0.0.1:8088` i nettleseren.

## Støttet input

Lim inn eller åpne fil (`.txt` / `.cfg`) med:

1. **Cisco SMB (`SG300` / `SG350` / `CBS`)** — både ren `show running-config` og komplett `show tech` (med live link-status `Up`/`Down`, `100M`/`1000M`, LLDP-naboer, RSTP-status, `Port-channel` kandidater og 64-bits trafikk-tellere).
2. **Cisco Catalyst (`IOS` / `IOS-XE`)** — både `show running-config`, enkelt-stanzaer (`show run int ...`) og `show tech-support` / `show interfaces status` / `show cdp neighbors` / `show errdisable interfaces`.

Passord-hasher, RSA private nøkler, SNMP-communities og e-postadresser maskeres automatisk ved filåpning/innliming når **Auto-sladd** står på.

## Forslag til 3-minutters Live-Demo på AI-workshopen

1. **Vis live `show tech`-forståelse (SG300 eller Catalyst C9300):**
   - Pek på frontpanelet: Grønne lysdioder viser porter med 1 Gbps link, oransje viser 100 Mbps (`Gi1` IoT-gateway), og du ser LLDP/CDP-naboer og TB-trafikk rett på porten.
2. **Klikk på `⚠ porter med sjekkpunkter` i toppstripen:**
   - Vis hvordan verktøyet fanger opp reelle driftsavvik automatisk:
     - `Gi7` merket `LEDIG`, men står åpen (`no shutdown`) på VLAN 1 → klikk **🔒 Steng & sikre nå** og se `shutdown` + `bpduguard` dukke opp i CLI-vinduet til høyre.
     - `Gi20` har både `spanning-tree disable` og `portfast`/`bpduguard` samtidig.
     - `Gi26` og `Gi27` har `bond1` i beskrivelsen og aktiv 1G link, men mangler `channel-group`.
3. **Trunk VLAN-endring uten nedetid:**
   - Klikk på en hypervisor- eller AP-trunk (`Gi4` eller `Gi11`), klikk på et par VLAN-brikker for å skru VLAN av/på, og vis at høyre panel genererer **inkrementell** `switchport trunk allowed vlan add / remove` (unngår klassikeren der man glemmer `add` og kutter alle andre VLAN).
4. **Flervalg med `interface range`:**
   - Hold inne `Shift` eller aktiver **☑ Flervalg**, klikk på 3–4 klientporter, velg malen **💻 Klient + Voice** → høyre vindu slår dem automatisk sammen til én `interface range`-kommando.
5. **Diff & Rollback CLI:**
   - Klikk på fanene **Diff (Før/Etter)** og **Rollback CLI** øverst til høyre for å vise ferdig tilbakerullingsscript før endringsvinduet.
6. **Projektor-tips:**
   - Bruk **☀️ Lys modus** øverst til høyre dersom projektoren i møterommet har lav kontrast på mørk bakgrunn, og **◀ Skjul input** for større plass til svitsjpanelet.

## Verifisering / Tester

```powershell
node tests\parser-test.js
python .github\skills\skill-validator\scripts\validate_skill.py --all
```

## Innebygde AI Skills (`.github/skills/` & `AGENTS.md`)

Repoet inneholder ferdige, verktøynøytrale beste-praksis-regler (`AGENTS.md`, `.github/copilot-instructions.md`, `CLAUDE.md`) og 7 spesialiserte skills i `.github/skills/` slik at deltakernes AI-assistenter automatisk følger god praksis for Cisco CLI-generering, sikkerhet/anonymisering, lokal webserver, konfliktfri modulstruktur, automatisk testing og Pull Requests.
