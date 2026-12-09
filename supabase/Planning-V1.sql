-- Planning V1: voer dit één keer uit in de SQL Editor van het Postplanner-project.
-- 1. Voegt de kolom 'briefing' toe, waarin de planningspagina doel, eigenaar,
--    doelgroep, kernboodschap, deadline en de lijst 'Wat is er nodig?' bewaart.
-- 2. Verwijdert de documenten van de oude Ideeën-pagina (afgesproken op 2026-12-09:
--    die staan elders opgeslagen). Posts zelf worden niet aangeraakt.
begin;

alter table public.linkedin_posts
  add column if not exists briefing jsonb;

delete from public.linkedin_posts
where type = '__idea_document__';

commit;

-- Laat de API de nieuwe kolom direct zien.
notify pgrst, 'reload schema';
