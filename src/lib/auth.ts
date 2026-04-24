// Client-side authentication helpers.
//
// SECURITY: These helpers are UX-only. They must NOT be the source of truth
// for authorization — a client-controlled flag can be trivially set by the
// user (e.g. `sessionStorage.setItem("isLoggedIn","true")` in DevTools).
// When a backend is introduced, replace these with calls that verify an
// HttpOnly, Secure, SameSite=Strict session cookie or a signed JWT.

const AUTH_FLAG_KEY = "isLoggedIn";
const USER_KEY = "user";

export const isAuthenticated = (): boolean => {
  try {
    return sessionStorage.getItem(AUTH_FLAG_KEY) === "true";
  } catch {
    return false;
  }
};

export const clearAuth = (): void => {
  try {
    sessionStorage.removeItem(AUTH_FLAG_KEY);
    sessionStorage.removeItem(USER_KEY);
    // Clean up any legacy localStorage values from earlier versions.
    localStorage.removeItem(AUTH_FLAG_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // ignore storage errors (private mode, etc.)
  }
};
