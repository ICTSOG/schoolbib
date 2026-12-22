# Installatiehandleiding

Voor wie de app voor het eerst opzet, of een nieuwe school wil toevoegen.

## A. Eenmalig: Firebase en publicatie
1. Maak op **console.firebase.google.com** een project (Analytics uit).
2. **Authentication → Aan de slag →** zet **E-mail/wachtwoord** aan. Zet bij **Templates** de taal op Nederlands.
3. **Firestore Database → Database maken**: locatie **europe-west1 (België)**, **productiemodus**. De locatie kan je later niet meer wijzigen.
4. Tab **Regels**: plak de inhoud van `firestore.rules` en klik **Publiceren**.
5. **Projectinstellingen → Jouw apps → Web (`</>`)**: registreer de app en kopieer de gegevens naar `js/firebase-config.js`. Als dat bestand nog niet bestaat: kopieer `js/firebase-config.voorbeeld.js` en hernoem de kopie.
6. **Authentication → Instellingen → Geautoriseerde domeinen**: voeg `jouwnaam.github.io` toe.
7. Upload alle bestanden naar een GitHub-repository. **Settings → Pages → Deploy from a branch → main / (root)**. De app staat na ongeveer 1 minuut op `https://jouwnaam.github.io/<repository>/`.

**Let op bij updates:** de zip bevat bewust géén `js/firebase-config.js`, zodat jouw gegevens niet overschreven worden. Upload alles behalve dat bestand.

## B. Eenmalig: jouw superbeheerder-account
1. **Authentication → Gebruikers → Gebruiker toevoegen**: je eigen e-mailadres en een sterk wachtwoord. Kopieer de **UID**.
2. **Firestore → Collectie starten** `superbeheerders`. Document-ID = die **UID**. Voeg één veld toe, bv. `naam` (string) met je naam.
3. Gebruik voor jezelf liever een apart account dan het account van een school.

## C. Eenmalig: index voor snel laden (aanbevolen)
Zonder deze index werkt alles, maar worden bij elke start alle boeken opnieuw gelezen (dat kost je gratis dagelijks quotum).
- **Makkelijkst**: meld je aan als beheerder van een school. Verschijnt er bovenaan een gele melding “Eenmalige instelling voor snel laden”, klik dan op de link en bevestig. Het aanmaken duurt enkele minuten.
- **Zelf**: Firestore → **Indexen → Samengesteld → Index toevoegen**. Collectie-ID `boeken`, velden `schoolId` (oplopend) en `gewijzigd` (oplopend), bereik **Collectie**.

## C2. Optioneel: meer ISBN-opzoekingen (eigen Google Books-sleutel)
De app zoekt gegevens bij **Google Books** en **Open Library**. Zonder sleutel deelt Google een gratis quotum per internetverbinding; een school met veel scans kan dat opmaken. Met een eigen gratis sleutel heb je een eigen quotum.
1. Ga naar de **Google Cloud-console** (hetzelfde project als Firebase) → **API’s en services → Bibliotheek** → zoek **Books API** → **Inschakelen**.
2. **Inloggegevens → Inloggegevens maken → API-sleutel**. Beperk de sleutel: *Toepassingsbeperkingen* = websites (`https://jouwnaam.github.io/*`) en *API-beperkingen* = Books API.
3. Zet de sleutel in `js/firebase-config.js`, in dezelfde lijst, als laatste regel: `googleBooksKey: "AIza…"` (let op de komma na de vorige regel).

## D. Een school toevoegen
1. Meld je aan op de app met je superbeheerder-account. Je komt op **Scholen**.
2. Vul onder **Nieuwe school registreren** de schoolnaam en de gegevens van de eerste beheerder in.
3. Kopieer het bericht dat verschijnt en stuur het naar de beheerder.
4. De beheerder volgt het lijstje **Aan de slag** onder Meer → Beheer.

Een school uitschakelen of verwijderen doe je op dezelfde pagina. Van de schoolgegevens (boeken, leerlingen) ziet de superbeheerder niets.

## E. Een bestaande school uit fase 1 tot 3
Je bestaande school blijft werken. Ze heeft geen extra velden nodig. Wil je ze ook zichtbaar maken in het overzicht van de superbeheerder, dan is niets nodig: alle scholen staan automatisch in de lijst.

## F. Installeren op tablet of smartphone
- **Android/Chrome**: open de app, tik op **Installeer deze app** op de aanmeldpagina (of menu ⋮ → Toevoegen aan startscherm).
- **iPad/iPhone**: open de app in Safari, tik op het deelicoon en kies **Zet op beginscherm**.

## G. Testen met twee scholen
Maak twee scholen met elk een beheerder. Voeg in school 1 een boek en een leerling toe. Meld je aan als beheerder van school 2: je mag niets van school 1 zien.
