# Cesta k milionům 🎯

Vědomostní soutěž jako PWA (instalovatelná webová aplikace, funguje i offline).
15 otázek, výhra až **10 000 000 Kč**, 3 nápovědy, časový limit.

## Pravidla
| Otázka | Výhra | Čas |
|---|---|---|
| 1 | 1 000 Kč | 30 s |
| 2 | 2 000 Kč | 30 s |
| 3 | 3 000 Kč | 30 s |
| 4 | 5 000 Kč | 30 s |
| **5** | **10 000 Kč 🔒** | 30 s |
| 6 | 20 000 Kč | 45 s |
| 7 | 40 000 Kč | 45 s |
| 8 | 80 000 Kč | 45 s |
| 9 | 160 000 Kč | 45 s |
| **10** | **320 000 Kč 🔒** | 45 s |
| 11 | 640 000 Kč | 60 s |
| 12 | 1 250 000 Kč | 60 s |
| 13 | 2 500 000 Kč | 60 s |
| 14 | 5 000 000 Kč | 60 s |
| 15 | 10 000 000 Kč | 60 s |

- 🔒 = garantovaná částka. Při špatné odpovědi hráč odchází s poslední garantovanou částkou.
- Kliknutí na odpověď je okamžitě závazné (žádné potvrzování), po správné odpovědi hra sama pokračuje.
- Tlačítkem **Odejít s výhrou** lze kdykoli před odpovědí odejít s částkou za poslední správnou odpověď.
- Nápovědy (každá 1× za hru): **50:50**, **Telefon příteli**, **Rada publika**.
- Vypršení času: podle nastavení buď garantovaná částka (výchozí), nebo dosud vyhraná částka.

## Otázky
500 otázek v 9 kategoriích, každá rozdělená do 5 stupňů obtížnosti:

| Kategorie | Otázek |
|---|---|
| Česká historie | 50 |
| Astronomie | 50 |
| Přírodní vědy | 50 |
| Geografie a cestování (hlavní města, řeky, pohoří, vlajky, památky, přírodní rekordy) | 100 |
| Fyzika | 50 |
| Technologie | 50 |
| Věda | 50 |
| Společnost, životní styl a zajímavosti (gastronomie, tradice, náboženství, móda, kuriozity) | 50 |
| Lidské tělo a zdraví (anatomie, smysly, orgány, fungování organismu) | 50 |

Kategorie položené otázky se během hry nezobrazuje.

Po špatné odpovědi (i po vypršení času nebo odchodu) se zobrazí vysvětlení, proč je správná odpověď správná,
a krátký popis, co znamenají ostatní nabízené odpovědi.
Obtížnost: otázky 1–3 → stupeň 1, 4–6 → 2, 7–9 → 3, 10–12 → 4, 13–15 → 5.
Aplikace si pamatuje již položené otázky a dává přednost novým.

Otázky jsou v souboru `js/questions.js` ve formátu
`[obtížnost, "otázka", "SPRÁVNÁ", "špatná", "špatná", "špatná"]` – nové otázky lze snadno přidat.

## Spuštění na GitHub Pages
Settings → Pages → Source: *Deploy from a branch* → Branch `main`, složka `/ (root)` → Save.
Aplikace pak běží na `https://pankubahunana.github.io/-chcete-byt-milionarem/`.

## Aktualizace
Při každé změně souborů zvyš verzi `CACHE_NAME` v `sw.js` a `APP_VERSION` v `js/app.js`.
