# Privacy en GDPR: checklist voor de school

Dit is praktische informatie, geen juridisch advies. Laat de keuzes nakijken door jullie schoolbestuur of functionaris voor gegevensbescherming (DPO).

## 1. Welke gegevens bewaart de app?
- **Leerlingen**: naam, klas en (optioneel) het leerling-ID uit jullie administratie.
- **Gebruik van de bibliotheek**: welke boeken een leerling leende en wanneer, reservaties, sterren en korte reacties.
- **Inlog van leerlingen**: een anoniem account (zonder echt e-mailadres) en een geheime code in de QR-code. In de QR-code staat geen naam.
- **Personeel**: naam, e-mailadres en rol. Het **tijdelijke wachtwoord** dat de verantwoordelijke bij het aanmaken instelde, wordt bewaard (enkel leesbaar voor de verantwoordelijke van de school) zodat het kan worden aangepast of ingekeken zolang de persoon het niet zelf wijzigde. Het wordt gewist bij verwijderen van de gebruiker. Wachtwoorden die mensen zelf kiezen, zijn voor niemand leesbaar.
- **Niet bewaard**: geboortedatum, adres, foto’s, e-mailadressen van leerlingen of ouders.

## 2. Waarom en op welke grond?
Het uitlenen van boeken in de schoolbibliotheek. De rechtsgrond (bv. taak van algemeen belang) bepaalt het schoolbestuur. Noteer de verwerking in het **register van verwerkingsactiviteiten**.

## 3. Bewaartermijnen (voorstel, bepaal zelf)
- **Actieve leerlingen**: zolang ze op school zijn.
- **Gearchiveerde leerlingen**: hooguit tot het einde van het volgende schooljaar, daarna verwijderen via **Beheer → Archief**.
- **Uitleenhistoriek met naam**: bv. tot het einde van het schooljaar na de uitlening. Daarna anonimiseren via **Beheer → Onderhoud en privacy**. De statistieken blijven bruikbaar.
- **Back-upbestanden** bevatten namen: bewaar ze veilig en verwijder oude bestanden.

## 4. Gegevens verwijderen
- **Eén leerling**: open de leerling en kies **Verwijderen** (enkel de verantwoordelijke). Naam, kaartje, reservaties, sterren en reacties verdwijnen. Uitleenhistoriek blijft bestaan zonder naam.
- **Archief leegmaken**: **Beheer → Archief**.
- **Alle leerlingdata of alles wissen**: **Beheer → Onderhoud en privacy**.
- **Let op**: de anonieme logins van leerlingen blijven als lege accounts in Firebase staan. Verwijder ze af en toe in de Firebase-console (Authentication). Ze eindigen op `@leerling.schoolbib.local` en bevatten geen persoonsgegevens meer.

## 5. Rechten van betrokkenen
- **Inzage**: open de leerling en kies **Gegevens exporteren**. Je krijgt alle gegevens over die leerling in één bestand.
- **Verbetering**: pas de leerling aan bij **Leerlingen**.
- **Verwijdering**: zie hierboven.

## 6. Verwerkers en doorgifte
- **Firebase (Google)** bewaart de gegevens en beheert de aanmeldingen. De verwerkersvoorwaarden van Google/Firebase (“Data Processing and Security Terms”) maken deel uit van de gebruiksvoorwaarden. Controleer de actuele versie op de website van Firebase en bewaar een kopie bij je documentatie.
- **Opslaglocatie**: de database staat in de regio die je koos bij de installatie (aanbevolen: europe-west1, België). Voor zover ik weet kan je voor Firebase Authentication geen regio kiezen. Vermeld dat in je register.
- **GitHub Pages** levert enkel de app zelf (geen persoonsgegevens) maar ziet de IP-adressen van bezoekers.
- **Coverafbeeldingen** komen van externe websites (Google Books, Open Library). Die zien het IP-adres van het toestel. Er wordt geen verwijzende pagina doorgegeven. Wil je dat niet, laat dan de covers weg.
- **Leerlingnamen worden nooit naar derden gestuurd**, ook niet bij het opzoeken van ISBN-gegevens (enkel het ISBN gaat mee).

## 7. Beveiliging
- Elke school heeft een eigen, afgeschermde bibliotheek. De beveiligingsregels laten nooit gegevens van een andere school zien.
- Leerlingen zien enkel hun eigen uitleningen en reservaties. Notities van personeel zijn voor leerlingen onzichtbaar.
- Leerlingen worden na 2 minuten inactiviteit afgemeld.
- Het kaartje is een sleutel: laat het niet rondslingeren en bewaar de PDF met kaartjes veilig.
- Personeel gebruikt een sterk wachtwoord. Schakel gebruikers uit die niet meer nodig zijn.

## 8. Datalek
Vermoed je een lek (bv. kaartjes zoek, account misbruikt)? Verwittig meteen de DPO. Die beslist of het binnen 72 uur gemeld moet worden aan de Gegevensbeschermingsautoriteit. Vervang kaartjes via **Nieuw kaartje** en laat gebruikers hun wachtwoord wijzigen.

## 9. Wat jullie zelf nog regelen
- Verwerking opnemen in het register.
- Verwerkersvoorwaarden van Firebase bewaren.
- Ouders informeren (voorbeeldtekst hieronder).
- Bewaartermijnen vastleggen en jaarlijks opruimen na de schooljaarwissel.

## Voorbeeldtekst voor ouders
In onze schoolbibliotheek bewaren we de naam en klas van uw kind en welke boeken het leent, zodat we boeken kunnen uitlenen en herinneringen kunnen geven. We gebruiken deze gegevens enkel daarvoor en delen ze niet met anderen. Gegevens van leerlingen die de school verlaten, verwijderen we binnen één schooljaar. Voor vragen of om uw gegevens in te zien of te laten verwijderen, kan u terecht bij de school.
