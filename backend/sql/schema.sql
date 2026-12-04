-- Estructura de la base de datos (avance: usuarios y proyectos)
CREATE TABLE IF NOT EXISTS users (
    id            SERIAL PRIMARY KEY,
    username      VARCHAR(50)  NOT NULL UNIQUE,
    full_name     VARCHAR(120) NOT NULL,
    email         VARCHAR(120) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role          VARCHAR(20)  NOT NULL DEFAULT 'usuario' CHECK (role IN ('admin', 'usuario')),
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMP    NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(150) NOT NULL,
    description TEXT         NOT NULL,
    start_date  DATE         NOT NULL,
    end_date    DATE         NOT NULL,
    status      VARCHAR(20)  NOT NULL DEFAULT 'Activo' CHECK (status IN ('Activo', 'Finalizado')),
    created_by  INTEGER REFERENCES users(id),
    created_at  TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMP    NOT NULL DEFAULT NOW(),
    CHECK (end_date >= start_date)
);

-- Refresh tokens: se guarda solo el hash. Se revocan al usarse (rotación), al cerrar sesión,
-- al cambiar la contraseña o al desactivar el usuario.
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id         SERIAL PRIMARY KEY,
    user_id    INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP   NOT NULL,
    revoked_at TIMESTAMP,
    created_at TIMESTAMP   NOT NULL DEFAULT NOW()
);

-- Integrantes de cada proyecto (un usuario aparece una sola vez por proyecto)
CREATE TABLE IF NOT EXISTS project_members (
    project_id INTEGER   NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id    INTEGER   NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    added_at   TIMESTAMP NOT NULL DEFAULT NOW(),
    PRIMARY KEY (project_id, user_id)
);

-- Tareas de un proyecto. Toda tarea tiene responsable, que debe ser integrante del proyecto (se valida en la API).
-- created_at y updated_at registran la creación y la última modificación (regla 7).
CREATE TABLE IF NOT EXISTS tasks (
    id          SERIAL PRIMARY KEY,
    project_id  INTEGER      NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title       VARCHAR(150) NOT NULL,
    description TEXT         NOT NULL DEFAULT '',
    assignee_id INTEGER      NOT NULL REFERENCES users(id),
    status      VARCHAR(20)  NOT NULL DEFAULT 'Pendiente'
                CHECK (status IN ('Pendiente', 'En proceso', 'En revisión', 'Finalizada')),
    progress    INTEGER      NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
    due_date    DATE,
    created_at  TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMP    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks(assignee_id);

-- Los proyectos creados antes de este módulo quedan con su creador como integrante
INSERT INTO project_members (project_id, user_id)
SELECT id, created_by FROM projects WHERE created_by IS NOT NULL
ON CONFLICT DO NOTHING;
