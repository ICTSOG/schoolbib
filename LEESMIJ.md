# Schoolbibliotheek (fase 4: definitieve versie)

- `docs/installatie.md`: installatie, eerste school, superbeheerder, installeren op tablet
- `docs/onderhoud.md`: onderhoudstips
- `docs/privacy-gdpr.md`: GDPR-checklist
- `docs/regels-controle.md`: controle van de Firebase-regels
- `firestore.rules`: plak in Firebase > Firestore > Regels
- `js/firebase-config.voorbeeld.js`: kopieer naar `js/firebase-config.js` en vul in (bij een update: dat bestand NIET overschrijven)
- `tools/`: hulpscripts (regelcontrole en service worker)

Na wijzigingen aan bestanden: `python3 tools/maak-sw.py` (vernieuwt de lijst voor offline gebruik).
