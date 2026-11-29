## Oppgave
- Oppgave-ID fra `TASKS.md`: `TASK-XXX` *(eller ny funksjon)*

## Hva er nytt?
- 

## Hvordan teste funksjonen i nettleseren
1. Åpne applikasjonen og velg preset ...
2. Klikk på ...
3. Verifiser at ...

## Testplan sjekkliste (`TEST_PLAN.md` T1–T5)
- [ ] **T1/T2 (Enhetstester):** Lagt til fokusert testfil i `tests/*-test.js` (dekker `ios`, `smb`, `telemetry === null`, tom konfig og `0` falsk delta). `node tests/parser-test.js` og ny testfil passerer med `0` feil.
- [ ] **T3 (Nettlesermatrise):** Testet på `http://127.0.0.1:8088` mot SG300 (`show tech` + ren `running-config`), Catalyst C9300 (`IOS-XE`), `Tøm`-knappen, samt både **🌙 Mørk modus** og **☀️ Lys modus** (`0` feil i `F12 -> Console`).
- [ ] **T4 (Sikkerhet & Anonymisering):** Alle strenger fra switch-konfigurasjon escapes med `escapeHtml(...)`. Kun syntetiske navn og RFC 5737 / RFC 7042 dokumentasjonsadresser er brukt (ingen reelle IP-er, navn eller hemmeligheter).
- [ ] **T5 (Konfliktfri & Rebaset):** Hovedlogikk ligger i egen `.js`-modul uten eksterne avhengigheter, og branchen er rebaset mot siste `upstream/main`.
