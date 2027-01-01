import os, tempfile, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
_fd, _TEST_DB_FILE = tempfile.mkstemp(suffix=".db")
os.close(_fd)
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_FILE}"
os.environ["DEBUG"] = "true"
import pytest
from fastapi.testclient import TestClient
from app.main import app

@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client: yield test_client
    os.unlink(_TEST_DB_FILE)

@pytest.fixture(scope="session")
def admin_headers(client):
    r = client.post("/api/v1/auth/login", json={"email": "admin@zeuspanel.example.com", "password": "Admin123!ChangeMe"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}

def test_health_and_protected(client):
    assert client.get("/health").json()["status"] == "ok"
    assert client.get("/api/v1/dashboard/summary").status_code == 401

def test_register_viewer_rbac_and_refresh(client):
    r = client.post("/api/v1/auth/register", json={"name": "Test Viewer", "email": "viewer@test.example.com", "password": "StrongPass1"})
    assert r.status_code == 201
    headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert client.get("/api/v1/users", headers=headers).status_code == 403
    assert client.get("/api/v1/products", headers=headers).status_code == 200
    assert client.post("/api/v1/auth/refresh").status_code == 200

def test_user_product_order_notification_and_reports_flow(client, admin_headers):
    cat = client.post("/api/v1/categories", json={"name": "Testing Cloud", "description": "Test"}, headers=admin_headers)
    assert cat.status_code == 201; cid = cat.json()["id"]
    prod = client.post("/api/v1/products", json={"name": "Test Instance", "sku": "tst-01", "category_id": cid, "price": 50, "stock": 5, "status": "active"}, headers=admin_headers)
    assert prod.status_code == 201; pid = prod.json()["id"]
    me = client.get("/api/v1/auth/me", headers=admin_headers).json()
    order = client.post("/api/v1/orders", json={"customer_id": me["id"], "items": [{"product_id": pid, "quantity": 2}], "shipping_address": "Test St"}, headers=admin_headers)
    assert order.status_code == 201 and float(order.json()["total"]) == 100; oid = order.json()["id"]
    assert client.get("/api/v1/products", params={"q": "TST-01"}, headers=admin_headers).json()["items"][0]["stock"] == 3
    assert client.patch(f"/api/v1/orders/{oid}/status", json={"status": "cancelled"}, headers=admin_headers).status_code == 200
    assert client.get("/api/v1/products", params={"q": "TST-01"}, headers=admin_headers).json()["items"][0]["stock"] == 5
    assert client.get("/api/v1/dashboard/summary", headers=admin_headers).status_code == 200
    assert "order_number" in client.get("/api/v1/reports/export.csv", headers=admin_headers).text
    assert client.get("/api/v1/notifications", headers=admin_headers).json()["unread_count"] >= 1
    assert client.get("/api/v1/search", params={"q": "TST"}, headers=admin_headers).status_code == 200

def test_password_reset_and_settings(client, admin_headers):
    token = client.post("/api/v1/auth/forgot-password", json={"email": "admin@zeuspanel.example.com"}).json()["dev_reset_token"]
    assert client.post("/api/v1/auth/reset-password", json={"token": token, "password": "short"}).status_code == 422
    assert client.post("/api/v1/auth/reset-password", json={"token": token, "password": "Admin123!Changed"}).status_code == 204
    login = client.post("/api/v1/auth/login", json={"email": "admin@zeuspanel.example.com", "password": "Admin123!Changed"})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    assert client.patch("/api/v1/settings", json={"allow_registration": False}, headers=headers).status_code == 200

def test_admin_user_crud_and_activation_rules(client, admin_headers):
    created = client.post("/api/v1/users", json={"name": "Managed User", "email": "managed@example.com", "password": "ManagedPass1", "role": "viewer"}, headers=admin_headers)
    assert created.status_code == 201; uid = created.json()["id"]
    assert client.patch(f"/api/v1/users/{uid}", json={"role": "manager", "is_active": False}, headers=admin_headers).status_code == 200
    assert client.delete(f"/api/v1/users/{uid}", headers=admin_headers).status_code == 204

def test_activities_history(client, admin_headers):
    r = client.get("/api/v1/activities", headers=admin_headers)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["total"] >= 1 and body["items"][0]["action"]
    assert client.get("/api/v1/activities").status_code == 401
