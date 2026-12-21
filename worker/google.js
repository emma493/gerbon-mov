// Firestore REST client for the Worker, signed in as a service account.
// No npm packages needed: the login token is signed with the built-in WebCrypto.

const enc8 = new TextEncoder();
const b64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const pemToDer = (pem) => {
  const bin = atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, ""));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0)).buffer;
};

let cached = { token: null, exp: 0 };
async function accessToken(env) {
  const now = Math.floor(Date.now() / 1000);
  if (cached.token && now < cached.exp - 60) return cached.token;
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const key = await crypto.subtle.importKey("pkcs8", pemToDer(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const head = b64url(enc8.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claim = b64url(enc8.encode(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  })));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc8.encode(`${head}.${claim}`));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${head}.${claim}.${b64url(sig)}`,
    }),
  });
  if (!res.ok) throw new Error("Google token error " + res.status);
  const data = await res.json();
  cached = { token: data.access_token, exp: now + data.expires_in };
  return cached.token;
}

/* Firestore value conversion */
const enc = (v) =>
  v === null || v === undefined ? { nullValue: null }
  : v instanceof Date ? { timestampValue: v.toISOString() }
  : typeof v === "boolean" ? { booleanValue: v }
  : Number.isInteger(v) ? { integerValue: String(v) }
  : typeof v === "number" ? { doubleValue: v }
  : typeof v === "string" ? { stringValue: v }
  : { mapValue: { fields: encFields(v) } };
const encFields = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)]));

export function firestore(env) {
  const root = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  const name = (path) => `${root}/${path}`;

  async function call(url, body) {
    const res = await fetch("https://firestore.googleapis.com/v1/" + url, {
      method: "POST",
      headers: { Authorization: "Bearer " + (await accessToken(env)), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = new Error(`Firestore ${res.status}: ${await res.text()}`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  return {
    // Fails with status 409 if the document already exists (this is how "count once" works)
    create: (path, data) => ({ update: { name: name(path), fields: encFields(data) }, currentDocument: { exists: false } }),
    // Creates or replaces the whole document
    set: (path, data) => ({ update: { name: name(path), fields: encFields(data) } }),
    // Adds amounts to counters, creating the document if needed. amounts: { visitors: 1, "countries.GH": 1 }
    inc: (path, data, amounts) => ({
      update: { name: name(path), fields: encFields(data) },
      updateMask: { fieldPaths: Object.keys(data) },
      updateTransforms: Object.entries(amounts).map(([fieldPath, n]) => ({ fieldPath, increment: { integerValue: String(n) } })),
    }),
    commit: (writes) => call(root + ":commit", { writes }),
  };
}
