# HS Sim

Rijden met de **Nimbus TGV** over het HS-net van Hoggynesië, in **Unreal Engine 5**.
De grote broer van de web-demo [HS 3D-rit](https://mister-yoshi.github.io/hs_rit3d.html) (`hs_rit3d.html` op de site, repo `Mister-Yoshi/mister-yoshi.github.io`, branch `HS-Look`).

Eerste rit: **HST 151, Rutledge Centraal (spoor 8) → Rutledge Airport (spoor 10)**, 14,7 km, HTC, 3 kV DC.

## Hoe het in elkaar zit

| Onderdeel | Waar het vandaan komt | In UE5 |
|---|---|---|
| Route, sporen, wissels, perrons, bovenleiding, seinen, borden, Eurobalises | **HS Net** (de echte rekenmotor `hs-net.js`), via `tools/hsroute.mjs` → `data/route-*.json` | `HSSim/Content/Python/hs_bouw_route.py` zet alles in het level |
| Nimbus TGV (8 rijtuigen, 202 m) | het model van de site (`hs-nimbus3d.js`), via `tools/nimbus-export.mjs` → `export/nimbus.glb` | importeren in de Content Browser |
| Snelheid, bewaking, cabinesein, ACK | de **echte HS DMI** (`HS_DMI.html?hs3d=1`) | Web Browser-widget in de cabine (zie *DMI-koppeling*) |

Zo blijft er één waarheid: verander je iets in HS Net of in de DMI, dan exporteer je opnieuw en klopt UE5 weer.

> **Nooit nabouwen.** De DMI en HS Net worden in deze repo **nooit** nagebouwd of gekopieerd, ook niet in stukjes (zie `CLAUDE.md`). Ze worden gelezen en gebruikt zoals ze op de site staan; veranderen gebeurt alleen in de site-repo. `tools/test/bron_check.mjs` controleert dat bij elke push.

**Assen.** Het routebestand is in meters: `x` langs de route (0 = stopplaats in het vertrekstation), `y` naar links, `z` omhoog. In UE: `X = x·100`, `Y = −y·100`, `Z = z·100` (centimeters, Y naar rechts). Het script rekent dat zelf om.

## Beginnen (op je eigen computer)

1. **Git LFS** één keer aanzetten: `git lfs install`. Daarna klonen. Grote bestanden (`.uasset`, `.umap`, `.glb`, texturen) gaan via LFS.
2. **Project openen**: dubbelklik `HSSim/HSSim.uproject`. Unreal vraagt welke versie; kies je UE5 (5.4 of nieuwer). De plugins Python, Editor Scripting en Web Browser staan al aan.
3. **Leeg level**: File > New Level > Basic, en sla het op als `Content/HS/Maps/Rutledge`.
4. **Route bouwen**: Window > Output Log, zet het vak links onderin op *Python* en typ:
   ```
   import hs_bouw_route; hs_bouw_route.bouw(r"/pad/naar/hs-sim/data/route-rutledge-centraal-rutledge-airport.json")
   ```
   In de Outliner verschijnt de map **HS** met sporen, perrons, bovenleiding, seinen en borden.
5. **Nimbus**: sleep `export/nimbus.glb` in de Content Browser (bijvoorbeeld naar `Content/HS/Nimbus`). Zet hem met de neus op de **HS Start**-markering en draai hem zo dat hij naar +X kijkt.

> Het UE-script is een eerste versie die buiten Unreal is nagelopen, maar nog niet in UE zelf. Loopt er iets vast, kopieer dan de rode regels uit de Output Log.

## Opnieuw exporteren

In `tools/` (Node 18 of nieuwer):

```sh
# route: standaard live uit de Worker; of met een back-up uit de branch hs-backups van de site
node hsroute.mjs --van "Rutledge Centraal" --naar "Rutledge Airport" --uit ../data/route-rutledge-centraal-rutledge-airport.json
node hsroute.mjs --net hsnet.json --engine ../../mister-yoshi.github.io/hs-net.js --dmi ../../mister-yoshi.github.io/HS_DMI.html

# Nimbus-model (heeft een kopie van de site naast deze repo nodig, en Playwright)
npm install && npx playwright install chromium
node nimbus-export.mjs --site ../../mister-yoshi.github.io --uit ../export/nimbus.glb
```

## Wat er in het routebestand staat

- `lijn`, `van`, `naar`: lijn uit HS Net (de Nimbus-lijn eerst), per station het aantal sporen (`n`), het spoor van de trein (`sp`), kopstation of niet, wisselsnelheid (`wv`: 80, 100, of 160 op een HSL)
- `spoorstukken`: snelheid, netspanning (`e`: 25, 3, 0) en beveiliging (`p`: hcts, htc), met de lagere snelheid over afbuigende wissels er al in
- `sporen`: elk spoor als lijn van punten (perronsporen, wisselstraten, doorgaand dubbelspoor), `perrons` (eilanden tussen 1|2, 3|4 …)
- `portalen` (om de 60 m, over alle sporen), `rijdraadHoogte`
- `seinen` (HTC, links van het spoor: naam, plek, beeld bij vrije baan en cijfer van het cabinesein), `borden` (stopbord, km, systeemgrens CAB/HTC ontwerp B), `balises` (Eurobalise-groepen BG 1 en BG 2)
- `dmi`: het bericht om deze rit in de DMI te starten

Regels: dezelfde als in `hs-rit3d.js` op de site. Verander je ze daar, verander ze dan ook in `tools/hsroute.mjs`.

## Rijden in UE (`HSTrein`)

`HSSim/Source/HSSim/HSTrein.*` laat de Nimbus rijden met de **echte DMI**. De klasse rekent zelf niets: ze laadt `HS_DMI.html?hs3d=1` in een webbrowser rechtsonder in beeld, stuurt het startbericht uit het routebestand (`dmi.start`), geeft de hendel door en zet de trein elk beeld op `pos` uit de DMI, langs het spoor `trein-*` uit het routebestand (stijf stel, net als op de site).

1. Bouwen in Visual Studio (*Development Editor*, *Win64*), daarna de editor openen.
2. Sleep **HSTrein** uit *C++ Classes > HSSim* in het level (waar maakt niet uit).
3. Bij *Details > HS > Trein*: zet de Nimbus-actor erin (of alle actors van de Nimbus). De neus moet op de startplek staan (TargetPoint *HS Start neus Nimbus*).
4. Play. De camera staat op de bok (*BokPositie*, in meter vanaf de neus: aanpassen als je ogen in het dak of de vloer zitten).

| Toets | Wat |
|---|---|
| Enter | Vertrek (in Rutledge Centraal) |
| W of pijl omhoog | hendel +10% (gas) |
| S of pijl omlaag | hendel −10% (remmen) |
| X | hendel nul |
| B | volle rem |
| Spatie | ACK (na een noodrem: eerst stilstaan) |
| Pijl links/rechts, C | rondkijken, recht vooruit |
| R | opnieuw (bij stilstand) |

Het venster van de DMI is niet aan te klikken, zodat het toetsenbord bij het spel blijft.

## DMI-koppeling (volgende stap)

De DMI blijft de baas over snelheid en bewaking, net als in de web-demo:

1. Een **Widget Blueprint** met een *Web Browser*-widget, URL `https://mister-yoshi.github.io/HS_DMI.html?hs3d=1`, als scherm in de cabine (of als HUD).
2. Op de widget **BindUObject** met de naam `hsdmi` naar een object met een functie `Bericht(String)`. De DMI stuurt daar JSON naartoe: `ready`, `route` en elk beeld `st` (`v` in km/h, `pos` in meter langs de route, `lvl`, `cab`, `eb`, `pp` stroomafnemer …).
3. Unreal stuurt de DMI berichten met **Execute Javascript**:
   - starten: `window.postMessage(<dmi.start uit het routebestand>, location.origin)`
   - vertrek vrijgeven: `window.postMessage({hs3d:'hold',on:0}, location.origin)`
   - hendel: `window.postMessage({hs3d:'lv',lv:0.5}, location.origin)` (−1 = volle rem, +1 = vol vermogen)
   - ACK: `window.postMessage({hs3d:'ack'}, location.origin)`
4. De trein in het level zet je elk beeld op `pos` langs het spoor van de trein (de lijn `trein-…` en `doorgaand-heen` in `sporen`).

## Mappen

```
HSSim/                 Unreal-project (HSSim.uproject, Content/)
  Content/Python/      editor-scripts (hs_bouw_route.py)
data/                  routebestanden uit HS Net
export/                modellen voor import (nimbus.glb)
tools/                 exportscripts (Node) en three.js-exporter (vendor/, MIT)
```
