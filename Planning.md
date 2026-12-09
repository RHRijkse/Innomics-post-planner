# Planning

De pagina **Planning** is een mindmap van projecten. Elk project is een tak vanuit het midden,
met eigen subtakken (onderwerpen). Klik op een project om de werkplek te openen.

## Mindmap
- Sleep projecten om ze te ordenen; sleep de achtergrond om te schuiven, scroll of gebruik + / − om te zoomen, ⤢ zet alles in beeld.
- Subtakken waaieren uit in de mindmap; hoe meer onder een tak hangt, hoe groter de tak en hoe dikker de lijn. Kies bovenaan of je takken Uit, alleen Hoofdtakken of Alles wilt zien.
- Filter op status: Idee, Actief, On hold, Afgerond.
- Rechts staat een overzicht: aantal actieve projecten, open taken, postideeën en de mijlpalen van de komende drie weken.
- Een nieuw project kan vanuit een sjabloon (Campagne, Event, Klantcase, Werving, Thought leadership) met kant-en-klare takken, taken en mijlpalen.

## Werkplek per project
- Naam, icoon, kleur, status, start- en einddatum en voortgang.
- Waarom dit project en voor wie.
- Takken in de mindmap. Klik op een tak (in de werkplek of direct in de mindmap) voor een eigen pagina met informatie en subtakken, zo diep als je wilt. Onderaan elke tak staat een overzicht van alle onderliggende takken en wat erin staat.
- Mijlpalen op een tijdlijn (verlopen in rood).
- Takenbord: Te doen, Bezig, Klaar (slepen of pijltjes). Klap een taak uit om de naam aan te passen en een omschrijving toe te voegen.
- Postideeën als memobriefjes, met **Inplannen** om er direct een post in de kalender van te maken.
- Links en materiaal, notities, en optioneel gekoppelde posts uit de kalender.
- Een project heeft een eigen link (`#project=…`) die je kunt delen.

## Opslag
Projecten staan als rijen met type `__planning_project__` in de tabel `linkedin_posts`, met alle gegevens in de kolom `attachment`.
Er is geen extra SQL nodig. Oude documenten van de vroegere Ideeën-pagina kun je weggooien met:

```sql
delete from public.linkedin_posts where type = '__idea_document__';
```
