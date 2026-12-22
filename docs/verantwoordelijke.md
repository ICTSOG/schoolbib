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
Onder **Beheer → Gebruikers en rollen** maak je leerkrachten of extra beheerders aan met een tijdelijk wachtwoord. Zij kiezen daarna zelf een wachtwoord via “Wachtwoord vergeten?”. Een leerkracht beheert leerlingen, uitleningen en boeken. Instellingen, gebruikers, statistieken en schooljaarwissel zijn enkel voor jou.

## Layout en instellingen
- **Layout**: kleuren, aantal kolommen en coverbreedte, zichtbare velden en filters, standaardsortering.
- **Extra velden**: eigen velden bij boeken (tekst, keuzelijst, getal of ja/nee).
- **Reacties eerst goedkeuren** kan je aan- of uitzetten bij de schoolinstellingen.

## Statistieken en back-up
- **Statistieken**: meest gelezen boeken, actiefste klassen en leerlingen, uitleningen per maand, boeken die nooit uitgeleend worden. Alles kan naar Excel.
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
