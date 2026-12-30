# HS Sim: werkafspraken voor Claude

- Unreal Engine 5-versie van de HS 3D-rit. Achtergrond en werkwijze: **README.md**. Open punten: **TODO.md**.
- Schrijf in het **Nederlands** met de gebruiker. Zelfde universum en regels als de site (`Mister-Yoshi/mister-yoshi.github.io`, branch `HS-Look`, zie daar CLAUDE.md): HS/CFH/HE, één taal per scherm, HST in NL en TGV in FR/DE, in Hoggynesië rijd je links, ETCS heet HCTS, het nationale systeem is HTC.
- **Eén waarheid:** route en sporen komen uit HS Net (`tools/hsroute.mjs`, met de echte `hs-net.js`), de trein uit `hs-nimbus3d.js` (`tools/nimbus-export.mjs`), snelheid en bewaking uit de echte DMI. Nooit iets hiervan met de hand in UE namaken als het uit de bron kan komen. Regels voor sporen, wissels en seinen zijn gelijk aan `hs-rit3d.js` op de site: houd ze gelijk.
- Unreal draait niet in de omgeving van Claude: UE-scripts (Python in `HSSim/Content/Python`) zo schrijven dat ze buiten UE na te lopen zijn, en eerlijk zeggen wat niet in UE getest is.
- Grote binaire bestanden (`.uasset`, `.umap`, `.glb`, texturen) via Git LFS (`.gitattributes`). `Binaries/`, `Intermediate/`, `Saved/`, `DerivedDataCache/` nooit committen.
- Nieuw ontwerp: eerst een mockup. "(talk)", "(praten)", "(vraag)" = alleen gesprek.
- Claude mag zelf pushen als iets getest is, behalve bij een mockup of "push als ik het toesta". Commit-trailer: `Co-Authored-By: Claude <noreply@anthropic.com>`.
- Geen geheimen in de repo.
