# Handleiding voor de bibliotheekverantwoordelijke

## Aan de slag
Onder **Meer → Beheer** staat bovenaan een lijstje “Aan de slag” dat zichzelf afvinkt. De volgorde:
1. **Schoolinstellingen** nakijken: naam, logo, uitleentermijn en maximum aantal boeken per leerling.
2. **Leerlingen importeren** uit Excel (kolommen: klas, naam, leerling-ID).
3. **Boeken toevoegen** of importeren.
4. **Kaartjes en etiketten afdrukken**: kaartjes voor de leerlingen, etiketten voor de boeken.
5. Het **eerste boek uitlenen** om alles te testen.
6. **Leerkrachten uitnodigen** onder Gebruikers en rollen.

## Gebruikers en rollen
Onder **Beheer → Gebruikers en rollen** zie je twee tabbladen.

**Personeel** (leerkrachten en beheerders)
- **Aanmaken** met een tijdelijk wachtwoord. De persoon kiest daarna zelf een wachtwoord via “Wachtwoord vergeten?”.
- **Inkijken**: naam, e-mailadres, rol en status. Het tijdelijke wachtwoord kan je tonen zolang de persoon het niet zelf wijzigde.
- **Wachtwoord**: stuur een wachtwoordmail, of stel zelf een nieuw wachtwoord in. Dat laatste kan enkel zolang de persoon nog het tijdelijke wachtwoord gebruikt: Firebase laat niet toe dat iemand het wachtwoord van een ander wijzigt als hij het huidige niet kent. Koos de persoon zelf een wachtwoord, dan stuur je een wachtwoordmail.
- **Uitschakelen** (tijdelijk, omkeerbaar) of **verwijderen** (definitief). Bij verwijderen verdwijnt de persoon uit de bibliotheek. Is het tijdelijke wachtwoord nog geldig, dan verdwijnt ook de login in Firebase; anders blijft die als ongebruikte login staan (opruimen kan in Firebase → Authentication).

**Leerlingen**
- **Inkijken**: klas, leerling-ID, kaartje, aantal uitleningen, en de aanmeldcode (op aanvraag).
- **Wachtwoord**: de leerling meldt zich aan met de QR-code. Het wachtwoord zit in die code. Je kan een nieuwe willekeurige code maken of zelf een wachtwoord kiezen. Druk daarna het kaartje opnieuw af; het oude kaartje werkt niet meer.
- **Verwijderen**: één leerling of meerdere tegelijk (vink ze aan). Leerlingen met een boek dat nog uit is, blijven staan en worden gemeld.

Een leerkracht beheert leerlingen, uitleningen en boeken. Instellingen, gebruikers, statistieken en schooljaarwissel zijn enkel voor jou.

## Layout en instellingen
- **Layout**: kleuren, aantal kolommen en coverbreedte, zichtbare velden en filters, standaardsortering.
- **Extra velden**: eigen velden bij boeken (tekst, keuzelijst, getal of ja/nee).
- **Reacties eerst goedkeuren** kan je aan- of uitzetten bij de schoolinstellingen.

## Statistieken en back-up
- **Statistieken** heeft vijf tabbladen: **Overzicht** (cijfers, uitleningen per maand, klassen en leerlingen, nooit uitgeleend), **Meest gelezen boeken** (een coverwand met podium voor de top 3 en een top 20), **Genres**, **Auteurs** (elk een top 20) en **Recent toegevoegd**. Bovenaan filter je op schooljaar, op één of meerdere klassen, op één leerling en op medium. Alles kan naar Excel.
- **Medium**: elk item is een boek, magazine, strip, DVD of CD. Bij DVD, CD en magazine vul je een barcode of ISSN in (geen ISBN). Online opzoeken werkt enkel voor boeken en strips.
- **Uitlijsten en back-up**: maak elke maand een back-up (JSON). Bewaar die veilig.

## Schooljaarwissel
Doe dit in de zomer, **nadat een back-up gemaakt is** en alle boeken terug zijn.
1. Open **Beheer → Schooljaarwissel**.
2. Kijk het voorstel per klas na. Klassen van het laatste leerjaar worden gearchiveerd.
3. Voer de wissel uit. De uitleenhistoriek blijft bewaard.

Gearchiveerde leerlingen kunnen niet meer aanmelden. Verwijder ze in het **Archief** als je ze niet meer nodig hebt.

## Privacy
Lees **Privacy en GDPR** onder Beheer. Onder **Onderhoud en privacy** kan je namen in oude uitleenhistoriek anonimiseren en gegevens wissen.

## Problemen oplossen
- **Aanmelden lukt niet**: controleer het e-mailadres, gebruik “Wachtwoord vergeten?”. Staat de school uitgeschakeld, neem dan contact op met de beheerder van de app.
- **Foutmelding over de dagelijkse limiet**: de gratis database heeft een limiet per dag. Probeer morgen opnieuw en vermijd het openen van de statistieken meerdere keren per dag.
- **Een boek lijkt te ontbreken of verouderd**: **Beheer → Onderhoud → Boekenlijst op dit toestel vernieuwen**.
- **Camera werkt niet**: geef toestemming voor de camera. Op iPad en iPhone gebruik je Safari of de geïnstalleerde app.
