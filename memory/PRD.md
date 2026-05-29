# AccessMap - Product Requirements Document

## Vision
A mobile-first, accessibility-focused map app that lets users discover places, view detailed accessibility ratings, and contribute reviews to help others find truly accessible venues.

## Core Features (MVP)
1. **Authentication**
   - Email/password (JWT, bcrypt)
   - Google sign-in via Emergent-managed OAuth
2. **Interactive Map**
   - Google Maps integration via WebView
   - Marker pins showing aggregated star ratings
   - Default location: user's geolocation, fallback to London
3. **Search**
   - Live local search across mapped places (name + address)
4. **Site Detail**
   - Aggregated overall + per-category star ratings (Facilities, Access, Food & Dining, Parking)
   - Detailed reviews with checkbox features, comments, photos
5. **Add Missing Site**
   - Pin-drop on map + name/address/description form
6. **Add Review**
   - Accordion-style form with 4 categories
   - Each category: checkboxes (per spec), 1–5 star rating, optional comment
   - Optional photo attachments (up to 6, stored as base64)

## Accessibility (WCAG 2.1 AA)
- 48px+ minimum touch targets
- High contrast text (≥4.5:1)
- Semantic accessibility labels, roles, and states for all interactive elements
- Screen reader friendly (testID + accessibilityLabel)

## Tech Stack
- **Frontend**: Expo SDK 54, React Native, Expo Router, expo-secure-store, expo-image-picker, react-native-webview
- **Backend**: FastAPI, motor (async MongoDB), bcrypt, PyJWT, httpx
- **DB**: MongoDB (users, user_sessions, sites, reviews)
- **Maps**: Google Maps JS API via WebView (cross-platform)

## Seeded Data
5 London venues seeded on backend startup:
1. The British Museum
2. Tate Modern
3. Borough Market
4. Royal Albert Hall
5. Covent Garden Market

## API Endpoints
- POST /api/auth/register
- POST /api/auth/login
- POST /api/auth/google/session
- GET  /api/auth/me
- POST /api/auth/logout
- GET  /api/sites
- POST /api/sites (idempotent on google_place_id)
- GET  /api/sites/{id}
- GET  /api/sites/{id}/reviews
- POST /api/sites/{id}/reviews
- GET  /api/places/search?q=...&lat=&lng= (Google Places Text Search proxy)

## Smart Business Enhancement
**Community contribution loop**: Each review aggregates real-time and instantly updates marker ratings on the map, creating a flywheel where contributors immediately see their impact—driving repeat engagement and viral sharing among accessibility advocacy communities.
