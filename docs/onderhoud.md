# Onderhoudstips

## Dagelijks quotum (gratis Firebase-plan)
De database heeft gratis limieten per dag (ongeveer 50.000 lezingen en 20.000 schrijfacties). De app beperkt het gebruik door de boekenlijst op elk toestel te bewaren en enkel wijzigingen op te halen. Controleer af en toe **Firebase-console → Firestore → Gebruik**. Bij een melding over de dagelijkse limiet: wacht tot de volgende dag. Overstappen naar een betalend plan doe je enkel bewust; stel dan altijd een budgetalarm in.

## Elke maand
- Maak een back-up (**Beheer → Uitlijsten en back-up → JSON**) en bewaar die veilig.
- Controleer **Beheer → Gebruikers** en verwijder of schakel vertrekkers uit.
- Verwijderde leerkrachten (die hun wachtwoord zelf wijzigden) laten een ongebruikte login achter in **Firebase → Authentication**. Verwijder die af en toe.

## Elk schooljaar
- Voer de **schooljaarwissel** uit na een back-up.
- Verwijder het **archief** en anonimiseer oude uitleenhistoriek (**Beheer → Onderhoud en privacy**).
- Verwijder oude, lege leerling-accounts in **Firebase → Authentication** (e-mailadressen die eindigen op `@leerling.schoolbib.local`).
- Druk nieuwe kaartjes enkel af voor nieuwe leerlingen. Bestaande kaartjes blijven werken.

## De app bijwerken
1. Upload de nieuwe bestanden naar GitHub (behalve `js/firebase-config.js`).
2. Publiceer de nieuwe `firestore.rules` als die gewijzigd zijn.
3. Gebruikers krijgen de nieuwe versie bij hun volgende bezoek met internet. Blijft een toestel de oude versie tonen, sluit dan de app volledig of vernieuw de pagina (Ctrl+F5).

## Veiligheid
- Zet **Authentication → Instellingen → Wachtwoordbeleid** op minstens 8 tekens.
- Beperk de API-sleutel in de **Google Cloud-console → API’s en services → Inloggegevens** tot jouw website (`https://jouwnaam.github.io/*`). Test daarna het aanmelden.
- Bewaar de PDF’s met leerlingkaartjes niet openlijk.
- De bibliotheek voor Excel (`vendor/xlsx.full.min.js`, versie 0.18.5) heeft bekende kwetsbaarheden bij het openen van **onbetrouwbare** bestanden. Importeer enkel bestanden die je zelf gemaakt hebt.

## Zelf aangeleverde bibliotheken
In de map `vendor/` staan kopieën van jsPDF, qrcode-generator, SheetJS en ZXing. Ze worden niet van het internet geladen (beter voor privacy en offline gebruik). Firebase zelf wordt geladen van `www.gstatic.com` (versie 10.12.2). Controleer een paar keer per jaar of er een nieuwere, stabiele versie is en test daarna de aanmelding, het uitlenen en het scannen.

## ISBN-bronnen
De app gebruikt twee gratis bronnen: Google Books en Open Library. Gaat het opzoeken plots slecht, dan geeft de app aan welke bron een probleem had. Meestal is dat een tijdelijke storing of een opgebruikt quotum (zie `docs/installatie.md`, onderdeel C2). Websites als bol.com, De Slegte of bibliotheek.be kunnen niet automatisch bevraagd worden: ze hebben geen open koppeling, en bibliotheek.be verbiedt automatisch gebruik. Voor Vlaamse metadata bestaan de Boekenbank van Meta4Books en de Vlaamse Centrale Catalogus (Cultuurconnect); beide zijn niet vrij toegankelijk. Wie er toegang toe wil, vraagt dat best rechtstreeks aan.

## Als iets misgaat
- **Iedereen kan plots niet aanmelden**: controleer `js/firebase-config.js` en de lijst met geautoriseerde domeinen.
- **Verkeerde of oude gegevens op één toestel**: Meer → Hulp → *Gegevens op dit toestel vernieuwen*.
- **Foutmelding over een index**: zie installatiehandleiding, onderdeel C.
- **Terugzetten uit back-up**: er is geen terugzetknop. Het JSON-bestand is bedoeld om gegevens te bewaren en te raadplegen. Laat je helpen als je ooit moet herstellen.
