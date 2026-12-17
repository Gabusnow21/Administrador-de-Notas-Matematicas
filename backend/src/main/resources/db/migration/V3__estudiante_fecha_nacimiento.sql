-- Segundo factor del flujo público de boletas: fecha de nacimiento opcional.
-- Nullable a propósito: los estudiantes existentes quedan con NULL y la
-- verificación pública usa los apellidos como respaldo hasta que un docente
-- cargue la fecha desde el formulario de edición.

DO $$
BEGIN
    IF to_regclass('estudiante') IS NULL THEN
        RETURN;
    END IF;

    ALTER TABLE estudiante ADD COLUMN IF NOT EXISTS fecha_nacimiento DATE;
END $$;
