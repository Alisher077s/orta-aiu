"""Fixtures for the real HTTP API of the isolated ORTA Lab 8 environment."""
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

import pytest
import requests

BASE_URL = "http://localhost:5174"
ROOT = Path(__file__).resolve().parents[2]


class LabClient:
    """One local HTTP session; cookies never enter source code or test output."""

    def __init__(self):
        self.session = requests.Session()
        self.session.trust_env = False
        self.session.headers.update({"Origin": BASE_URL, "Accept": "application/json"})

    def request(self, method, path, **kwargs):
        if not path.startswith("/api/"):
            raise ValueError("Only local ORTA API paths are allowed")
        return self.session.request(
            method, BASE_URL + path, timeout=15, allow_redirects=False, **kwargs
        )

    def close(self):
        self.session.close()


@pytest.fixture(scope="session")
def credentials():
    path = ROOT / ".lab8" / "credentials.json"
    if not path.exists():
        pytest.fail("Run node scripts/lab8-bootstrap.mjs config and seed first")
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.fixture(scope="session", autouse=True)
def lab_ready():
    client = LabClient()
    try:
        response = client.request("GET", "/api/v1/projects")
        assert response.status_code == 401, "The isolated Lab 8 API must return HTTP 401"
    except requests.RequestException:
        pytest.fail("Lab 8 server is not ready on http://localhost:5174")
    finally:
        client.close()


@pytest.fixture(scope="session")
def login_as(credentials):
    clients = []

    def login(role):
        client = LabClient()
        clients.append(client)
        account = credentials[role]
        response = client.request(
            "POST",
            "/api/orta",
            json={"action": "login", "email": account["email"], "password": account["password"]},
        )
        assert response.status_code == 200, f"Synthetic {role} login returned HTTP {response.status_code}"
        assert client.session.cookies.get("orta_session"), "Missing session cookie"
        return client

    yield login
    for client in clients:
        client.close()


@pytest.fixture(scope="session")
def student(login_as):
    return login_as("student")


@pytest.fixture
def project_payload():
    return {
        "title": f"Lab8 pytest project {uuid4().hex[:10]}",
        "description": "Synthetic local project for HTTP integration and database validation.",
        "category": "Разработка",
        "skills": "React, SQL",
        "capacity": 4,
        "deadline": (datetime.now(timezone.utc) + timedelta(days=30)).date().isoformat(),
    }


@pytest.fixture
def create_project(student, project_payload):
    ids = []

    def create(**overrides):
        response = student.request(
            "POST", "/api/v1/projects", json={**project_payload, **overrides}
        )
        assert response.status_code == 201, f"Create returned HTTP {response.status_code}"
        project_id = response.json()["project"]["id"]
        ids.append(project_id)
        return response

    yield create
    for project_id in reversed(ids):
        result = student.request("DELETE", f"/api/v1/projects/{project_id}")
        assert result.status_code in (204, 404), f"Test cleanup returned HTTP {result.status_code}"


@pytest.fixture
def anonymous():
    client = LabClient()
    try:
        yield client
    finally:
        client.close()


@pytest.fixture(scope="session")
def other_student(login_as):
    return login_as("other")


@pytest.fixture(scope="session")
def pending_student(login_as):
    return login_as("pending")
