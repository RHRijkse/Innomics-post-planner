# Planning V1

De pagina **Ideeën** is vervangen door **Planning**: een teambord met briefingkaarten.
De kalender heet in de navigatie nu **Kalender**.

## Wat je ziet
- Vier kolommen: Idee, Concept, Klaar en Geplaatst (laatste 30 dagen, of alles met het vinkje).
- Elke kaart toont het doel, de publicatiedatum, de kernboodschap, de lijst *Wat is er nodig?* met voortgang, de eigenaar en de reviewdeadline. Een verlopen deadline wordt rood.
- Bovenaan staan tellers: hoeveel posts in de pijplijn, open taken, verlopen deadlines, en posts zonder eigenaar of doel.
- Sleep een kaart naar een andere kolom om de status te wijzigen. Vink taken direct op de kaart af.
- Filter op eigenaar of doel, of zoek op tekst.

## Briefing in de post-editor
Onder de bestaande velden staat *Briefing voor het team*: doel, eigenaar, klaar voor review op, doelgroep, kernboodschap en wat er nodig is (met snelknoppen voor veelvoorkomende taken).

## Eenmalige stap in Supabase
Voer `supabase/Planning-V1.sql` één keer uit in de SQL Editor. Dit:
1. voegt de kolom `briefing` toe, zodat het hele team dezelfde briefing ziet;
2. verwijdert de documenten van de oude Ideeën-pagina (afgesproken op 9 december 2026).

Zolang dat nog niet is gedaan werkt de app gewoon, maar wordt de briefing alleen in je eigen browser bewaard.
Foto's die bij oude ideeën hoorden blijven in de opslag staan; die kunnen mee in een latere opruimronde.
