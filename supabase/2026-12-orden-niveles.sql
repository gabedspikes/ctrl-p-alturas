-- ════════════════════════════════════════════════════════════════
-- Orden de los niveles por edad (course_levels.orden)
-- Ejecutar en Supabase → SQL Editor del proyecto Control.
--
-- Agrega la columna `orden` (1 = Pre-Kinder … 14 = Cuarto Medio). La app
-- ordena los cursos por esta columna, en vez de alfabéticamente.
-- No cambia los id: los cursos siguen apuntando a su nivel igual que antes.
--
-- El paso 2 rellena `orden` reconociendo el nombre de cada nivel
-- ("Pre-Kinder", "Kinder", "Primero Básico", "1° Básico", "I Medio"…).
-- Solo completa los niveles que aún no tienen orden, así que se puede
-- ejecutar más de una vez y no pisa valores puestos a mano.
-- ════════════════════════════════════════════════════════════════

-- 1. Columna nueva
alter table public.course_levels add column if not exists orden smallint;

-- 2. Rellenar según el nombre
with niveles as (
  select id,
         -- minúsculas y sin tildes
         translate(lower(name), 'áéíóúü', 'aeiouu') as n
  from public.course_levels
  where orden is null
),
numerados as (
  select id, n,
    case
      when n ~ 'pre.?kinder|\mnt1\M' then 1
      when n ~ 'kinder|\mnt2\M'      then 2
      when n ~ 'basic' then 2 + coalesce(
        nullif(substring(n from '\m([1-8])'), '')::int,
        case
          when n ~ 'primer'  then 1  when n ~ 'segund' then 2
          when n ~ 'tercer'  then 3  when n ~ 'cuart'  then 4
          when n ~ 'quint'   then 5  when n ~ 'sext'   then 6
          when n ~ 'septim|setim' then 7 when n ~ 'octav' then 8
        end)
      when n ~ 'medi' then 10 + coalesce(
        nullif(substring(n from '\m([1-4])'), '')::int,
        case
          when n ~ 'primer' then 1  when n ~ 'segund' then 2
          when n ~ 'tercer' then 3  when n ~ 'cuart'  then 4
          when n ~ '\miv\M'  then 4  when n ~ '\miii\M' then 3
          when n ~ '\mii\M'  then 2  when n ~ '\mi\M'   then 1
        end)
    end as orden
  from niveles
)
update public.course_levels cl
set orden = numerados.orden
from numerados
where cl.id = numerados.id and numerados.orden is not null;

-- 3. Revisar el resultado: deberían quedar 1 a 14 en orden de edad.
--    Si algún nivel quedó con orden vacío (nombre no reconocido), ponlo a mano:
--      update public.course_levels set orden = 7 where name = 'Quinto Básico';
select id, name, orden
from public.course_levels
order by orden nulls first, name;
