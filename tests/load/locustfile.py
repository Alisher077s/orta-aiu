"""Read-only concurrent user scenario for the isolated ORTA Lab 8 server."""
import json
import logging
import random
from pathlib import Path

import requests
from locust import HttpUser, between, events, task
from locust.exception import StopUser

ROOT = Path(__file__).resolve().parents[2]
BASE = "http://localhost:5174"
TOKENS = []
PROJECT_IDS = []


@events.test_start.add_listener
def prepare_sessions(environment, **_kwargs):
    TOKENS.clear()
    PROJECT_IDS.clear()
    try:
        if (environment.host or BASE).rstrip("/") != BASE:
            raise RuntimeError("Only the isolated local Lab 8 host is permitted.")
        accounts = json.loads((ROOT / ".lab8" / "credentials.json").read_text(encoding="utf-8"))
        fixture = json.loads((ROOT / ".lab8" / "load-fixture.json").read_text(encoding="utf-8"))
        PROJECT_IDS.extend(fixture["project_ids"])
        if not PROJECT_IDS:
            raise RuntimeError("Prepare synthetic load fixtures before running Locust.")
        for role in ("student", "other"):
            with requests.Session() as session:
                session.trust_env = False
                response = session.post(
                    BASE + "/api/orta",
                    headers={"Origin": BASE},
                    json={
                        "action": "login",
                        "email": accounts[role]["email"],
                        "password": accounts[role]["password"],
                    },
                    timeout=15, allow_redirects=False,
                )
                token = session.cookies.get("orta_session")
                if response.status_code != 200 or not token:
                    raise RuntimeError(f"Synthetic login failed (HTTP {response.status_code})")
                TOKENS.append(token)
        logging.info("Prepared two local test sessions and %d synthetic projects.", len(PROJECT_IDS))
    except (OSError, ValueError, KeyError, RuntimeError, requests.RequestException):
        TOKENS.clear()
        PROJECT_IDS.clear()
        environment.process_exit_code = 2
        logging.error("Lab 8 load preparation failed. Check local server, credentials and fixtures.")


class OrtaUser(HttpUser):
    host = BASE
    wait_time = between(0.4, 1.2)

    def on_start(self):
        if not TOKENS or not PROJECT_IDS or self.host.rstrip("/") != BASE:
            raise StopUser()
        self.client.trust_env = False
        self.client.cookies.set("orta_session", random.choice(TOKENS))

    def checked_get(self, path, label, required_key):
        with self.client.get(
            path, name=label, catch_response=True, timeout=15, allow_redirects=False,
        ) as response:
            if response.status_code != 200:
                response.failure(f"Expected HTTP 200, got {response.status_code}")
                return
            try:
                if required_key not in response.json():
                    response.failure("Expected JSON field missing")
            except ValueError:
                response.failure("Invalid JSON response")

    @task(5)
    def project_list(self):
        page = random.choice((1, 2))
        self.checked_get(f"/api/v1/projects?page={page}&limit=10", "/api/v1/projects (list)", "items")

    @task(3)
    def project_detail(self):
        project_id = random.choice(PROJECT_IDS)
        self.checked_get(f"/api/v1/projects/{project_id}", "/api/v1/projects/:id", "project")

    @task(2)
    def dashboard(self):
        self.checked_get("/api/dashboard?kind=student&period=7", "/api/dashboard (student)", "counts")

    @task(1)
    def community_state(self):
        self.checked_get("/api/orta", "/api/orta (community state)", "projects")

    @task(1)
    def health(self):
        self.checked_get("/api/health", "/api/health", "database")
