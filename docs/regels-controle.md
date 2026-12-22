# Controle van de Firebase-regels

Deze controle gebeurde door nalezing en een automatische controle (`tools/controleer-regels.py`, uitvoeren met `python3 tools/controleer-regels.py firestore.rules`). De regels zelf kon ik niet in een echte Firebase-omgeving testen: doe daarom de test met twee scholen uit de installatiehandleiding.

## Principes
1. **Elke collectie is schoolgebonden.** Elke regel eist `eigenSchool(...)`: de gebruiker moet actief zijn, het schoolId van zijn profiel moet gelijk zijn aan het schoolId van het document, en de school moet actief zijn.
2. **Schrijven kan het schoolId nooit veranderen** (`schoolBlijftGelijk`).
3. **Rollen**: leerling < leerkracht < verantwoordelijke < superbeheerder. De superbeheerder bestaat enkel via de collectie `superbeheerders` (alleen via de console te vullen) en leest enkel scholen en beheerdersprofielen, nooit de gegevens van een school.
4. **Leerlingen** lezen enkel boeken, de sterren, goedgekeurde reacties en hun eigen uitleningen, reservaties, reacties en profiel. Ze schrijven enkel hun eigen reservaties (alleen als het boek uitgeleend is), sterren, reacties en een “terugmelding”.
5. **Geheimen en notities** (`leerlingGeheimen`, `boekNotities`, `exemplaren`) zijn enkel voor personeel.

## Gevonden en aangepast in fase 4
- Een school kon zichzelf niet uitschakelen of opnieuw inschakelen: de velden `actief` en `aangemaakt` zijn nu beschermd.
- De leesregel voor het eigen leerlingprofiel controleerde de school niet: dat is nu wel zo.
- Uitgeschakelde scholen hebben nergens nog toegang.
- Superbeheerder-rechten staan in aparte regels, zodat een fout in een andere voorwaarde ze niet beïnvloedt.

## Bewust aanvaard
- Een leerkracht kan elk leerlingprofiel van de eigen school aanpassen (hij moet leerlingen kunnen beheren).
- Een leerling kan in principe een beoordeling schrijven voor elk boek van de eigen school; of hij het boek leende wordt enkel in de app gecontroleerd.
- Personeel kan uitleentellers rechtstreeks wijzigen (nodig voor handmatig beheer).
