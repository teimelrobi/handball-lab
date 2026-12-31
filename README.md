# Handball Lab

Kézilabda mérkőzés-statisztika, videóelemzés és edzői dashboard.

PWA frontend. A felhőadatokat a Supabase kezeli.

## Playbook – Mezes animáció

Nyiss meg egy táblán rajzolt figurát, és a pálya alatt válaszd a **▶ Mezes animáció** gombot. Új figuránál rajzolj futást vagy passzt, majd a **+ Következő lépés** gombbal állítsd be a véghelyzetet. Egyetlen lépésnél állóképet látsz.

A mezen a poszt jele látszik. A futásokat folytonos, a passzokat szaggatott világoskék nyíl követi, a lövést piros jelzi. A **Nyilak** kapcsolóval a jelölések elrejthetők. A nézetváltás megtartja a lejátszás időpontját, így ugyanazt a helyzetet a taktikai táblán is megnézheted.

A játékosok a kiadott figurák **Nézet** menüjében választhatják a mezes lejátszást. A taktikai teszt a rajzon fut. Videó készítéséhez a szerkesztőben az **Animáció videóba → Nézet → Mezes animáció** útvonalat használd. A fájl a böngészőben készül a kiválasztott változatból.

## Mozgáskereső a Videóvágóban

1. Ments el egy 2–45 másodperces támadást. Kezdetnek válassz 5–12 másodperc folyamatos játékot egy kameraállásból.
2. Kattints a jelenet mellett a **Hasonlók** gombra. A felső **Mozgáskereső** a legutóbb kézzel kivágott, használható jelenettel indul. Add meg a támadó csapatot, a figura nevét és, ha ismert, a befejezést. Playbook-változatot is választhatsz.
3. Válassz a mentett támadások, egy időszakasz és a teljes videó közül. Az első hosszabb keresés közben kérheted az eddigi találatokat. Ugyanabban a böngészőben a legutóbbi videó mozgásadatai gyorsíthatják a folytatást.
4. Hasonlítsd össze a **Minta** és a **Találat** lejátszását. Szükség esetén pontosítsd az időhatárokat. Az elfogadás elmenti a példát, az elutasítás ellenpéldát rögzít, a kihagyott jelenet újra előkerülhet. Az előzményekben javítható a befejezés és visszavonható a döntés.
5. A **Minta eredménye** és a **Befejezés** mezőben a **Fault** és a **Nincs helyzet** is választható. A két eredmény külön darabszámmal szerepel a minta összesítésében és a **Figurák eredményessége** oldalon. A gólszázalékot csak a lövéssel vagy labdavesztéssel lezárt jelenetekből számoljuk, a mintát is beleértve. Az archívum mérkőzéseseményei változatlanok.

**Mintaváltáskor** a kereső újraszámolja a pontszámokat. Az eredmények felett láthatod a minta idejét. A kereső négy egymást követő szakaszban hasonlítja össze, hogyan változik a mozgás a kép egyes részein. Ha a videó mozgásadatai már megvannak, az összehasonlítás gyorsan lefuthat.

A **Korábbi egyezések** alatt találod az új mintához is illő másik mintákat és a korábban ellenőrzött jeleneteket. A böngészőlap a másik mintánál listázott javaslatok időhatárait is megjegyzi a lap bezárásáig. Az ismétlődő részletek magasabb új pontszámmal is külön maradnak. A másik mintánál elutasított találatot itt elfogadhatod az új figurához.

A kísérleti kereső másodpercenként három képkockából számít helyi mozgásjellemzőket. Az időbeli sorrendet eltérő tempónál és igény szerint tükrözve is összeveti. Az elfogadott és elutasított példák segítenek az adott minta következő keresésének rangsorolásában. A képi egyezés pontszáma nem valószínűség. A teljes videón mindkét csapat és a visszajátszások is megjelenhetnek. A takarások és a kameraváltások téves találatokat okozhatnak.

A kereséshez nincs szükség fizetős AI-szolgáltatásra. A döntések a videóprojekt részeként mentődnek a szokásos felhőszinkronnal. A példák JSON-exportja időpontokat és címkéket tartalmaz, videót nem.

Az összehasonlítás és a mintaváltás tesztjei a `node --test` paranccsal futtathatók.
