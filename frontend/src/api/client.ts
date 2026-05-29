import { storage } from "@/src/utils/storage";

const BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL;
const TOKEN_KEY = "accessmap_auth_token";

export async function getToken(): Promise<string | null> {
  return (await storage.secureGet(TOKEN_KEY, "")) || null;
}

export async function setToken(token: string): Promise<void> {
  await storage.secureSet(TOKEN_KEY, token);
}

export async function clearToken(): Promise<void> {
  await storage.secureRemove(TOKEN_KEY);
}

async function request<T = any>(
  path: string,
  options: { method?: string; body?: any; auth?: boolean } = {}
): Promise<T> {
  const { method = "GET", body, auth = false } = options;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (auth) {
    const token = await getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(`${BASE_URL}/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      detail = data.detail || detail;
    } catch {}
    throw new Error(detail);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  register: (email: string, password: string, name?: string) =>
    request<{ token: string; user: any }>("/auth/register", {
      method: "POST",
      body: { email, password, name },
    }),
  login: (email: string, password: string) =>
    request<{ token: string; user: any }>("/auth/login", {
      method: "POST",
      body: { email, password },
    }),
  googleSession: (session_id: string) =>
    request<{ token: string; user: any }>("/auth/google/session", {
      method: "POST",
      body: { session_id },
    }),
  me: () => request<any>("/auth/me", { auth: true }),
  logout: () => request("/auth/logout", { method: "POST", auth: true }),
  listSites: () => request<any[]>("/sites"),
  getSite: (id: string) => request<any>(`/sites/${id}`),
  createSite: (data: any) =>
    request<any>("/sites", { method: "POST", body: data, auth: true }),
  searchPlaces: (q: string, lat?: number, lng?: number) => {
    const params = new URLSearchParams({ q });
    if (lat != null && lng != null) {
      params.set("lat", String(lat));
      params.set("lng", String(lng));
    }
    return request<any[]>(`/places/search?${params.toString()}`);
  },
  importPlace: (place_id: string) =>
    request<any>("/places/import", {
      method: "POST",
      body: { place_id },
      auth: true,
    }),
  listReviews: (siteId: string) =>
    request<any[]>(`/sites/${siteId}/reviews`),
  addReview: (siteId: string, data: any) =>
    request<any>(`/sites/${siteId}/reviews`, {
      method: "POST",
      body: data,
      auth: true,
    }),
};
