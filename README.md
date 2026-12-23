# Handball Lab

Kézilabda mérkőzés-statisztika, videóelemzés és edzői dashboard.

PWA frontend. A felhőadatokat a Supabase kezeli.

## Mozgáskereső a Videóvágóban

1. Ments el egy 2–45 másodperces támadást. Kezdetnek válassz 5–12 másodperc folyamatos játékot egy kameraállásból.
2. Kattints a jelenet mellett a **Hasonlók** gombra. A felső **Mozgáskereső** a legutóbb kézzel kivágott, használható jelenettel indul. Add meg a támadó csapatot, a figura nevét és, ha ismert, a befejezést. Playbook-változatot is választhatsz.
3. Válassz a mentett támadások, egy időszakasz és a teljes videó közül. Az első hosszabb keresés közben kérheted az eddigi találatokat. Ugyanabban a böngészőben a legutóbbi videó mozgásadatai gyorsíthatják a folytatást.
4. Hasonlítsd össze a **Minta** és a **Találat** lejátszását. Szükség esetén pontosítsd az időhatárokat. Az elfogadás elmenti a példát, az elutasítás ellenpéldát rögzít, a kihagyott jelenet újra előkerülhet. Az előzményekben javítható a befejezés és visszavonható a döntés.
5. A **Figurák eredményessége** oldalon a mozgáskereső külön összesíti az elérhető videóprojektek ellenőrzött példáit. A százalék a gólok aránya az ismert, lezártnak jelölt példák között. A minta is beleszámít. Az összesítésből a kiharcolt hetes, a folytatás és az ismeretlen befejezés kimarad. Az archívum mérkőzéseseményei változatlanok.

**Mintaváltáskor** a kereső újraszámolja a pontszámokat. Az eredmények felett láthatod a minta idejét. Ha a videó mozgásadatai már megvannak, az összehasonlítás gyorsan lefuthat. A **Korábbi egyezések** alatt találod azokat a részleteket, amelyek az új mintához is illenek, és másik mintaként vagy elfogadott példaként már szerepeltek. Ugyanitt jelennek meg a projekt megnyitása óta más mintánál kiemelt javaslatok is, ha az új pontszámuk nem magasabb. Egy korábbi elutasítás csak az adott mintára érvényes.

A kísérleti kereső másodpercenként három képkockából számít helyi mozgásjellemzőket. Az időbeli sorrendet eltérő tempónál és igény szerint tükrözve is összeveti. Az elfogadott és elutasított példák segítenek az adott minta következő keresésének rangsorolásában. A képi egyezés pontszáma nem valószínűség. A teljes videón mindkét csapat és a visszajátszások is megjelenhetnek. A takarások és a kameraváltások téves találatokat okozhatnak.

A kereséshez nincs szükség fizetős AI-szolgáltatásra. A döntések a videóprojekt részeként mentődnek a szokásos felhőszinkronnal. A példák JSON-exportja időpontokat és címkéket tartalmaz, videót nem.

Az összehasonlítás és a mintaváltás tesztjei a `node --test` paranccsal futtathatók.
