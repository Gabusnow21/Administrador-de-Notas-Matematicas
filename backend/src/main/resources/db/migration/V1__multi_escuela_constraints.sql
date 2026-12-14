-- Etapa 4 multi-escuela: constraints que Hibernate (ddl-auto=update) no migra.
--
-- La migración es defensiva: si las tablas aún no existen (base de datos nueva)
-- no hace nada y Hibernate las crea luego con las constraints definitivas.

-- 1. El rol SUPER_ADMIN debe estar permitido en el CHECK de _usuario.
DO $$
DECLARE c record;
BEGIN
    IF to_regclass('_usuario') IS NULL THEN
        RETURN;
    END IF;

    -- La columna puede no existir si la BD nunca arrancó con la etapa 1.
    ALTER TABLE _usuario ADD COLUMN IF NOT EXISTS escuela_id BIGINT;

    FOR c IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = '_usuario'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%role%'
    LOOP
        EXECUTE format('ALTER TABLE _usuario DROP CONSTRAINT %I', c.conname);
    END LOOP;

    ALTER TABLE _usuario ADD CONSTRAINT _usuario_role_check
        CHECK (role IN ('SUPER_ADMIN', 'ADMIN', 'USER', 'ESTUDIANTE', 'INVITADO'));
END $$;

-- 2. grado: (nivel, seccion) -> (nivel, seccion, escuela_id)
DO $$
DECLARE c record;
BEGIN
    IF to_regclass('grado') IS NULL THEN
        RETURN;
    END IF;

    ALTER TABLE grado ADD COLUMN IF NOT EXISTS escuela_id BIGINT;

    FOR c IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'grado'::regclass
          AND contype = 'u'
          AND (
              SELECT array_agg(attname::text ORDER BY attname::text)
              FROM pg_attribute
              WHERE attrelid = 'grado'::regclass AND attnum = ANY(conkey)
          ) = ARRAY['nivel', 'seccion']
    LOOP
        EXECUTE format('ALTER TABLE grado DROP CONSTRAINT %I', c.conname);
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'grado'::regclass
          AND contype = 'u'
          AND (
              SELECT array_agg(attname::text ORDER BY attname::text)
              FROM pg_attribute
              WHERE attrelid = 'grado'::regclass AND attnum = ANY(conkey)
          ) = ARRAY['escuela_id', 'nivel', 'seccion']
    ) THEN
        ALTER TABLE grado
            ADD CONSTRAINT uk_grado_nivel_seccion_escuela
            UNIQUE (nivel, seccion, escuela_id);
    END IF;
END $$;

-- 3. trimestre: (nombre, anio_escolar) -> (nombre, anio_escolar, escuela_id)
DO $$
DECLARE c record;
BEGIN
    IF to_regclass('trimestre') IS NULL THEN
        RETURN;
    END IF;

    ALTER TABLE trimestre ADD COLUMN IF NOT EXISTS escuela_id BIGINT;

    FOR c IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'trimestre'::regclass
          AND contype = 'u'
          AND (
              SELECT array_agg(attname::text ORDER BY attname::text)
              FROM pg_attribute
              WHERE attrelid = 'trimestre'::regclass AND attnum = ANY(conkey)
          ) = ARRAY['anio_escolar', 'nombre']
    LOOP
        EXECUTE format('ALTER TABLE trimestre DROP CONSTRAINT %I', c.conname);
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'trimestre'::regclass
          AND contype = 'u'
          AND (
              SELECT array_agg(attname::text ORDER BY attname::text)
              FROM pg_attribute
              WHERE attrelid = 'trimestre'::regclass AND attnum = ANY(conkey)
          ) = ARRAY['anio_escolar', 'escuela_id', 'nombre']
    ) THEN
        ALTER TABLE trimestre
            ADD CONSTRAINT uk_trimestre_nombre_anio_escuela
            UNIQUE (nombre, anio_escolar, escuela_id);
    END IF;
END $$;

-- 4. estudiante: la columna de escuela debe existir antes de que Hibernate
--    aplique sus relaciones/FK (no cambia su unique de NIE global).
DO $$
BEGIN
    IF to_regclass('estudiante') IS NOT NULL THEN
        ALTER TABLE estudiante ADD COLUMN IF NOT EXISTS escuela_id BIGINT;
    END IF;
END $$;

-- Nota: estudiante.codigo_progreso se mantiene único a nivel global porque
-- representa el NIE nacional del estudiante.
