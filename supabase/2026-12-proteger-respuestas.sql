-- ════════════════════════════════════════════════════════════════
-- Proteger las respuestas al borrar preguntas
-- Ejecutar en Supabase → SQL Editor del proyecto Control.
--
-- Problema: responses.slide_id tiene ON DELETE CASCADE. Si un profesor
-- borraba una pregunta en el editor, también se borraban sin aviso las
-- respuestas que los alumnos ya habían dado, aunque la sesión aún no se
-- archivara en Plickers.
--
-- Con este trigger, antes de borrar una pregunta:
--   · Si tiene respuestas de una sesión SIN ARCHIVAR (activa, pausada o
--     finalizada que el pipeline aún no copia), el borrado se bloquea y el
--     editor muestra el motivo. No se guarda nada de ese cambio.
--   · Si alguna sesión sin archivar está detenida en esa pregunta, también
--     se bloquea (al retomarla no tendría dónde seguir).
--   · Si sus sesiones ya están archivadas, se borra como antes: esas
--     respuestas ya están copiadas en Plickers.
--   · Borrar el Slides completo sigue funcionando igual (la app ya pide
--     confirmación y avisa si tiene sesiones sin archivar).
--
-- Se puede ejecutar más de una vez.
-- ════════════════════════════════════════════════════════════════

create or replace function public.slides_protect_responses()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_resp   int;
  v_cursos text;
begin
  -- Borrado del Slides completo: cuando llega aquí en cascada, el Slides ya
  -- no existe. Se permite (el profesor lo confirmó en la app).
  if not exists (select 1 from public.presentations where id = old.presentation_id) then
    return old;
  end if;

  -- ¿Respuestas de sesiones que todavía no se archivan?
  select count(*), string_agg(distinct coalesce(c.name, 'un curso'), ', ')
    into v_resp, v_cursos
    from public.responses r
    join public.sessions s on s.id = r.session_id
    left join public.courses c on c.id = s.course_id
   where r.slide_id = old.id
     and s.archived_at is null;

  if v_resp > 0 then
    raise exception 'La pregunta % tiene % respuesta(s) de % en una sesión que aún no se archiva. No se puede borrar todavía: si quieres una versión sin esa pregunta, usa "Copiar" en Slides.',
      old.slide_order + 1, v_resp, v_cursos
      using errcode = 'foreign_key_violation',
            hint    = 'slides_protect_responses';
  end if;

  -- ¿Una sesión sin archivar está detenida en esta pregunta?
  select string_agg(distinct coalesce(c.name, 'un curso'), ', ')
    into v_cursos
    from public.sessions s
    left join public.courses c on c.id = s.course_id
   where s.current_slide_id = old.id
     and s.archived_at is null;

  if v_cursos is not null then
    raise exception 'La pregunta % es donde quedó una sesión de % que aún no se archiva. No se puede borrar todavía: si quieres una versión sin esa pregunta, usa "Copiar" en Slides.',
      old.slide_order + 1, v_cursos
      using errcode = 'foreign_key_violation',
            hint    = 'slides_protect_responses';
  end if;

  -- Sesiones ya archivadas que quedaron detenidas en esta pregunta: se suelta
  -- la referencia (si no, la llave foránea impediría borrarla para siempre).
  update public.sessions
     set current_slide_id = null
   where current_slide_id = old.id
     and archived_at is not null;

  return old;
end $$;

drop trigger if exists trg_slides_protect_responses on public.slides;
create trigger trg_slides_protect_responses
  before delete on public.slides
  for each row execute function public.slides_protect_responses();

-- Comprobación: debería aparecer el trigger nuevo
select tgname, pg_get_triggerdef(oid)
  from pg_trigger
 where tgrelid = 'public.slides'::regclass and not tgisinternal;
