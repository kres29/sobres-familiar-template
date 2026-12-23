import type { AuthUser } from "../types/finance";

export const GOOGLE_DRIVE_FILE_SCOPE =
  "https://www.googleapis.com/auth/drive.file";

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsGlobal {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (resp: GisTokenResponse) => void;
        error_callback?: (err: { type?: string; message?: string }) => void;
      }) => GisTokenClient;
    };
  };
}

export class AuthExpiredError extends Error {
  constructor(message = "Tu sesión de Google ha caducado. Reconecta para guardar o actualizar.") {
    super(message);
    this.name = "AuthExpiredError";
  }
}

// El access_token vive ÚNICAMENTE en memoria (nunca en localStorage ni cookies).
let inMemoryToken: string | null = null;
let inMemoryExpiresAt = 0;

export function getConfiguredClientId(): string {
  return (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
}

export function isGoogleAuthConfigured(): boolean {
  const id = getConfiguredClientId();
  return Boolean(id && !id.includes("tu-client-id"));
}

export function getAccessToken(): string | null {
  if (!inMemoryToken) return null;
  if (Date.now() >= inMemoryExpiresAt) {
    return null;
  }
  return inMemoryToken;
}

export function isTokenExpiringSoon(thresholdMs = 120_000): boolean {
  if (!inMemoryToken) return true;
  return Date.now() >= inMemoryExpiresAt - thresholdMs;
}

export function clearAccessToken(): void {
  inMemoryToken = null;
  inMemoryExpiresAt = 0;
}

export function isGisLoaded(): boolean {
  const win = window as unknown as { google?: GoogleAccountsGlobal };
  return Boolean(win.google?.accounts?.oauth2?.initTokenClient);
}

export function waitForGis(timeoutMs = 6000): Promise<void> {
  if (isGisLoaded()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = window.setInterval(() => {
      if (isGisLoaded()) {
        window.clearInterval(timer);
        resolve();
      } else if (Date.now() - start >= timeoutMs) {
        window.clearInterval(timer);
        reject(
          new Error(
            "No se pudo cargar Google Identity Services. Revisa tu conexión o bloqueadores."
          )
        );
      }
    }, 100);
  });
}

export async function requestGoogleAccessToken(
  prompt: "" | "consent" | "select_account" = ""
): Promise<string> {
  const clientId = getConfiguredClientId();
  if (!clientId || clientId.includes("tu-client-id")) {
    throw new Error(
      "Falta configurar VITE_GOOGLE_CLIENT_ID en .env antes de usar el acceso con Google."
    );
  }

  await waitForGis();
  const win = window as unknown as { google?: GoogleAccountsGlobal };
  const oauth2 = win.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error("Google Identity Services no está disponible.");
  }

  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: `${GOOGLE_DRIVE_FILE_SCOPE} openid email profile`,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(
              resp.error_description ||
                resp.error ||
                "No se obtuvo permiso de Google."
            )
          );
          return;
        }
        inMemoryToken = resp.access_token;
        const expiresSec = Number(resp.expires_in) || 3500;
        inMemoryExpiresAt = Date.now() + expiresSec * 1000;
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(
          new Error(
            err?.message ||
              (err?.type === "popup_closed"
                ? "Ventana de Google cerrada antes de completar el acceso."
                : "No se pudo abrir la ventana de Google. En Safari iOS pulsa Reconectar.")
          )
        );
      },
    });
    client.requestAccessToken({ prompt });
  });
}

export async function fetchGoogleUserProfile(token: string): Promise<AuthUser> {
  try {
    const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        email?: string;
        name?: string;
        picture?: string;
      };
      const email = data.email || "usuario@google";
      const name = data.name || email.split("@")[0];
      return { email, name, person: "Yo", picture: data.picture };
    }
  } catch {
    // Continuar con perfil genérico si falla el fetch de userinfo.
  }
  return { email: "usuario@google", name: "Usuario", person: "Yo" };
}

export async function authorizedFetch(
  url: string,
  init: RequestInit = {}
): Promise<Response> {
  const token = getAccessToken();
  if (!token) {
    throw new AuthExpiredError();
  }
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearAccessToken();
    throw new AuthExpiredError();
  }
  return res;
}
