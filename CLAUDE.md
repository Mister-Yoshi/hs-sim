# HS Sim: werkafspraken voor Claude

## NOOIT: de DMI en HS Net nabouwen

Dit is de belangrijkste regel van deze repo, zonder uitzondering, ook niet "even", "voorlopig", "om te testen" of "omdat het sneller is":

- **De HS DMI** (`HS_DMI.html` op de site) wordt **nooit** nagebouwd, vertaald of gekopieerd: niet in C++, niet in Blueprints, niet in Python, niet in JavaScript, niet als UMG-scherm, ook geen stukjes ervan (snelheidsbewaking, remcurves, cabinesein `CAB`/`cabFor`, niveauwissel HCTS/HTC, ACK, treintabel `TRAINS`, rit opbouwen). In Unreal draait de **echte** DMI in een Web Browser-widget (`https://mister-yoshi.github.io/HS_DMI.html?hs3d=1`) en praat via de brug (`window.ue.hsdmi`, `window.postMessage`). Hebben we gegevens uit de DMI nodig, dan lezen we ze uit `HS_DMI.html` zoals `tools/hsroute.mjs` doet (`dmiCab`), nooit overtikken.
- **HS Net** (`hs-net.js`, het net in de Worker) wordt **nooit** nagebouwd of gekopieerd: geen eigen dienstregeling, routes, afstanden, stations of lijnen. Altijd de echte `hs-net.js` laden en het net uit de Worker of een back-up gebruiken.
- **Moet er iets in de DMI of in HS Net veranderen**, dan gebeurt dat **alleen in de site-repo** (`Mister-Yoshi/mister-yoshi.github.io`, branch `HS-Look`), volgens de werkafspraken daar. In deze repo nooit.
- **Kan iets niet zonder een kopie?** Stop en vraag het de gebruiker. Nooit zelf een "tijdelijke" versie maken.

Bewaking: `.claude/settings.json` verbiedt het schrijven van zulke bestanden, en `tools/test/bron_check.mjs` (ook op GitHub bij elke push) faalt zodra er een kopie of nagebouwde DMI-code in de repo staat.

- Unreal Engine 5-versie van de HS 3D-rit. Achtergrond en werkwijze: **README.md**. Open punten: **TODO.md**.
- Schrijf in het **Nederlands** met de gebruiker. Zelfde universum en regels als de site (`Mister-Yoshi/mister-yoshi.github.io`, branch `HS-Look`, zie daar CLAUDE.md): HS/CFH/HE, één taal per scherm, HST in NL en TGV in FR/DE, in Hoggynesië rijd je links, ETCS heet HCTS, het nationale systeem is HTC.
- **Eén waarheid** (zie hierboven): route en sporen komen uit HS Net (`tools/hsroute.mjs`, met de echte `hs-net.js`), de trein uit `hs-nimbus3d.js` (`tools/nimbus-export.mjs`), snelheid en bewaking uit de echte DMI. Nooit iets hiervan met de hand in UE namaken als het uit de bron kan komen. Regels voor sporen, wissels en seinen zijn gelijk aan `hs-rit3d.js` op de site: houd ze gelijk.
- Unreal draait niet in de omgeving van Claude: UE-scripts (Python in `HSSim/Content/Python`) zo schrijven dat ze buiten UE na te lopen zijn, en eerlijk zeggen wat niet in UE getest is.
- Grote binaire bestanden (`.uasset`, `.umap`, `.glb`, texturen) via Git LFS (`.gitattributes`). `Binaries/`, `Intermediate/`, `Saved/`, `DerivedDataCache/` nooit committen.
- Nieuw ontwerp: eerst een mockup. "(talk)", "(praten)", "(vraag)" = alleen gesprek.
- Claude mag zelf pushen als iets getest is, behalve bij een mockup of "push als ik het toesta". Commit-trailer: `Co-Authored-By: Claude <noreply@anthropic.com>`.
- Geen geheimen in de repo.
