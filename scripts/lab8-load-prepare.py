"""Create repeatable synthetic project fixtures through the real Lab 8 REST API."""
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
BASE = "http://localhost:5174"
PROJECTS = "/api/v1/projects"
TARGET = 24


def client_for(account):
    session = requests.Session()
    session.trust_env = False
    session.headers.update({"Origin": BASE, "Accept": "application/json"})
    response = session.post(
        BASE + "/api/orta",
        json={"action": "login", "email": account["email"], "password": account["password"]},
        timeout=15, allow_redirects=False,
    )
    if response.status_code != 200 or not session.cookies.get("orta_session"):
        session.close()
        raise RuntimeError(f"Synthetic account login failed (HTTP {response.status_code})")
    return session


def collect_projects(session):
    items = []
    page = 1
    while True:
        response = session.get(BASE + PROJECTS, params={"page": page, "limit": 100}, timeout=15)
        if response.status_code != 200:
            raise RuntimeError(f"Project listing failed (HTTP {response.status_code})")
        data = response.json()
        items.extend(data["items"])
        if len(items) >= data["total"] or not data["items"]:
            return items
        page += 1


def main():
    configuration = ROOT / ".lab8" / "credentials.json"
    if not configuration.exists():
        raise SystemExit("Run Lab 8 bootstrap config and seed first.")
    accounts = json.loads(configuration.read_text(encoding="utf-8"))
    clients = [client_for(accounts["student"]), client_for(accounts["other"])]
    try:
        health = clients[0].get(BASE + "/api/health", timeout=15)
        if health.status_code != 200:
            raise RuntimeError("The isolated Lab 8 service is not ready.")
        existing = {
            item["title"]: item["id"] for item in collect_projects(clients[0])
            if item["title"].startswith("Lab8 Load Fixture ")
        }
        ids = []
        created = 0
        for index in range(1, TARGET + 1):
            title = f"Lab8 Load Fixture {index:02d}"
            if title in existing:
                ids.append(existing[title])
                continue
            payload = {
                "title": title,
                "description": "Synthetic repeatable project record used only for local Lab 8 performance measurements.",
                "category": "Разработка",
                "skills": "React, TypeScript, SQLite, Python",
                "capacity": 5,
                "deadline": (datetime.now(timezone.utc) + timedelta(days=30)).date().isoformat(),
            }
            session = clients[(index - 1) % len(clients)]
            response = session.post(BASE + PROJECTS, json=payload, timeout=15, allow_redirects=False)
            if response.status_code != 201:
                raise RuntimeError(f"Fixture {index} creation failed (HTTP {response.status_code})")
            ids.append(response.json()["project"]["id"])
            created += 1
        destination = ROOT / ".lab8" / "load-fixture.json"
        destination.write_text(json.dumps({"project_ids": ids}, indent=2) + "\n", encoding="utf-8")
        print(f"Load fixture ready: {len(ids)} test projects ({created} newly created).")
        print("Target: http://localhost:5174. Main ORTA database is not changed.")
    finally:
        for session in clients:
            session.close()


if __name__ == "__main__":
    main()
