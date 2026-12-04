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
