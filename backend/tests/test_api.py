def test_login_wrong_password(client):
    res = client.post("/api/auth/login", data={"username": "admin", "password": "mala"})
    assert res.status_code == 401


def test_endpoints_need_token(client):
    assert client.get("/api/projects").status_code == 401
    assert client.get("/api/users").status_code == 401


def test_create_and_edit_user(client, admin_headers):
    new_user = {"username": "maria", "full_name": "Maria Lopez", "email": "maria@example.com", "password": "secreta123"}
    res = client.post("/api/users", json=new_user, headers=admin_headers)
    assert res.status_code == 201
    user_id = res.json()["id"]
    assert "password_hash" not in res.json()

    # Duplicado
    assert client.post("/api/users", json=new_user, headers=admin_headers).status_code == 409

    res = client.put(f"/api/users/{user_id}", json={"full_name": "Maria L. Paredes"}, headers=admin_headers)
    assert res.json()["full_name"] == "Maria L. Paredes"


def test_normal_user_cannot_create_users(client, admin_headers):
    client.post("/api/users", json={"username": "pepe", "full_name": "Pepe Ruiz", "email": "pepe@example.com", "password": "secreta123"}, headers=admin_headers)
    token = client.post("/api/auth/login", data={"username": "pepe", "password": "secreta123"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    res = client.post("/api/users", json={"username": "otro", "full_name": "Otro", "email": "o@example.com", "password": "secreta123"}, headers=headers)
    assert res.status_code == 403


def test_project_crud_and_date_rule(client, admin_headers):
    bad = {"name": "Proyecto X", "description": "d", "start_date": "2026-05-10", "end_date": "2026-05-01"}
    assert client.post("/api/projects", json=bad, headers=admin_headers).status_code == 422

    good = {**bad, "end_date": "2026-06-30"}
    res = client.post("/api/projects", json=good, headers=admin_headers)
    assert res.status_code == 201
    project_id = res.json()["id"]
    assert res.json()["status"] == "Activo"

    # Solo cambia la fecha de inicio y queda despues del fin: debe fallar
    res = client.put(f"/api/projects/{project_id}", json={"start_date": "2026-07-01"}, headers=admin_headers)
    assert res.status_code == 422

    res = client.put(f"/api/projects/{project_id}", json={"name": "Proyecto Y"}, headers=admin_headers)
    assert res.json()["name"] == "Proyecto Y"

    res = client.get("/api/projects", params={"q": "y"}, headers=admin_headers)
    assert len(res.json()) == 1
    assert client.get("/api/projects/999", headers=admin_headers).status_code == 404


def test_cors_allows_frontend_only(client):
    headers = {"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"}
    res = client.options("/api/projects", headers=headers)
    assert res.headers.get("access-control-allow-origin") == "http://localhost:5173"

    headers["Origin"] = "http://otro-sitio.com"
    res = client.options("/api/projects", headers=headers)
    assert "access-control-allow-origin" not in res.headers


def use_cookie(client, token):
    # Deja solo esta cookie para saber exactamente que token se envia
    client.cookies.clear()
    client.cookies.set("refresh_token", token, path="/api/auth")


def login_admin(client):
    return client.post("/api/auth/login", data={"username": "admin", "password": "admin12345"})


def test_login_sets_httponly_refresh_cookie(client):
    res = login_admin(client)
    cookie = res.headers["set-cookie"]
    assert "refresh_token=" in cookie
    assert "HttpOnly" in cookie
    assert "SameSite=strict" in cookie
    assert "Path=/api/auth" in cookie
    # El refresh token no viaja en el JSON, solo en la cookie
    assert "refresh_token" not in res.json()


def test_refresh_rotates_token(client):
    login_admin(client)
    first_cookie = client.cookies.get("refresh_token")

    res = client.post("/api/auth/refresh")
    assert res.status_code == 200
    assert res.json()["access_token"]
    assert client.cookies.get("refresh_token") != first_cookie


def test_reused_refresh_token_closes_all_sessions(client):
    login_admin(client)
    stolen = client.cookies.get("refresh_token")
    client.post("/api/auth/refresh")  # el usuario legitimo renueva
    valid_now = client.cookies.get("refresh_token")

    # Alguien usa el token viejo: se rechaza y se revocan todas las sesiones
    use_cookie(client, stolen)
    res = client.post("/api/auth/refresh")
    assert res.status_code == 401
    assert "seguridad" in res.json()["detail"]

    use_cookie(client, valid_now)
    assert client.post("/api/auth/refresh").status_code == 401


def test_logout_revokes_refresh_token(client):
    login_admin(client)
    token = client.cookies.get("refresh_token")
    assert client.post("/api/auth/logout").status_code == 204

    use_cookie(client, token)
    assert client.post("/api/auth/refresh").status_code == 401


def test_refresh_without_cookie(client):
    assert client.post("/api/auth/refresh").status_code == 401


def test_deactivated_user_loses_session(client, admin_headers):
    client.post("/api/users", json={"username": "ana", "full_name": "Ana Vera", "email": "ana@example.com", "password": "secreta123"}, headers=admin_headers)
    client.cookies.clear()
    client.post("/api/auth/login", data={"username": "ana", "password": "secreta123"})
    ana_cookie = client.cookies.get("refresh_token")

    users = client.get("/api/users", params={"q": "ana"}, headers=admin_headers).json()
    client.put(f"/api/users/{users[0]['id']}", json={"is_active": False}, headers=admin_headers)

    use_cookie(client, ana_cookie)
    assert client.post("/api/auth/refresh").status_code == 401


def make_project(client, headers, **extra):
    data = {"name": "Portal", "description": "d", "start_date": "2026-01-01", "end_date": "2026-12-31", **extra}
    return client.post("/api/projects", json=data, headers=headers).json()


def make_user(client, headers, username):
    data = {"username": username, "full_name": username.title() + " Prueba", "email": f"{username}@example.com", "password": "secreta123"}
    return client.post("/api/users", json=data, headers=headers).json()


def test_members(client, admin_headers):
    project = make_project(client, admin_headers)
    pid = project["id"]
    # El creador queda como integrante
    members = client.get(f"/api/projects/{pid}/members", headers=admin_headers).json()
    assert [m["username"] for m in members] == ["admin"]

    luis = make_user(client, admin_headers, "luis")
    assert client.post(f"/api/projects/{pid}/members", json={"user_id": luis["id"]}, headers=admin_headers).status_code == 201
    assert client.post(f"/api/projects/{pid}/members", json={"user_id": luis["id"]}, headers=admin_headers).status_code == 409

    # No se quita a alguien con tareas sin completar
    client.post(f"/api/projects/{pid}/tasks", json={"title": "Maquetar", "assignee_id": luis["id"]}, headers=admin_headers)
    assert client.delete(f"/api/projects/{pid}/members/{luis['id']}", headers=admin_headers).status_code == 409


def my_id(client, headers):
    return client.get("/api/auth/me", headers=headers).json()["id"]


def test_task_rules(client, admin_headers):
    pid = make_project(client, admin_headers)["id"]
    outsider = make_user(client, admin_headers, "eva")
    me = my_id(client, admin_headers)

    # Toda tarea necesita responsable (regla 3)
    assert client.post(f"/api/projects/{pid}/tasks", json={"title": "Diseño"}, headers=admin_headers).status_code == 422

    # El responsable debe ser integrante y la fecha limite estar dentro del proyecto
    res = client.post(f"/api/projects/{pid}/tasks", json={"title": "Diseño", "assignee_id": outsider["id"]}, headers=admin_headers)
    assert res.status_code == 422
    res = client.post(f"/api/projects/{pid}/tasks", json={"title": "Diseño", "assignee_id": me, "due_date": "2027-02-01"}, headers=admin_headers)
    assert res.status_code == 422

    res = client.post(f"/api/projects/{pid}/tasks", json={"title": "Diseño", "assignee_id": me, "progress": 40}, headers=admin_headers)
    assert res.status_code == 201
    task_id = res.json()["id"]
    assert client.get(f"/api/projects/{pid}", headers=admin_headers).json()["progress"] == 40

    # Completar la deja al 100 %
    res = client.put(f"/api/tasks/{task_id}", json={"status": "Finalizada"}, headers=admin_headers)
    assert res.json()["progress"] == 100
    # Se registran las fechas de creación y modificación (regla 7)
    assert res.json()["created_at"] and res.json()["updated_at"]
    # No se puede dejar sin responsable
    assert client.put(f"/api/tasks/{task_id}", json={"assignee_id": None}, headers=admin_headers).json()["assignee"]["id"] == me


def test_task_filters(client, admin_headers):
    pid = make_project(client, admin_headers)["id"]
    me = my_id(client, admin_headers)
    luis = make_user(client, admin_headers, "luis")
    client.post(f"/api/projects/{pid}/members", json={"user_id": luis["id"]}, headers=admin_headers)
    for title, who, state in (("Diseño", me, "Pendiente"), ("Desarrollo", luis["id"], "En proceso"), ("Despliegue", luis["id"], "Pendiente")):
        client.post(f"/api/projects/{pid}/tasks", json={"title": title, "assignee_id": who, "status": state}, headers=admin_headers)

    def titles(**params):
        return [t["title"] for t in client.get(f"/api/projects/{pid}/tasks", params=params, headers=admin_headers).json()]

    assert titles(status_filter="Pendiente") == ["Diseño", "Despliegue"]
    assert titles(assignee_id=luis["id"]) == ["Desarrollo", "Despliegue"]
    assert titles(q="desp") == ["Despliegue"]


def test_cannot_finish_project_with_open_tasks(client, admin_headers):
    pid = make_project(client, admin_headers)["id"]
    me = my_id(client, admin_headers)
    task_id = client.post(f"/api/projects/{pid}/tasks", json={"title": "Pruebas", "assignee_id": me}, headers=admin_headers).json()["id"]

    for open_status in ("Pendiente", "En proceso", "En revisión"):
        client.put(f"/api/tasks/{task_id}", json={"status": open_status}, headers=admin_headers)
        res = client.put(f"/api/projects/{pid}", json={"status": "Finalizado"}, headers=admin_headers)
        assert res.status_code == 409

    client.put(f"/api/tasks/{task_id}", json={"status": "Finalizada"}, headers=admin_headers)
    assert client.put(f"/api/projects/{pid}", json={"status": "Finalizado"}, headers=admin_headers).status_code == 200

    # Ya finalizado no admite tareas abiertas
    assert client.post(f"/api/projects/{pid}/tasks", json={"title": "Otra", "assignee_id": me}, headers=admin_headers).status_code == 409
    assert client.put(f"/api/tasks/{task_id}", json={"status": "En proceso"}, headers=admin_headers).status_code == 409


def test_dashboard(client, admin_headers):
    pid = make_project(client, admin_headers)["id"]
    me = client.get("/api/auth/me", headers=admin_headers).json()
    client.post(f"/api/projects/{pid}/tasks", json={"title": "Mia", "assignee_id": me["id"], "progress": 50}, headers=admin_headers)
    client.post(f"/api/projects/{pid}/tasks", json={"title": "Hecha", "assignee_id": me["id"], "status": "Finalizada"}, headers=admin_headers)

    data = client.get("/api/dashboard", headers=admin_headers).json()
    assert data["projects_by_status"] == {"Activo": 1, "Finalizado": 0}
    assert data["tasks_by_status"]["Finalizada"] == 1
    assert data["overall_progress"] == 75
    assert data["active_projects"][0]["progress"] == 75
    assert [t["title"] for t in data["my_tasks"]] == ["Mia"]
    assert data["my_tasks"][0]["project"]["name"] == "Portal"


def test_project_list_counts(client, admin_headers):
    pid = make_project(client, admin_headers)["id"]
    me = my_id(client, admin_headers)
    luis = make_user(client, admin_headers, "luis")
    client.post(f"/api/projects/{pid}/members", json={"user_id": luis["id"]}, headers=admin_headers)
    client.post(f"/api/projects/{pid}/tasks", json={"title": "Abierta", "assignee_id": me}, headers=admin_headers)
    client.post(f"/api/projects/{pid}/tasks", json={"title": "Cerrada", "assignee_id": me, "status": "Finalizada"}, headers=admin_headers)

    project = client.get("/api/projects", headers=admin_headers).json()[0]
    assert project["member_count"] == 2
    assert project["task_count"] == 2
    assert project["open_task_count"] == 1
    assert project["progress"] == 50


def test_only_admin_sees_user_workload(client, admin_headers):
    pid = make_project(client, admin_headers)["id"]
    me = my_id(client, admin_headers)
    client.post(f"/api/projects/{pid}/tasks", json={"title": "Abierta", "assignee_id": me}, headers=admin_headers)
    make_user(client, admin_headers, "rosa")

    admin_view = {u["username"]: u for u in client.get("/api/users", headers=admin_headers).json()}
    assert admin_view["admin"]["project_count"] == 1
    assert admin_view["admin"]["open_task_count"] == 1
    assert admin_view["rosa"]["project_count"] == 0

    token = client.post("/api/auth/login", data={"username": "rosa", "password": "secreta123"}).json()["access_token"]
    user_view = client.get("/api/users", headers={"Authorization": f"Bearer {token}"}).json()
    assert all(u["project_count"] is None and u["open_task_count"] is None for u in user_view)


def test_dashboard_is_personal_for_normal_users(client, admin_headers):
    mine = make_project(client, admin_headers, name="Con Rosa")["id"]
    make_project(client, admin_headers, name="Sin Rosa")
    rosa = make_user(client, admin_headers, "rosa")
    me = my_id(client, admin_headers)
    client.post(f"/api/projects/{mine}/members", json={"user_id": rosa["id"]}, headers=admin_headers)
    client.post(f"/api/projects/{mine}/tasks", json={"title": "De Rosa", "assignee_id": rosa["id"], "progress": 20}, headers=admin_headers)
    client.post(f"/api/projects/{mine}/tasks", json={"title": "Del admin", "assignee_id": me, "progress": 80}, headers=admin_headers)

    token = client.post("/api/auth/login", data={"username": "rosa", "password": "secreta123"}).json()["access_token"]
    data = client.get("/api/dashboard", headers={"Authorization": f"Bearer {token}"}).json()
    assert data["scope"] == "personal"
    assert data["projects_by_status"]["Activo"] == 1
    assert [p["name"] for p in data["active_projects"]] == ["Con Rosa"]
    assert sum(data["tasks_by_status"].values()) == 1
    assert data["overall_progress"] == 20

    admin = client.get("/api/dashboard", headers=admin_headers).json()
    assert admin["scope"] == "general"
    assert admin["projects_by_status"]["Activo"] == 2


def test_only_members_or_admin_can_modify_a_project(client, admin_headers):
    project = make_project(client, admin_headers)
    pid = project["id"]
    rosa, luis = make_user(client, admin_headers, "rosa"), make_user(client, admin_headers, "luis")
    client.post(f"/api/projects/{pid}/members", json={"user_id": rosa["id"]}, headers=admin_headers)
    task = client.post(f"/api/projects/{pid}/tasks", json={"title": "De Rosa", "assignee_id": rosa["id"]}, headers=admin_headers).json()

    def headers_of(username):
        token = client.post("/api/auth/login", data={"username": username, "password": "secreta123"}).json()["access_token"]
        return {"Authorization": f"Bearer {token}"}
    as_rosa, as_luis = headers_of("rosa"), headers_of("luis")

    # Luis no es integrante: puede consultar, pero no modificar nada
    assert client.get(f"/api/projects/{pid}", headers=as_luis).json()["can_edit"] is False
    assert client.get(f"/api/projects/{pid}/tasks", headers=as_luis).status_code == 200
    assert client.put(f"/api/tasks/{task['id']}", json={"progress": 50}, headers=as_luis).status_code == 403
    assert client.delete(f"/api/tasks/{task['id']}", headers=as_luis).status_code == 403
    assert client.post(f"/api/projects/{pid}/tasks", json={"title": "Otra", "assignee_id": rosa["id"]}, headers=as_luis).status_code == 403
    assert client.put(f"/api/projects/{pid}", json={"name": "Hackeado"}, headers=as_luis).status_code == 403
    assert client.post(f"/api/projects/{pid}/members", json={"user_id": luis["id"]}, headers=as_luis).status_code == 403
    assert client.delete(f"/api/projects/{pid}", headers=as_luis).status_code == 403

    # Rosa es integrante: actualiza el avance de su tarea
    assert client.get(f"/api/projects/{pid}", headers=as_rosa).json()["can_edit"] is True
    res = client.put(f"/api/tasks/{task['id']}", json={"progress": 50, "status": "En proceso"}, headers=as_rosa)
    assert res.status_code == 200 and res.json()["progress"] == 50
    assert client.get(f"/api/projects/{pid}", headers=admin_headers).json()["can_edit"] is True



def test_project_requires_end_date(client, admin_headers):
    data = {"name": "Sin fin", "description": "d", "start_date": "2026-01-01"}
    assert client.post("/api/projects", json=data, headers=admin_headers).status_code == 422
