"""Security boundary checks against the isolated, synthetic Lab 8 Docker service."""
from urllib.parse import quote
from uuid import uuid4

import pytest

PROJECTS = "/api/v1/projects"


@pytest.mark.parametrize("method", ["GET", "POST"])
def test_anonymous_protected_resource_401(anonymous, project_payload, method):
    options = {"json": project_payload} if method == "POST" else {}
    response = anonymous.request(method, PROJECTS, **options)
    assert response.status_code == 401
    assert isinstance(response.json()["error"], str)


@pytest.mark.parametrize("password", ["", "12345"], ids=["empty", "weak"])
def test_weak_registration_password_400(anonymous, password):
    response = anonymous.request("POST", "/api/orta", json={
        "action": "register",
        "email": f"weak-{uuid4().hex}@example.invalid",
        "password": password,
        "name": "Synthetic Lab8",
        "consent": True,
    })
    assert response.status_code == 400
    assert isinstance(response.json()["error"], str)


def test_wrong_login_401(anonymous):
    response = anonymous.request("POST", "/api/orta", json={
        "action": "login",
        "email": f"missing-{uuid4().hex}@example.invalid",
        "password": "InvalidLab8Password",
    })
    assert response.status_code == 401
    assert isinstance(response.json()["error"], str)


@pytest.mark.parametrize("method", ["GET", "POST"])
def test_pending_account_403(pending_student, project_payload, method):
    options = {"json": project_payload} if method == "POST" else {}
    response = pending_student.request(method, PROJECTS, **options)
    assert response.status_code == 403


@pytest.mark.parametrize("path", [
    "/api/orta?action=admin",
    "/api/dashboard?kind=admin&period=7",
    "/api/admin/database",
], ids=["admin-overview", "admin-dashboard", "admin-database"])
def test_student_cannot_use_admin_endpoints_403(student, path):
    response = student.request("GET", path)
    assert response.status_code == 403
    assert isinstance(response.json()["error"], str)


def test_cross_origin_write_403(student, project_payload):
    response = student.request(
        "POST", PROJECTS, json=project_payload,
        headers={"Origin": "https://foreign.example.invalid"},
    )
    assert response.status_code == 403


def test_other_student_cannot_modify_or_delete_project_403(
    student, other_student, create_project, project_payload
):
    project_id = create_project().json()["project"]["id"]
    resource = f"{PROJECTS}/{project_id}"
    update = other_student.request(
        "PUT", resource, json={**project_payload, "title": "Forbidden change"},
    )
    delete = other_student.request("DELETE", resource)
    assert update.status_code == 403
    assert delete.status_code == 403
    unchanged = student.request("GET", resource)
    assert unchanged.status_code == 200
    assert unchanged.json()["project"]["title"] == project_payload["title"]


def test_sql_injection_identifier_rejected_400(student):
    unsafe_id = quote("x'; DROP TABLE projects;--", safe="")
    response = student.request("GET", f"{PROJECTS}/{unsafe_id}")
    assert response.status_code == 400
    assert student.request("GET", PROJECTS).status_code == 200


@pytest.mark.parametrize(
    ("content_type", "body", "status"),
    [
        ("text/plain", "wrong format", 415),
        ("application/json", "x" * (17 * 1024), 413),
    ],
    ids=["unsupported-content-type", "oversized-body"],
)
def test_request_limits(student, content_type, body, status):
    response = student.request(
        "POST", PROJECTS, data=body, headers={"Content-Type": content_type}
    )
    assert response.status_code == status


def test_response_and_errors_do_not_expose_secrets(student, credentials):
    response = student.request("GET", "/api/orta")
    assert response.status_code == 200
    assert response.headers["Cache-Control"] == "no-store"
    user = response.json()["user"]
    assert "password" not in user
    assert "token" not in user
    error = student.request("GET", f"{PROJECTS}/missing-secure-lab8")
    assert error.status_code == 404
    assert isinstance(error.json()["error"], str)
    if any(
        account["password"] in response.text or account["password"] in error.text
        for account in credentials.values()
    ):
        pytest.fail("A synthetic account password was exposed in an HTTP body")


def test_logout_revokes_session_cookie_401(login_as, anonymous):
    client = login_as("student")
    token = client.session.cookies.get("orta_session")
    logout = client.request("POST", "/api/orta", json={"action": "logout"})
    assert logout.status_code == 200
    assert client.request("GET", PROJECTS).status_code == 401
    replay = anonymous.request("GET", PROJECTS, headers={"Cookie": f"orta_session={token}"})
    assert replay.status_code == 401
