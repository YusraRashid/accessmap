"""AccessMap backend API regression tests."""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://accessmap-12.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

TS = int(time.time())
NEW_EMAIL = f"qa+{TS}@accessmap.app"
NEW_PASSWORD = "TestPass1234!"
NEW_NAME = "QA Tester"

SEED_EMAIL = "test@accessmap.app"
SEED_PASSWORD = "testpass123"


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def state():
    return {}


# ---------- Health ----------
def test_root(session):
    r = session.get(f"{API}/")
    assert r.status_code == 200
    assert r.json().get("status") == "ok"


# ---------- Sites listing (seeded) ----------
def test_list_sites_has_seed(session, state):
    r = session.get(f"{API}/sites")
    assert r.status_code == 200, r.text
    data = r.json()
    assert isinstance(data, list)
    assert len(data) >= 5, f"Expected >=5 seeded sites, got {len(data)}"
    s0 = data[0]
    for f in ["site_id", "name", "address", "lat", "lng", "category",
              "review_count", "avg_facilities", "avg_access",
              "avg_food", "avg_parking", "avg_overall"]:
        assert f in s0, f"missing field {f}"
    # Aggregates should be None for fresh seeded sites that have no reviews
    fresh = [s for s in data if s["review_count"] == 0]
    if fresh:
        assert fresh[0]["avg_overall"] is None
        assert fresh[0]["avg_facilities"] is None
    state["sites"] = data
    state["seed_site_id"] = data[0]["site_id"]


# ---------- Auth: register ----------
def test_register_new_user(session, state):
    r = session.post(f"{API}/auth/register",
                     json={"email": NEW_EMAIL, "password": NEW_PASSWORD, "name": NEW_NAME})
    assert r.status_code == 200, r.text
    body = r.json()
    assert "token" in body and body["token"]
    assert body["user"]["email"] == NEW_EMAIL.lower()
    assert body["user"]["provider"] == "local"
    assert body["user"]["name"] == NEW_NAME
    state["token"] = body["token"]
    state["user_id"] = body["user"]["user_id"]


def test_register_duplicate_email(session, state):
    r = session.post(f"{API}/auth/register",
                     json={"email": NEW_EMAIL, "password": NEW_PASSWORD})
    assert r.status_code == 400


# ---------- Auth: login ----------
def test_login_seed_user(session, state):
    r = session.post(f"{API}/auth/login",
                     json={"email": SEED_EMAIL, "password": SEED_PASSWORD})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["user"]["email"] == SEED_EMAIL
    assert "token" in body and body["token"]
    state["seed_token"] = body["token"]


def test_login_wrong_password(session):
    r = session.post(f"{API}/auth/login",
                     json={"email": SEED_EMAIL, "password": "wrong-pass-xx"})
    assert r.status_code == 401


# ---------- Auth: me ----------
def test_me_with_token(session, state):
    h = {"Authorization": f"Bearer {state['token']}"}
    r = session.get(f"{API}/auth/me", headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["email"] == NEW_EMAIL.lower()
    assert body["user_id"] == state["user_id"]


def test_me_without_token(session):
    r = session.get(f"{API}/auth/me")
    assert r.status_code == 401


def test_me_with_bad_token(session):
    r = session.get(f"{API}/auth/me", headers={"Authorization": "Bearer not-a-token"})
    assert r.status_code == 401


# ---------- Sites: protected create ----------
def test_create_site_requires_auth(session):
    r = session.post(f"{API}/sites", json={
        "name": "Unauthorized Place", "address": "X", "lat": 1.0, "lng": 1.0
    })
    assert r.status_code == 401


def test_create_site_authed(session, state):
    h = {"Authorization": f"Bearer {state['token']}"}
    payload = {
        "name": f"TEST_QA Place {TS}",
        "address": "1 QA St, London E1 1AA",
        "lat": 51.51,
        "lng": -0.12,
        "category": "venue",
        "description": "Auto-created by tests"
    }
    r = session.post(f"{API}/sites", json=payload, headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["name"] == payload["name"]
    assert body["lat"] == payload["lat"]
    assert body["review_count"] == 0
    assert body["avg_overall"] is None
    state["new_site_id"] = body["site_id"]

    # GET to verify persistence
    g = session.get(f"{API}/sites/{body['site_id']}")
    assert g.status_code == 200
    assert g.json()["name"] == payload["name"]


def test_get_site_not_found(session):
    r = session.get(f"{API}/sites/site_nonexistent_xxx")
    assert r.status_code == 404


# ---------- Reviews ----------
def _review_payload(rating_overrides=None):
    base = {
        "facilities": {"checkboxes": {"accessible_toilet": True, "step_free": True}, "rating": 5, "comment": "Great facilities"},
        "access":     {"checkboxes": {"ramp": True, "lift": False}, "rating": 4, "comment": "Mostly accessible"},
        "food":       {"checkboxes": {"menu_braille": False}, "rating": 3, "comment": ""},
        "parking":    {"checkboxes": {"disabled_bays": True}, "rating": 4, "comment": "Two bays"},
        "photos": []
    }
    if rating_overrides:
        for k, v in rating_overrides.items():
            base[k]["rating"] = v
    return base


def test_create_review_requires_auth(session, state):
    sid = state["new_site_id"]
    r = session.post(f"{API}/sites/{sid}/reviews", json=_review_payload())
    assert r.status_code == 401


def test_create_review_authed(session, state):
    h = {"Authorization": f"Bearer {state['token']}"}
    sid = state["new_site_id"]
    payload = _review_payload()
    r = session.post(f"{API}/sites/{sid}/reviews", json=payload, headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["site_id"] == sid
    assert body["facilities"]["rating"] == 5
    assert body["access"]["rating"] == 4
    assert body["facilities"]["checkboxes"]["accessible_toilet"] is True
    state["review_id"] = body["review_id"]


def test_site_aggregates_after_review(session, state):
    sid = state["new_site_id"]
    r = session.get(f"{API}/sites/{sid}")
    assert r.status_code == 200, r.text
    s = r.json()
    assert s["review_count"] == 1
    assert s["avg_facilities"] == 5.0
    assert s["avg_access"] == 4.0
    assert s["avg_food"] == 3.0
    assert s["avg_parking"] == 4.0
    # avg_overall = (5+4+3+4)/4 = 4.0
    assert s["avg_overall"] == 4.0


def test_add_second_review_updates_aggregates(session, state):
    h = {"Authorization": f"Bearer {state['token']}"}
    sid = state["new_site_id"]
    payload = _review_payload(rating_overrides={"facilities": 3, "access": 2, "food": 1, "parking": 2})
    r = session.post(f"{API}/sites/{sid}/reviews", json=payload, headers=h)
    assert r.status_code == 200, r.text
    g = session.get(f"{API}/sites/{sid}").json()
    assert g["review_count"] == 2
    assert g["avg_facilities"] == 4.0  # (5+3)/2
    assert g["avg_access"] == 3.0
    assert g["avg_food"] == 2.0
    assert g["avg_parking"] == 3.0
    assert g["avg_overall"] == 3.0


def test_list_reviews(session, state):
    sid = state["new_site_id"]
    r = session.get(f"{API}/sites/{sid}/reviews")
    assert r.status_code == 200
    arr = r.json()
    assert len(arr) == 2
    r0 = arr[0]
    for k in ["facilities", "access", "food", "parking"]:
        assert k in r0
        assert "rating" in r0[k]
        assert "checkboxes" in r0[k]


def test_review_on_nonexistent_site(session, state):
    h = {"Authorization": f"Bearer {state['token']}"}
    r = session.post(f"{API}/sites/site_does_not_exist/reviews",
                     json=_review_payload(), headers=h)
    assert r.status_code == 404


# ---------- Logout ----------
def test_logout(session, state):
    h = {"Authorization": f"Bearer {state['token']}"}
    r = session.post(f"{API}/auth/logout", headers=h)
    assert r.status_code == 200
    # JWT still valid (logout only invalidates google sessions); ensure /me still works
    r2 = session.get(f"{API}/auth/me", headers=h)
    assert r2.status_code == 200
