// When this sign-in runs out. The server alone decides whether a token is valid; this only lets the
// app go straight to the sign-in page instead of first sending a page's worth of requests that are
// bound to be refused. The end is worked out from the token's lifetime and this device's own clock at
// sign-in, so a phone whose clock is wrong isn't signed out early.
const UNTIL_KEY = "pt_session_until";

const readToken = (token) => {
  try {
    return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return null;
  }
};

export function startSession(token) {
  const { exp, iat } = readToken(token) || {};
  try {
    if (exp > iat) localStorage.setItem(UNTIL_KEY, String(Date.now() + (exp - iat) * 1000));
    else localStorage.removeItem(UNTIL_KEY);
  } catch {
    /* storage blocked */
  }
}

// false when unknown (signed in before this existed): the server's answer decides then
export function sessionExpired() {
  try {
    const until = Number(localStorage.getItem(UNTIL_KEY));
    return !!until && !!localStorage.getItem("token") && Date.now() >= until;
  } catch {
    return false;
  }
}

export function savedToken() {
  try {
    return localStorage.getItem("token") || "";
  } catch {
    return ""; // storage blocked
  }
}

export function clearSession() {
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("auth_user");
    localStorage.removeItem(UNTIL_KEY);
    sessionStorage.removeItem("auth_user");
  } catch {
    /* ignore */
  }
}
