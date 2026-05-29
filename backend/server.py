from fastapi import FastAPI, APIRouter, HTTPException, Header, Request, status
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import bcrypt
import jwt as pyjwt
import httpx
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ['JWT_SECRET']
GOOGLE_MAPS_API_KEY = os.environ.get('GOOGLE_MAPS_API_KEY', '')
JWT_ALG = "HS256"
ACCESS_TOKEN_DAYS = 7

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


# ---------- Models ----------
class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class GoogleSessionRequest(BaseModel):
    session_id: str


class UserPublic(BaseModel):
    user_id: str
    email: str
    name: Optional[str] = None
    picture: Optional[str] = None
    provider: str


class AuthResponse(BaseModel):
    token: str
    user: UserPublic


class SiteCreate(BaseModel):
    name: str
    address: str
    lat: float
    lng: float
    category: Optional[str] = "venue"
    description: Optional[str] = None
    google_place_id: Optional[str] = None


class Site(BaseModel):
    site_id: str
    name: str
    address: str
    lat: float
    lng: float
    category: str = "venue"
    description: Optional[str] = None
    google_place_id: Optional[str] = None
    created_by: Optional[str] = None
    created_at: str
    review_count: int = 0
    avg_facilities: Optional[float] = None
    avg_access: Optional[float] = None
    avg_food: Optional[float] = None
    avg_parking: Optional[float] = None
    avg_overall: Optional[float] = None


class PlaceSearchResult(BaseModel):
    place_id: str
    name: str
    address: str
    lat: float
    lng: float
    site_id: Optional[str] = None  # if already imported in DB


class ReviewSection(BaseModel):
    checkboxes: Dict[str, bool] = {}
    rating: int = Field(ge=0, le=5)
    comment: Optional[str] = ""


class ReviewCreate(BaseModel):
    facilities: ReviewSection
    access: ReviewSection
    food: ReviewSection
    parking: ReviewSection
    photos: List[str] = []  # base64 strings


class Review(BaseModel):
    review_id: str
    site_id: str
    user_id: str
    user_name: str
    facilities: ReviewSection
    access: ReviewSection
    food: ReviewSection
    parking: ReviewSection
    photos: List[str] = []
    created_at: str


# ---------- Helpers ----------
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt(rounds=12)).decode('utf-8')


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))
    except Exception:
        return False


def create_jwt(user_id: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=ACCESS_TOKEN_DAYS)).timestamp()),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


async def get_user_by_token(authorization: Optional[str]) -> Optional[dict]:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        return None
    # Try JWT first
    try:
        payload = pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
        user_id = payload.get("sub")
        if user_id:
            user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password_hash": 0})
            if user:
                return user
    except Exception:
        pass
    # Try session_token (Google Auth)
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if session:
        expires_at = session.get("expires_at")
        if isinstance(expires_at, datetime):
            if expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            if expires_at < datetime.now(timezone.utc):
                return None
        user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0, "password_hash": 0})
        return user
    return None


async def require_user(authorization: Optional[str]) -> dict:
    user = await get_user_by_token(authorization)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user


def user_to_public(u: dict) -> UserPublic:
    return UserPublic(
        user_id=u["user_id"],
        email=u["email"],
        name=u.get("name"),
        picture=u.get("picture"),
        provider=u.get("provider", "local"),
    )


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


async def site_with_aggregates(site: dict) -> dict:
    reviews = await db.reviews.find({"site_id": site["site_id"]}, {"_id": 0}).to_list(1000)
    count = len(reviews)
    if count == 0:
        site["review_count"] = 0
        site["avg_facilities"] = None
        site["avg_access"] = None
        site["avg_food"] = None
        site["avg_parking"] = None
        site["avg_overall"] = None
        return site
    sums = {"facilities": 0, "access": 0, "food": 0, "parking": 0}
    counts = {"facilities": 0, "access": 0, "food": 0, "parking": 0}
    for r in reviews:
        for key in sums.keys():
            section = r.get(key) or {}
            rating = section.get("rating", 0) or 0
            if rating > 0:
                sums[key] += rating
                counts[key] += 1

    def avg(k):
        return round(sums[k] / counts[k], 2) if counts[k] > 0 else None

    site["review_count"] = count
    site["avg_facilities"] = avg("facilities")
    site["avg_access"] = avg("access")
    site["avg_food"] = avg("food")
    site["avg_parking"] = avg("parking")
    overall_vals = [v for v in [site["avg_facilities"], site["avg_access"], site["avg_food"], site["avg_parking"]] if v is not None]
    site["avg_overall"] = round(sum(overall_vals) / len(overall_vals), 2) if overall_vals else None
    return site


# ---------- Routes: Auth ----------
@api_router.post("/auth/register", response_model=AuthResponse)
async def register(body: RegisterRequest):
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    user_doc = {
        "user_id": user_id,
        "email": body.email.lower(),
        "name": body.name or body.email.split("@")[0],
        "picture": None,
        "provider": "local",
        "password_hash": hash_password(body.password),
        "created_at": now_iso(),
    }
    await db.users.insert_one(user_doc)
    token = create_jwt(user_id)
    return AuthResponse(token=token, user=user_to_public(user_doc))


@api_router.post("/auth/login", response_model=AuthResponse)
async def login(body: LoginRequest):
    user = await db.users.find_one({"email": body.email.lower(), "provider": "local"})
    if not user or not user.get("password_hash"):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    if not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    token = create_jwt(user["user_id"])
    return AuthResponse(token=token, user=user_to_public(user))


@api_router.post("/auth/google/session", response_model=AuthResponse)
async def google_session(body: GoogleSessionRequest):
    # Fetch Google session data from Emergent
    async with httpx.AsyncClient(timeout=15) as http:
        try:
            resp = await http.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": body.session_id},
            )
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"Auth provider error: {e}")
    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid Google session")
    data = resp.json()
    email = (data.get("email") or "").lower()
    name = data.get("name")
    picture = data.get("picture")
    session_token = data.get("session_token")
    if not email or not session_token:
        raise HTTPException(status_code=502, detail="Bad session data")

    # Upsert user by email
    user = await db.users.find_one({"email": email})
    if not user:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        user_doc = {
            "user_id": user_id,
            "email": email,
            "name": name or email.split("@")[0],
            "picture": picture,
            "provider": "google",
            "password_hash": None,
            "created_at": now_iso(),
        }
        await db.users.insert_one(user_doc)
        user = user_doc
    else:
        # Update picture/name if missing
        updates = {}
        if not user.get("name") and name:
            updates["name"] = name
        if not user.get("picture") and picture:
            updates["picture"] = picture
        if updates:
            await db.users.update_one({"user_id": user["user_id"]}, {"$set": updates})
            user.update(updates)

    # Store session
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    await db.user_sessions.update_one(
        {"session_token": session_token},
        {"$set": {
            "session_token": session_token,
            "user_id": user["user_id"],
            "expires_at": expires_at,
            "created_at": datetime.now(timezone.utc),
        }},
        upsert=True,
    )
    return AuthResponse(token=session_token, user=user_to_public(user))


@api_router.get("/auth/me", response_model=UserPublic)
async def me(authorization: Optional[str] = Header(None)):
    user = await require_user(authorization)
    return user_to_public(user)


@api_router.post("/auth/logout")
async def logout(authorization: Optional[str] = Header(None)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        await db.user_sessions.delete_one({"session_token": token})
    return {"ok": True}


# ---------- Routes: Sites ----------
@api_router.get("/sites", response_model=List[Site])
async def list_sites():
    sites = await db.sites.find({}, {"_id": 0}).to_list(2000)
    enriched = [await site_with_aggregates(s) for s in sites]
    return [Site(**s) for s in enriched]


@api_router.get("/sites/{site_id}", response_model=Site)
async def get_site(site_id: str):
    site = await db.sites.find_one({"site_id": site_id}, {"_id": 0})
    if not site:
        raise HTTPException(status_code=404, detail="Site not found")
    site = await site_with_aggregates(site)
    return Site(**site)


@api_router.post("/sites", response_model=Site)
async def create_site(body: SiteCreate, authorization: Optional[str] = Header(None)):
    user = await require_user(authorization)
    # If google_place_id provided and exists, return existing site instead of duplicating
    if body.google_place_id:
        existing = await db.sites.find_one({"google_place_id": body.google_place_id}, {"_id": 0})
        if existing:
            existing = await site_with_aggregates(existing)
            return Site(**existing)
    site_id = f"site_{uuid.uuid4().hex[:12]}"
    site_doc = {
        "site_id": site_id,
        "name": body.name,
        "address": body.address,
        "lat": body.lat,
        "lng": body.lng,
        "category": body.category or "venue",
        "description": body.description,
        "google_place_id": body.google_place_id,
        "created_by": user["user_id"],
        "created_at": now_iso(),
    }
    await db.sites.insert_one(site_doc)
    site_doc.pop("_id", None)
    site_doc = await site_with_aggregates(site_doc)
    return Site(**site_doc)


# ---------- Routes: Google Places Search ----------
@api_router.get("/places/search", response_model=List[PlaceSearchResult])
async def places_search(
    q: str,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
):
    """Proxy to Google Places Text Search (New). Returns up to 8 results."""
    if not GOOGLE_MAPS_API_KEY:
        raise HTTPException(status_code=500, detail="Google Maps API key not configured")
    if not q or not q.strip():
        return []
    body: Dict[str, Any] = {"textQuery": q.strip(), "maxResultCount": 8}
    if lat is not None and lng is not None:
        body["locationBias"] = {
            "circle": {"center": {"latitude": lat, "longitude": lng}, "radius": 50000}
        }
    headers = {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": GOOGLE_MAPS_API_KEY,
        "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location",
    }
    async with httpx.AsyncClient(timeout=15) as http:
        try:
            resp = await http.post(
                "https://places.googleapis.com/v1/places:searchText",
                json=body,
                headers=headers,
            )
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"Places API error: {e}")
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail=f"Places API HTTP {resp.status_code}: {resp.text[:200]}")
    data = resp.json()
    places = data.get("places", []) or []
    # Pre-compute which already exist in DB
    place_ids = [p.get("id") for p in places if p.get("id")]
    existing = {}
    if place_ids:
        async for s in db.sites.find({"google_place_id": {"$in": place_ids}}, {"_id": 0, "site_id": 1, "google_place_id": 1}):
            existing[s["google_place_id"]] = s["site_id"]
    results: List[PlaceSearchResult] = []
    for p in places:
        loc = p.get("location") or {}
        pid = p.get("id")
        name = (p.get("displayName") or {}).get("text") or ""
        addr = p.get("formattedAddress") or ""
        plat = loc.get("latitude")
        plng = loc.get("longitude")
        if not (pid and name and plat is not None and plng is not None):
            continue
        results.append(PlaceSearchResult(
            place_id=pid,
            name=name,
            address=addr,
            lat=plat,
            lng=plng,
            site_id=existing.get(pid),
        ))
    return results


class PlaceImportRequest(BaseModel):
    place_id: str


@api_router.post("/places/import", response_model=Site)
async def places_import(body: PlaceImportRequest, authorization: Optional[str] = Header(None)):
    """Look up a Google place by place_id and create (or return existing) site."""
    user = await require_user(authorization)
    if not body.place_id:
        raise HTTPException(status_code=400, detail="place_id required")
    # Return existing if any
    existing = await db.sites.find_one({"google_place_id": body.place_id}, {"_id": 0})
    if existing:
        existing = await site_with_aggregates(existing)
        return Site(**existing)
    if not GOOGLE_MAPS_API_KEY:
        raise HTTPException(status_code=500, detail="Google Maps API key not configured")
    headers = {
        "X-Goog-Api-Key": GOOGLE_MAPS_API_KEY,
        "X-Goog-FieldMask": "id,displayName,formattedAddress,location",
    }
    async with httpx.AsyncClient(timeout=15) as http:
        try:
            resp = await http.get(
                f"https://places.googleapis.com/v1/places/{body.place_id}",
                headers=headers,
            )
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"Places API error: {e}")
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail=f"Places API HTTP {resp.status_code}: {resp.text[:200]}")
    data = resp.json()
    loc = data.get("location") or {}
    name = (data.get("displayName") or {}).get("text") or "Unknown place"
    addr = data.get("formattedAddress") or ""
    plat = loc.get("latitude")
    plng = loc.get("longitude")
    if plat is None or plng is None:
        raise HTTPException(status_code=502, detail="Place missing coordinates")
    site_id = f"site_{uuid.uuid4().hex[:12]}"
    site_doc = {
        "site_id": site_id,
        "name": name,
        "address": addr,
        "lat": plat,
        "lng": plng,
        "category": "venue",
        "description": None,
        "google_place_id": body.place_id,
        "created_by": user["user_id"],
        "created_at": now_iso(),
    }
    await db.sites.insert_one(site_doc)
    site_doc.pop("_id", None)
    site_doc = await site_with_aggregates(site_doc)
    return Site(**site_doc)


# ---------- Routes: Reviews ----------
@api_router.get("/sites/{site_id}/reviews", response_model=List[Review])
async def list_reviews(site_id: str):
    reviews = await db.reviews.find({"site_id": site_id}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return [Review(**r) for r in reviews]


@api_router.post("/sites/{site_id}/reviews", response_model=Review)
async def add_review(site_id: str, body: ReviewCreate, authorization: Optional[str] = Header(None)):
    user = await require_user(authorization)
    site = await db.sites.find_one({"site_id": site_id}, {"_id": 0})
    if not site:
        raise HTTPException(status_code=404, detail="Site not found")
    review_id = f"rev_{uuid.uuid4().hex[:12]}"
    review_doc = {
        "review_id": review_id,
        "site_id": site_id,
        "user_id": user["user_id"],
        "user_name": user.get("name") or user["email"].split("@")[0],
        "facilities": body.facilities.dict(),
        "access": body.access.dict(),
        "food": body.food.dict(),
        "parking": body.parking.dict(),
        "photos": body.photos,
        "created_at": now_iso(),
    }
    await db.reviews.insert_one(review_doc)
    review_doc.pop("_id", None)
    return Review(**review_doc)


# ---------- Seed ----------
SEED_SITES = [
    {
        "name": "The British Museum",
        "address": "Great Russell St, London WC1B 3DG",
        "lat": 51.5194,
        "lng": -0.1270,
        "category": "attraction",
        "description": "World-renowned museum with extensive collections.",
    },
    {
        "name": "Tate Modern",
        "address": "Bankside, London SE1 9TG",
        "lat": 51.5076,
        "lng": -0.0994,
        "category": "attraction",
        "description": "Contemporary art museum on the South Bank.",
    },
    {
        "name": "Borough Market",
        "address": "8 Southwark St, London SE1 1TL",
        "lat": 51.5055,
        "lng": -0.0911,
        "category": "food",
        "description": "Historic food market with diverse stalls.",
    },
    {
        "name": "Royal Albert Hall",
        "address": "Kensington Gore, London SW7 2AP",
        "lat": 51.5009,
        "lng": -0.1773,
        "category": "venue",
        "description": "Iconic concert hall in South Kensington.",
    },
    {
        "name": "Covent Garden Market",
        "address": "Covent Garden, London WC2E 8RF",
        "lat": 51.5117,
        "lng": -0.1240,
        "category": "shopping",
        "description": "Historic market and shopping district.",
    },
]


async def seed_sites():
    count = await db.sites.count_documents({})
    if count > 0:
        return
    for s in SEED_SITES:
        site_id = f"site_{uuid.uuid4().hex[:12]}"
        doc = {
            "site_id": site_id,
            "created_by": None,
            "created_at": now_iso(),
            **s,
        }
        await db.sites.insert_one(doc)
    logger.info("Seeded %d sites", len(SEED_SITES))


@app.on_event("startup")
async def startup_event():
    try:
        await db.users.create_index("email", unique=True)
        await db.users.create_index("user_id", unique=True)
        await db.user_sessions.create_index("session_token", unique=True)
        await db.user_sessions.create_index("user_id")
        await db.user_sessions.create_index("expires_at", expireAfterSeconds=0)
        await db.sites.create_index("site_id", unique=True)
        await db.sites.create_index(
            "google_place_id",
            unique=True,
            partialFilterExpression={"google_place_id": {"$type": "string"}},
        )
        await db.reviews.create_index("review_id", unique=True)
        await db.reviews.create_index("site_id")
    except Exception as e:
        logger.error("Index creation error: %s", e)
    await seed_sites()


@api_router.get("/")
async def root():
    return {"message": "AccessMap API", "status": "ok"}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
