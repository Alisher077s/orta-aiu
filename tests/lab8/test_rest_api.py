"""Real HTTP integration checks for POST, GET, PUT, DELETE and negative inputs."""
import pytest

PROJECTS = "/api/v1/projects"


def test_get_projects_list_200(student):
    response = student.request("GET", f"{PROJECTS}?page=1&limit=10")
    assert response.status_code == 200
    body = response.json()
    assert body["page"] == 1
    assert body["limit"] == 10
    assert isinstance(body["items"], list)
    assert isinstance(body["total"], int)
    assert response.headers["Cache-Control"] == "no-store"


def test_post_project_201(create_project, project_payload):
    response = create_project()
    project = response.json()["project"]
    assert project["title"] == project_payload["title"]
    assert project["status"] == "open"
    assert isinstance(project["id"], str) and len(project["id"]) > 0
    assert response.headers["Location"] == f"{PROJECTS}/{project['id']}"


def test_get_project_200(student, create_project, project_payload):
    project_id = create_project().json()["project"]["id"]
    response = student.request("GET", f"{PROJECTS}/{project_id}")
    assert response.status_code == 200
    assert response.json()["project"]["title"] == project_payload["title"]


def test_put_project_200_and_persisted(student, create_project, project_payload):
    project_id = create_project().json()["project"]["id"]
    updated_title = "Updated Lab8 project"
    response = student.request(
        "PUT", f"{PROJECTS}/{project_id}",
        json={**project_payload, "title": updated_title, "capacity": 5},
    )
    assert response.status_code == 200
    assert response.json()["project"]["title"] == updated_title
    assert response.json()["project"]["capacity"] == 5
    reread = student.request("GET", f"{PROJECTS}/{project_id}")
    assert reread.status_code == 200
    assert reread.json()["project"]["title"] == updated_title


def test_delete_project_204_then_404(student, create_project):
    project_id = create_project().json()["project"]["id"]
    response = student.request("DELETE", f"{PROJECTS}/{project_id}")
    assert response.status_code == 204
    assert response.content == b""
    missing = student.request("GET", f"{PROJECTS}/{project_id}")
    assert missing.status_code == 404


def test_missing_project_404(student):
    response = student.request("GET", f"{PROJECTS}/missing-pytest-lab8")
    assert response.status_code == 404
    assert isinstance(response.json()["error"], str)


@pytest.mark.parametrize("raw", ["", "{invalid", "null", "[]"])
def test_malformed_json_400(student, raw):
    response = student.request(
        "POST", PROJECTS, data=raw, headers={"Content-Type": "application/json"}
    )
    assert response.status_code == 400
    assert isinstance(response.json()["error"], str)


@pytest.mark.parametrize(
    "invalid_fields",
    [
        {"title": "x"},
        {"capacity": "four"},
        {"deadline": "not-a-date"},
        {"owner_id": "forged-owner"},
    ],
    ids=["short-title", "wrong-capacity-type", "invalid-date", "forged-owner"],
)
def test_invalid_project_fields_400(student, project_payload, invalid_fields):
    response = student.request(
        "POST", PROJECTS, json={**project_payload, **invalid_fields}
    )
    assert response.status_code == 400
    assert isinstance(response.json()["error"], str)


def test_invalid_pagination_400(student):
    response = student.request("GET", f"{PROJECTS}?page=0&limit=999")
    assert response.status_code == 400
    assert isinstance(response.json()["error"], str)
