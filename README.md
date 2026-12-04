# Sistema de gestión de proyectos y tareas

Prueba técnica: FastAPI + React + PostgreSQL.

**Incluye:** autenticación (JWT de corta duración y refresh token en cookie `httpOnly`), usuarios, proyectos, integrantes por proyecto, tareas con responsable, estado y porcentaje de avance, la regla que impide finalizar un proyecto con tareas abiertas y un panel con indicadores y gráficos de avance. Toda la app corre con Docker.

## Cumplimiento del enunciado

| Requisito | Dónde está |
|---|---|
| Autenticación con usuario y contraseña (JWT) | `routers/auth.py`, pantalla de login |
| Usuarios: registrar, editar, consultar | `routers/users.py`, Usuarios |
| Proyectos: crear, modificar, consultar, listar | `routers/projects.py`, Proyectos (búsqueda y filtro por estado) |
| Integrantes: agregar y consultar | `/api/projects/{id}/members`, sección Integrantes del proyecto |
| Tareas: crear, asignar responsable, actualizar | `routers/tasks.py`, Nueva tarea / Editar tarea |
| Seguimiento: estados y porcentaje de avance | Campos Estado y Avance (%) de la tarea |
| Reglas 1–7 | Ver "Reglas de negocio" más abajo |
| Dashboard con indicadores y gráficos | Panel (`/api/dashboard`) |
| Swagger/OpenAPI | http://localhost:8000/docs |
| Script SQL | `backend/sql/schema.sql` (users, projects, project_members, tasks, refresh_tokens) |
| `.env.example` sin credenciales reales | `.env.example`, `backend/.env.example`, `frontend/.env.example` |
| Pruebas de flujos y reglas | `backend/tests/test_api.py` (21 pruebas) |
| Capturas de pantalla | `docs/capturas/` (ver "Evidencias") |

### Guion para las pruebas funcionales

1. **Crear un proyecto y agregar al menos dos integrantes:** Proyectos → Crear proyecto. Quien lo crea queda como integrante; en el detalle, "Agregar integrante" suma a otro usuario activo.
2. **Crear tareas y asignarlas a responsables:** en el detalle del proyecto, Nueva tarea. El responsable se elige entre los integrantes y es obligatorio.
3. **Cambiar estado y porcentaje de avance:** el responsable lo hace desde su Panel, en "Mis próximas entregas": mueve el avance o cambia el estado y pulsa Guardar. También desde el detalle del proyecto con Actualizar en la fila de la tarea. Al pasar a "Finalizada" queda en 100 %. La pantalla muestra cuándo se creó y se modificó.
4. **Filtros en el listado de tareas:** en el detalle, buscar por título, filtrar por responsable y por estado (botones con el conteo de cada estado).
5. **Intentar finalizar un proyecto con tareas sin completar:** Editar proyecto → Estado "Finalizado" → Guardar. La API responde 409 y la pantalla muestra "No se puede finalizar: el proyecto tiene N tarea(s) sin completar".

## Evidencias

| | |
|---|---|
| ![Login](docs/capturas/01-login.jpg) Login | ![Panel](docs/capturas/02-panel.jpg) Panel con indicadores y gráficos |
| ![Proyectos](docs/capturas/03-proyectos.jpg) Listado de proyectos: plazos, integrantes y avance con color por ritmo | ![Detalle](docs/capturas/04-detalle-proyecto-tareas.jpg) Detalle: tareas e integrantes |
| ![Filtros](docs/capturas/05-filtros-tareas.jpg) Tareas filtradas por responsable y estado | ![Editar tarea](docs/capturas/06-editar-tarea.jpg) Editar tarea: estado, avance y fechas |
| ![Regla 6](docs/capturas/07-regla6-no-finaliza.jpg) Regla 6: no se puede finalizar | ![Móvil](docs/capturas/08-movil-panel.jpg) Vista en móvil (375 px): proyectos, actualización rápida del avance y confirmación al 100 % |
| ![Swagger](docs/capturas/09-swagger.jpg) Swagger | ![Mi panel](docs/capturas/10-panel-usuario.jpg) Panel de un usuario normal |

## Arranque con Docker (recomendado)

Solo necesitas Docker con Docker Compose.

```bash
cd ~/Lander/Cosillas/teorico
cp .env.example .env              # y cambia JWT_SECRET y ADMIN_PASSWORD
docker compose up --build -d
```

Abre http://localhost:8080 e ingresa con `ADMIN_USERNAME` y `ADMIN_PASSWORD` del `.env`.

| Contenedor | Qué hace | Puerto en tu máquina |
|---|---|---|
| `frontend` | Nginx sirve la app de React ya compilada y reenvía `/api` al backend | **8080** (`APP_PORT`) |
| `backend` | FastAPI con uvicorn | **8000** (Swagger en http://localhost:8000/docs) |
| `db` | PostgreSQL 16; crea las tablas la primera vez con `backend/sql/schema.sql` | **5432** |

Todo corre en local: el navegador solo habla con `localhost:8080` y Nginx pasa las llamadas `/api` al contenedor del backend por la red interna de Docker. No hace falta configurar DNS, dominios ni CORS.

```bash
docker compose logs -f backend    # ver lo que pasa en la API
docker compose stop               # apagar (conserva los datos)
docker compose down -v            # apagar y BORRAR la base de datos
```

> **Si ya tenías la base de una entrega anterior**, el volumen conserva las tablas viejas y el script de esquema no vuelve a correr solo. Aplícalo una vez (solo crea lo que falta y agrega a cada creador como integrante de sus proyectos):
> `docker compose exec -T db psql -U sae -d gestion_proyectos -f - < backend/sql/schema.sql`

`docker compose up` se niega a arrancar si faltan `JWT_SECRET` o `ADMIN_PASSWORD` en el `.env`, para no levantar la app con una clave por defecto.

## Arranque para desarrollo (sin Docker para backend y frontend)

Útil para editar código con recarga automática.

### Requisitos

- Python 3.11 o superior
- Node.js 20 o superior
- Docker solo para PostgreSQL (`docker compose up -d db`). Si ya tienes PostgreSQL instalado puedes usarlo.

Abre tres terminales en la carpeta del proyecto (`~/Lander/Cosillas/teorico`) y ejecuta una sección en cada una.

### Puertos

| Servicio | Puerto | URL | Dónde se configura |
|---|---|---|---|
| PostgreSQL (Docker) | **5432** | `localhost:5432` | `docker-compose.yml` (`ports`) y `DATABASE_URL` en `backend/.env` |
| Backend (FastAPI) | **8000** | http://localhost:8000 | Por defecto de `uvicorn`; el proxy de `frontend/vite.config.js` apunta aquí |
| Swagger (documentación API) | **8000** | http://localhost:8000/docs | Lo publica FastAPI |
| Frontend (React + Vite) | **5173** | http://localhost:5173 | Por defecto de Vite; debe coincidir con `CORS_ORIGINS` en `backend/.env` |

Comprueba que los tres están libres antes de arrancar:

```bash
ss -ltnp | grep -E ':(5432|8000|5173) '   # si no sale nada, están libres
```

Si cambias un puerto, cambia también el lugar que lo referencia (columna "Dónde se configura"). Si no, el frontend no encuentra la API o la API rechaza al frontend por CORS.

### 1. Base de datos (PostgreSQL con Docker)

```bash
cd ~/Lander/Cosillas/teorico
docker compose up -d db
```

- PostgreSQL queda en el puerto **5432**, base `gestion_proyectos`, usuario `sae`.
- Las tablas se crean solas la primera vez con `backend/sql/schema.sql`.
- Comprueba que está arriba con `docker ps` (debe aparecer `teorico-db-1`).

La contraseña por defecto es solo para desarrollo. Para cambiarla, define `POSTGRES_PASSWORD` antes de levantar el contenedor y usa la misma en `DATABASE_URL`.

> El script de esquema solo corre la primera vez que se crea el contenedor. Si ya tenías la base de una versión anterior, aplícalo de nuevo (solo crea las tablas que falten):
> `docker compose exec -T db psql -U sae -d gestion_proyectos -f - < backend/sql/schema.sql`

> Si usas tu propio PostgreSQL: crea la base y ejecuta `psql -d gestion_proyectos -f backend/sql/schema.sql`.

### 2. Backend (FastAPI)

```bash
cd ~/Lander/Cosillas/teorico/backend
source .venv/bin/activate        # En Windows: .venv\Scripts\activate
uvicorn app.main:app --reload
```

El entorno virtual ya está creado en `backend/.venv`. Solo la primera vez (o si cambian las dependencias):

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env             # y edita los valores
```

- API en http://localhost:8000
- Documentación Swagger en http://localhost:8000/docs

Al arrancar por primera vez se crea un usuario administrador con `ADMIN_USERNAME` y `ADMIN_PASSWORD` del archivo `.env` (solo si la tabla `users` está vacía).

**Problemas típicos**

| Error | Causa y solución |
|---|---|
| `uvicorn: command not found` | El venv no está activado. Ejecuta `source .venv/bin/activate` o usa directamente `.venv/bin/uvicorn app.main:app --reload`. |
| `[Errno 98] Address already in use` | Ya hay un backend en el puerto 8000. Ciérralo con `pkill -f "uvicorn app.main"`. Si prefieres otro puerto (`uvicorn app.main:app --reload --port 8001`), cambia también el proxy en `frontend/vite.config.js` a `http://localhost:8001`. |
| `connection refused` a PostgreSQL | La base no está levantada: `docker compose up -d`. Si el 5432 ya lo usa otro PostgreSQL, cambia en `docker-compose.yml` a `"5433:5432"` y en `DATABASE_URL` el puerto a `5433`. |

### 3. Frontend (React)

```bash
cd ~/Lander/Cosillas/teorico/frontend
npm install                      # solo la primera vez o si cambian dependencias
npm run dev
```

Abre http://localhost:5173 e ingresa con el usuario administrador.
En desarrollo Vite reenvía las llamadas `/api` al backend en el puerto 8000.

> Si el 5173 está ocupado, Vite usa el siguiente libre (5174) y lo muestra en la terminal. Abre esa dirección. Si vas a llamar a la API directo desde ese origen, agrégalo en `CORS_ORIGINS`.

### Apagar todo

```bash
# Backend: Ctrl+C en su terminal, o
pkill -f "uvicorn app.main"

# Frontend: Ctrl+C en su terminal, o
pkill -f "node.*vite"

# Base de datos
docker compose stop              # conserva los datos
# docker compose down            # ademas elimina el contenedor (el volumen de datos se conserva)
```

### Arranque rápido (copiar y pegar)

```bash
# Terminal 1 - base de datos
cd ~/Lander/Cosillas/teorico && docker compose up -d db

# Terminal 2 - backend
cd ~/Lander/Cosillas/teorico/backend && source .venv/bin/activate && uvicorn app.main:app --reload

# Terminal 3 - frontend
cd ~/Lander/Cosillas/teorico/frontend && npm run dev
```

## Pruebas

```bash
cd backend
source .venv/bin/activate
pytest
```

Con Docker: `docker compose exec backend pytest -p no:cacheprovider`

Las pruebas usan SQLite en memoria, así que no necesitan que PostgreSQL esté corriendo.

## Variables de entorno

Con Docker se usa el `.env` de la raíz (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `JWT_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `APP_PORT`); `docker-compose.yml` arma con ellas las variables del backend. En desarrollo se usa `backend/.env`:

| Archivo | Variable | Para qué sirve |
|---|---|---|
| backend/.env | `DATABASE_URL` | Conexión a PostgreSQL |
| backend/.env | `JWT_SECRET` | Clave para firmar los tokens (usa una larga y aleatoria) |
| backend/.env | `JWT_EXPIRE_MINUTES` | Duración del token de acceso, en minutos (por defecto 15) |
| backend/.env | `REFRESH_TOKEN_DAYS` | Duración del refresh token, en días (por defecto 7). Es lo que dura la sesión sin volver a ingresar |
| backend/.env | `COOKIE_SECURE` | `true` cuando la app corre con HTTPS, para que la cookie solo viaje cifrada |
| backend/.env | `CORS_ORIGINS` | Direcciones del frontend que pueden llamar a la API, separadas por coma |
| backend/.env | `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Administrador inicial |
| frontend/.env | `VITE_API_URL` | URL base de la API |

## Estructura

```
backend/
  app/
    main.py          arranque de la app y admin inicial
    config.py        lectura de variables de entorno
    database.py      conexión con SQLAlchemy
    models.py        tablas (users, projects, project_members, tasks, refresh_tokens)
    schemas.py       validaciones con Pydantic
    services.py      reglas de negocio (regla 6, responsable integrante, avance)
    auth.py          contraseñas (bcrypt), JWT, refresh tokens y permisos
    routers/         endpoints por módulo (auth, users, projects, tasks, dashboard)
  sql/schema.sql     script de la base de datos
  tests/             pruebas con pytest
  Dockerfile
frontend/
  src/
    api.js           cliente Axios: token en memoria y renovación automática
    auth.jsx         sesión del usuario
    components/      layout, estados, barra de avance y etiqueta de estado
    pages/           login, panel, usuarios, proyectos y tareas
  nginx.conf         sirve la app y reenvía /api al backend (Docker)
  Dockerfile
docker-compose.yml   db + backend + frontend
.env.example         variables para Docker
```

## Roles

- **admin**: registra usuarios y puede editar a cualquiera (incluido rol y estado). Es el único que ve, en el listado de usuarios, el estado de cada uno y su carga de trabajo (en cuántos proyectos está y cuántas tareas abiertas tiene).
- **usuario**: consulta usuarios y edita solo su propia cuenta. Puede crear proyectos (queda como integrante) y modifica los proyectos de los que es integrante: datos, integrantes y tareas. Los demás proyectos los ve en modo consulta (la API responde `403` si intenta cambiarlos).

## Endpoints principales

| Método | Ruta | Descripción |
|---|---|---|
| POST | /api/auth/login | Iniciar sesión: devuelve el token de acceso y deja el refresh token en una cookie |
| POST | /api/auth/refresh | Entrega un token de acceso nuevo usando la cookie (y rota la cookie) |
| POST | /api/auth/logout | Revoca el refresh token y borra la cookie |
| GET | /api/auth/me | Usuario de la sesión |
| GET | /api/users?q= | Listar y buscar usuarios (`project_count` y `open_task_count` solo para admin) |
| GET | /api/users/{id} | Consultar un usuario |
| POST | /api/users | Registrar usuario (solo admin) |
| PUT | /api/users/{id} | Editar usuario |
| GET | /api/projects?q=&status_filter= | Listar proyectos con búsqueda y filtro |
| GET | /api/projects/{id} | Consultar un proyecto |
| POST | /api/projects | Crear proyecto |
| PUT | /api/projects/{id} | Modificar proyecto (409 si se intenta finalizar con tareas abiertas) |
| DELETE | /api/projects/{id} | Borrar proyecto con sus tareas |
| GET | /api/projects/{id}/members | Integrantes del proyecto |
| POST | /api/projects/{id}/members | Agregar integrante `{ "user_id": 3 }` |
| DELETE | /api/projects/{id}/members/{user_id} | Quitar integrante (409 si tiene tareas abiertas) |
| GET | /api/projects/{id}/tasks?q=&status_filter=&assignee_id= | Tareas del proyecto con búsqueda y filtros |
| POST | /api/projects/{id}/tasks | Crear tarea |
| GET | /api/tasks/{id} | Consultar tarea |
| PUT | /api/tasks/{id} | Editar tarea (estado, avance, responsable…) |
| DELETE | /api/tasks/{id} | Borrar tarea |
| GET | /api/dashboard | Indicadores del panel: generales para el admin, personales (sus proyectos y tareas) para los demás |

## Modelo de datos

```
users                               projects
-----------------------------       -----------------------------
id            SERIAL PK             id           SERIAL PK
username      VARCHAR(50) UNIQUE    name         VARCHAR(150)
full_name     VARCHAR(120)          description  TEXT
email         VARCHAR(120) UNIQUE   start_date   DATE
password_hash VARCHAR(255)          end_date     DATE  (>= start_date)
role          admin | usuario       status       Activo | Finalizado
is_active     BOOLEAN               created_by   FK -> users.id
created_at    TIMESTAMP             created_at   TIMESTAMP
updated_at    TIMESTAMP             updated_at   TIMESTAMP

refresh_tokens
-----------------------------
id            SERIAL PK
user_id       FK -> users.id
token_hash    VARCHAR(64) UNIQUE    (SHA-256, nunca el token real)
expires_at    TIMESTAMP
revoked_at    TIMESTAMP NULL        (con fecha = ya no sirve)
created_at    TIMESTAMP
```

```
project_members                     tasks
-----------------------------       -----------------------------
project_id  FK -> projects  ┐ PK    id           SERIAL PK
user_id     FK -> users     ┘       project_id   FK -> projects (CASCADE)
added_at    TIMESTAMP               title        VARCHAR(150)
                                    description  TEXT
                                    assignee_id  FK -> users  (obligatorio)
                                    status       Pendiente | En proceso | En revisión | Finalizada
                                    progress     INTEGER 0..100
                                    due_date     DATE NULL
                                    created_at, updated_at
```

## Reglas de negocio

| Regla | Dónde se aplica | Respuesta |
|---|---|---|
| Proyecto con nombre, descripción, fecha de inicio y de fin; fin no anterior a inicio (regla 1) | `ProjectCreate` (Pydantic), formulario y `CHECK` en la base | 422 |
| Un proyecto tiene varios integrantes (regla 2) | tabla `project_members` con clave `(project_id, user_id)` | 409 si se repite |
| Toda tarea pertenece a un proyecto (regla 3) | `tasks.project_id NOT NULL`, la ruta crea la tarea dentro del proyecto | 404 si no existe |
| Toda tarea tiene responsable (regla 3) | `TaskCreate` (Pydantic) y `NOT NULL` en la base | 422 |
| Estados de tarea: Pendiente, En proceso, En revisión, Finalizada (regla 4) | `TaskStatus` (Pydantic) y `CHECK` en la base | 422 |
| Avance entre 0 y 100 (regla 5) | `Field(ge=0, le=100)`, formulario y `CHECK` en la base | 422 |
| Fechas de creación y modificación de tareas (regla 7) | `created_at` y `updated_at` (se actualiza en cada cambio); se muestran al editar | — |
| Un proyecto no se finaliza si tiene tareas Pendientes, En proceso o En revisión (regla 6) | `services.check_can_finish` | 409 con cuántas faltan |
| Un proyecto finalizado no admite tareas nuevas ni reabrir las suyas | `services.validate_task` | 409 |
| El responsable de una tarea debe ser integrante del proyecto | `services.validate_task` | 422 |
| La fecha límite de una tarea está dentro de las fechas del proyecto | `services.validate_task` y el formulario | 422 |
| Una tarea finalizada queda al 100 % | `services.normalize_progress` y el formulario | — |
| Solo los integrantes del proyecto o un administrador lo modifican (datos, integrantes y tareas); el resto lo consulta en modo lectura y no ve los botones de edición | `services.ensure_can_manage`; la API envía `can_edit` en cada proyecto | 403 |
| No se quita a un integrante con tareas abiertas | `services.check_member_can_leave` | 409 |
| Quien crea un proyecto queda como su primer integrante | `create_project` | — |

**Avance de un proyecto:** promedio del porcentaje de sus tareas (0 si no tiene). El panel muestra además el promedio de todas las tareas, cuántas están vencidas (fecha límite pasada y sin completar) y la distribución por estado.

## Justificación de tecnologías

| Tecnología | Por qué la elegí |
|---|---|
| **Python + FastAPI** | Obligatoria en la prueba. Además valida los datos con Pydantic de forma automática, genera Swagger sin configuración extra y la inyección de dependencias (`Depends`) hace simple proteger rutas con el token. |
| **SQLAlchemy 2.0** | La prueba permitía SQLAlchemy o SQLModel. Elegí SQLAlchemy porque es el ORM más usado en Python, tiene mucha documentación y mantiene separados los modelos de base de datos (`models.py`) de los esquemas de la API (`schemas.py`), así nunca se devuelve por error el `password_hash`. |
| **PostgreSQL 16** | Obligatoria. Permite restricciones `CHECK` y `UNIQUE`, así que las reglas importantes (fechas, roles, estados) también se cumplen a nivel de base de datos y no solo en el código. |
| **psycopg 3** | Driver de PostgreSQL más usado en Python, en su versión actual. SQLAlchemy lo usa por debajo. |
| **Pydantic** | Viene con FastAPI. Valida longitudes, formato de correo, valores permitidos (`Literal`) y que la fecha de fin no sea anterior a la de inicio, y responde 422 con el detalle del error. |
| **JWT (PyJWT)** | La prueba pide autenticación con JWT. El token de acceso se firma con `HS256` y dura poco (15 minutos), así que si alguien lo roba le sirve poco tiempo. |
| **Refresh token en cookie `httpOnly`** | Mantiene la sesión sin guardar nada en `localStorage`. Ver la sección "Manejo de la sesión". |
| **bcrypt** | Las contraseñas se guardan con hash y sal, nunca en texto plano. Usé `bcrypt` directo en lugar de `passlib` porque `passlib` ya no se mantiene. |
| **python-dotenv** | Lee la configuración desde `.env`, así no hay credenciales en el código. |
| **React 19 + Vite** | React es obligatorio. Vite arranca rápido en desarrollo y su proxy reenvía `/api` al backend. |
| **React Router** | Navegación entre módulos con URLs reales (`/proyectos/3/editar`), que se pueden recargar y compartir. |
| **Axios** | La prueba permitía Axios o Fetch. Elegí Axios porque con interceptores agrego el token en todas las peticiones en un solo lugar y, cuando llega un 401, renuevo el token y repito la petición sin que el usuario lo note. |
| **CSS propio** | Sin librerías de componentes para mantener el proyecto liviano y poder explicar cada estilo. |
| **pytest + TestClient** | Pruebas de la API sin levantar servidor, sobre SQLite en memoria para que corran rápido y sin depender de Docker. |
| **Docker Compose** | Una sola línea levanta la base, la API y el frontend con las mismas versiones para cualquiera que revise el proyecto. |
| **Nginx** | Sirve el build de React (con caché larga para los archivos con hash) y reenvía `/api` al backend dentro de la red de Docker. |

## Decisiones de arquitectura

- **Separación por responsabilidades:** `models` (tablas), `schemas` (validación de entrada y salida), `routers` (endpoints por módulo), `auth` (seguridad) y `config` (variables de entorno). Cada archivo tiene una sola tarea.
- **Sesión con dos tokens:** el token de acceso no consulta la base de datos para validarse (es un JWT firmado); solo el refresh, que ocurre cada 15 minutos, consulta la tabla `refresh_tokens`.
- **Reglas de negocio en `services.py`:** los routers solo reciben datos y responden; las reglas (regla 6, responsable integrante, avance) viven en funciones aparte para leerlas y probarlas en un solo lugar.
- **Docker con Nginx delante:** el frontend se compila una vez y Nginx lo sirve junto con la API bajo el mismo origen, así la cookie del refresh token funciona sin CORS y sin configurar nada más.
- **Script SQL como fuente de la estructura:** `schema.sql` se ejecuta al crear el contenedor. Es fácil de revisar y cumple el entregable de "script SQL".
- **Administrador inicial automático:** al arrancar, si no hay usuarios, se crea uno con los datos del `.env`. Así no hay contraseñas escritas en el código ni en el SQL.
- **Frontend por páginas:** una carpeta `pages` con una pantalla por archivo y `components` solo para lo que se repite (layout y estados de carga, error y vacío).

## Manejo de la sesión

Al principio el token se guardaba en `localStorage`. Lo cambié porque cualquier script que corra en la página puede leer `localStorage`: si alguien lograra inyectar código (XSS), podría copiar el token y usarlo desde otra computadora.

Ahora se usan dos tokens:

| | Token de acceso (JWT) | Refresh token |
|---|---|---|
| Dónde vive | En una variable de JavaScript (memoria) | En una cookie `httpOnly` |
| Cuánto dura | 15 minutos | 7 días |
| Para qué sirve | Se envía en cada petición (`Authorization: Bearer`) | Solo para pedir un token de acceso nuevo |
| ¿Lo puede leer JavaScript? | Sí, pero no queda guardado en ningún lado | No |

**Cómo funciona:**

1. **Login:** la API devuelve el token de acceso en el JSON y deja el refresh token en la cookie.
2. **Peticiones normales:** Axios agrega el token de acceso.
3. **Token vencido:** la API responde 401. Axios llama a `/api/auth/refresh`, recibe un token nuevo y repite la petición original. El usuario no nota nada.
4. **Recargar la página:** la memoria se borra, así que al abrir la app se llama a `/refresh` y la sesión se recupera con la cookie.
5. **Cerrar sesión:** se revoca el refresh token en la base de datos y se borra la cookie.

**Medidas de la cookie:** `httpOnly` (JavaScript no la lee), `SameSite=Strict` (el navegador no la envía desde otros sitios, lo que protege de CSRF), `Path=/api/auth` (solo viaja a las rutas de autenticación) y `Secure` en producción (`COOKIE_SECURE=true`).

**Rotación y detección de robo:** cada refresh token se puede usar una sola vez; al usarlo se revoca y se entrega uno nuevo. Si llega un refresh token que ya fue usado, significa que alguien tiene una copia. En ese caso se revocan todas las sesiones de ese usuario y tiene que volver a ingresar.

**En la base de datos** se guarda solo el hash SHA-256 del refresh token, así que si alguien lee la tabla no puede usar los tokens.

**Se cierran todas las sesiones de un usuario** cuando cambia su contraseña o cuando un admin lo desactiva.

**Limitaciones conocidas:**

- El token de acceso no se puede revocar antes de que venza (máximo 15 minutos). Es el costo de no consultar la base de datos en cada petición para eso.
- Si dos pestañas renuevan la sesión exactamente al mismo tiempo, la segunda puede verse como token reutilizado y pedir login otra vez. Es poco común; dentro de una misma pestaña no pasa porque las renovaciones se comparten.
- Un XSS todavía podría hacer peticiones mientras la página está abierta, pero ya no puede llevarse el token para usarlo después.

## Seguridad

- Contraseñas con bcrypt; la API nunca devuelve el hash.
- Todos los endpoints, menos login, refresh y logout, exigen token de acceso (`401` si falta o expiró).
- La sesión usa un token de acceso corto en memoria y un refresh token en cookie `httpOnly` con rotación (ver "Manejo de la sesión").
- Permisos por rol: registrar usuarios y cambiar rol o estado es solo para admin (`403` en otro caso). Un usuario normal solo edita su propia cuenta.
- El login responde el mismo mensaje si el usuario no existe o si la contraseña está mal, para no revelar qué usuarios existen.
- Un usuario desactivado no puede iniciar sesión, su token de acceso deja de servir y sus refresh tokens se revocan.
- CORS: la API solo acepta peticiones del navegador desde los orígenes de `CORS_ORIGINS` (por defecto `http://localhost:5173`). Si el frontend se publica en otra dirección, se agrega ahí.
- Las credenciales van en `.env`, que está en `.gitignore`. Solo se suben los `.env.example` con valores de ejemplo.

## Validaciones y manejo de errores

| Dónde | Qué se valida |
|---|---|
| Frontend | Campos obligatorios, largo mínimo, formato de usuario y correo, contraseña de 8 caracteres o más, fecha de fin no anterior a la de inicio. Los errores se muestran debajo de cada campo. |
| Backend (Pydantic) | Las mismas reglas otra vez, porque el frontend se puede saltar. Roles y estados solo aceptan valores permitidos. |
| Backend (rutas) | Usuario o correo duplicado, recurso inexistente, fechas al editar solo una de ellas. |
| Base de datos | `UNIQUE`, `NOT NULL`, `CHECK` de rol, estado y fechas. |

Códigos HTTP usados: `200` consulta o edición correcta, `201` creación, `401` sin sesión, `403` sin permiso, `404` no existe, `409` duplicado, `422` datos inválidos.

En el frontend, `getErrorMessage` convierte cualquier respuesta de error de FastAPI en un texto legible, y cada pantalla que carga datos tiene estado de carga, error (con botón "Reintentar") y vacío.

## Interfaz

- **Estilo:** institucional y sobrio, con algo de personalidad. Azul petróleo como color principal (serio, buen contraste) y ocre como único acento (pestaña activa, foco del teclado y una línea corta bajo cada título). Fondo color papel en lugar de blanco puro.
- **Tipografía:** Public Sans, creada para interfaces de servicios públicos y muy legible en tablas y formularios. Se incluye en el proyecto (no depende de Google Fonts).
- **Responsive:** en pantallas pequeñas las tablas se convierten en tarjetas con la etiqueta de cada dato, y el menú baja a una segunda fila. Se probó en un teléfono emulado de 375 px (Chrome headless): login, panel, proyectos, detalle, usuarios, los tres formularios del panel lateral y el diálogo de finalizar, sin desbordes horizontales.
- **Accesibilidad:** todos los campos tienen etiqueta visible, el foco del teclado se ve, los botones miden al menos 44 px de alto, los colores cumplen contraste WCAG AA y hay un enlace "Saltar al contenido".
- **Confirmaciones:** después de crear o editar se muestra un mensaje ("Proyecto creado.", "Tarea actualizada.").
- **Estados con color fijo:** cada estado de tarea tiene el mismo color en su etiqueta, en la barra del panel y en la leyenda (gris pendiente, azul en proceso, ocre en revisión, verde finalizada). Las tareas vencidas se marcan en rojo.
- **Formularios en panel lateral:** crear y editar proyectos, tareas y usuarios se hace en un panel que se desliza desde la derecha, sin salir de la página. Se cierra con Cancelar, la X, Esc o un clic fuera; al guardar se recarga la lista de fondo con el mensaje de confirmación. Es un `<dialog>` nativo, así que el foco queda dentro del panel. Si se abre el enlace directo (por ejemplo `/proyectos/4/editar`), el formulario se muestra como página.
- **Listado de proyectos:** cada fila muestra el periodo con el plazo ("Quedan 9 días", "Termina hoy" o "Atrasado 5 días" en rojo), cuántos integrantes tiene, y el avance con las tareas finalizadas del total debajo ("2/4 tareas finalizadas"). Se filtra por estado con conteos, se ordena por nombre, periodo o avance y toda la fila abre el proyecto. Los finalizados quedan al final.
- **Color de las barras de avance (ritmo frente al plazo):** se compara el % de avance con el % del plazo que ya pasó. Verde = a tiempo (igual o por delante), ámbar = en riesgo (hasta 15 puntos por detrás), rojo = retrasado (más atrás, o vencido sin terminar). Azul = sin plazo que medir (no empezó, finalizado o tarea sin fecha límite). El estado también aparece en texto ("En riesgo", "Retrasado") para no depender solo del color.
- **Panel por rol:** el admin ve el panel general de todo el sistema; cada usuario ve "Mi panel" con sus proyectos, sus tareas por estado, su avance y sus próximas entregas.
- **Panel:** indicadores en una sola franja, avance de cada proyecto activo, tareas por estado y "Mis próximas entregas" ordenadas por fecha límite. Los gráficos son barras hechas con CSS, sin librerías.
- **Actualización rápida del avance:** en "Mis próximas entregas" cada tarea tiene una barra deslizante de avance y el selector de estado; el botón Guardar aparece solo cuando hay cambios y la fila no cambia de tamaño. Al llevar la barra al 100 % se abre un diálogo centrado que pregunta si se desea dar la tarea por finalizada ("Sí, finalizar" o "Todavía no").
- **Sincronización entre equipos:** el panel, el listado de proyectos y el detalle vuelven a pedir los datos al regresar a la pestaña y cada 30 segundos mientras está visible (`useAutoRefresh`). Así un cambio hecho desde otro equipo aparece sin recargar. No se actualiza mientras hay un panel o diálogo abierto o un campo con el foco, para no pisar lo que se está editando.
- **Permisos en pantalla:** quien no es integrante del proyecto ni admin lo ve en modo consulta, con un aviso, y sin los botones de editar, borrar, crear tareas ni gestionar integrantes.

## Pruebas incluidas

| Prueba | Qué comprueba |
|---|---|
| `test_login_wrong_password` | Login con contraseña incorrecta responde 401 |
| `test_endpoints_need_token` | Proyectos y usuarios no se pueden consultar sin token |
| `test_create_and_edit_user` | Registro, duplicado (409) y edición de usuario; el hash no sale en la respuesta |
| `test_normal_user_cannot_create_users` | Un usuario sin rol admin recibe 403 al registrar |
| `test_login_sets_httponly_refresh_cookie` | El login deja la cookie con `HttpOnly`, `SameSite=strict` y `Path=/api/auth`, y el refresh token no aparece en el JSON |
| `test_refresh_rotates_token` | `/refresh` entrega un token de acceso nuevo y cambia la cookie |
| `test_reused_refresh_token_closes_all_sessions` | Usar un refresh token viejo devuelve 401 y cierra todas las sesiones del usuario |
| `test_logout_revokes_refresh_token` | Después del logout el refresh token ya no sirve |
| `test_refresh_without_cookie` | Sin cookie, `/refresh` responde 401 |
| `test_deactivated_user_loses_session` | Al desactivar un usuario se revocan sus refresh tokens |
| `test_cors_allows_frontend_only` | CORS permite el frontend configurado y rechaza otros orígenes |
| `test_project_crud_and_date_rule` | Fechas inválidas (422) al crear y al editar, edición, búsqueda y 404 |
| `test_members` | El creador queda como integrante, duplicado (409) y no se quita a alguien con tareas abiertas |
| `test_task_rules` | Responsable fuera del proyecto y fecha fuera de rango (422), sin responsable (422), avance del proyecto, finalizada = 100 %, fechas de creación y modificación |
| `test_task_filters` | Filtros del listado de tareas por estado, responsable y título |
| `test_cannot_finish_project_with_open_tasks` | Regla 6 con cada estado abierto; un proyecto finalizado no acepta tareas abiertas |
| `test_project_list_counts` | El listado de proyectos trae integrantes, tareas abiertas y avance |
| `test_only_admin_sees_user_workload` | El admin recibe proyectos y tareas abiertas de cada usuario; un usuario normal no |
| `test_dashboard_is_personal_for_normal_users` | Un usuario normal ve solo sus proyectos y tareas en el panel; el admin ve todo |
| `test_dashboard` | Conteos, avance general, avance por proyecto y "mis tareas" |
