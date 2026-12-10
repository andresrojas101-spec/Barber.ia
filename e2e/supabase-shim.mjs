// Servidor de pruebas que imita la API de Supabase (Auth + PostgREST) sobre un
// Postgres local con las migraciones reales. Aplica RLS igual que Supabase:
// cada consulta corre con el rol `anon`/`authenticated` y el `sub` del JWT.
// Solo para pruebas E2E; NO se usa en producción.
//
// Uso: E2E_DATABASE_URL=postgres://... SHIM_PORT=54399 node e2e/start-shim.mjs
import http from "node:http";
import crypto from "node:crypto";
import pg from "pg";

const PORT = Number(process.env.SHIM_PORT ?? 54399);
const SECRET = "secreto-solo-para-pruebas-e2e";
export const TEST_PASSWORD = "Prueba123*";

const pool = new pg.Pool({
  connectionString: process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL,
  max: 10,
});

// --- JWT HS256 ------------------------------------------------------------------
const b64 = (s) => Buffer.from(s).toString("base64url");
export function signJwt(payload) {
  const head = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64(JSON.stringify(payload));
  const sig = crypto.createHmac("sha256", SECRET).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}
function verifyJwt(token) {
  const [head, body, sig] = (token ?? "").split(".");
  if (!sig) return null;
  const good = crypto.createHmac("sha256", SECRET).update(`${head}.${body}`).digest("base64url");
  if (good !== sig) return null;
  const claims = JSON.parse(Buffer.from(body, "base64url").toString());
  if (claims.exp && claims.exp < Date.now() / 1000) return null;
  return claims;
}
const far = Math.floor(Date.now() / 1000) + 10 * 365 * 86400;
export const ANON_KEY = signJwt({ role: "anon", iss: "e2e", exp: far });
export const SERVICE_KEY = signJwt({ role: "service_role", iss: "e2e", exp: far });

// --- Relaciones (FK) para los "embeds" de PostgREST ----------------------------
let fks = [];
async function loadFks() {
  const { rows } = await pool.query(`
    select tc.relname as tbl, a.attname as col, rc.relname as ref, ra.attname as refcol
    from pg_constraint c
    join pg_class tc on tc.oid = c.conrelid
    join pg_class rc on rc.oid = c.confrelid
    join pg_namespace n on n.oid = tc.relnamespace and n.nspname = 'public'
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    join pg_attribute ra on ra.attrelid = c.confrelid and ra.attnum = c.confkey[1]
    where c.contype = 'f' and array_length(c.conkey, 1) = 1`);
  fks = rows;
}

const ident = (s) => {
  if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw httpError(400, `identificador inválido: ${s}`);
  return `"${s}"`;
};
function httpError(status, message, code = "PGRST100") {
  return Object.assign(new Error(message), { status, code });
}

// "a, b, alias:tabla(c, d), tabla(count)" → árbol
function parseSelect(src) {
  const items = [];
  let i = 0;
  const s = src.replace(/\s+/g, "");
  function parseList() {
    const out = [];
    while (i < s.length && s[i] !== ")") {
      let tok = "";
      while (i < s.length && !",()".includes(s[i])) tok += s[i++];
      if (s[i] === "(") {
        i++;
        const children = parseList();
        i++; // ")"
        const [alias, rel] = tok.includes(":") ? tok.split(":") : [tok, tok];
        out.push({ embed: rel.split("!")[0], alias, children });
      } else if (tok) {
        const [alias, col] = tok.includes(":") ? tok.split(":") : [tok, tok];
        out.push({ col, alias });
      }
      if (s[i] === ",") i++;
    }
    return out;
  }
  items.push(...parseList());
  return items;
}

let aliasN = 0;
function selectSql(table, items, t) {
  const cols = [];
  for (const it of items) {
    if (it.col === "*") cols.push(`${t}.*`);
    else if (it.col === "count" && !it.embed) cols.push(`count(*) over () as count`);
    else if (it.col) cols.push(`${t}.${ident(it.col)} as ${ident(it.alias)}`);
    else cols.push(`${embedSql(table, it, t)} as ${ident(it.alias)}`);
  }
  return cols.join(", ");
}
function embedSql(parent, it, t) {
  const n = `e${++aliasN}`;
  const manyToOne = fks.filter((f) => f.tbl === parent && f.ref === it.embed);
  const oneToMany = fks.filter((f) => f.tbl === it.embed && f.ref === parent);
  if (manyToOne.length) {
    const f = manyToOne[0];
    return `(select row_to_json(x) from (select ${selectSql(it.embed, it.children, n)} from public.${ident(it.embed)} ${n} where ${n}.${ident(f.refcol)} = ${t}.${ident(f.col)}) x)`;
  }
  if (oneToMany.length) {
    const f = oneToMany[0];
    const where = `${n}.${ident(f.col)} = ${t}.${ident(f.refcol)}`;
    if (it.children.length === 1 && it.children[0].col === "count")
      return `(select json_build_array(json_build_object('count', count(*))) from public.${ident(it.embed)} ${n} where ${where})`;
    return `(select coalesce(json_agg(x), '[]'::json) from (select ${selectSql(it.embed, it.children, n)} from public.${ident(it.embed)} ${n} where ${where}) x)`;
  }
  throw httpError(400, `sin relación entre ${parent} y ${it.embed}`, "PGRST200");
}

const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
function splitList(v) {
  // "(a,\"b,c\",d)" → ["a", "b,c", "d"]
  const inner = v.replace(/^\(/, "").replace(/\)$/, "");
  const out = [];
  let cur = "";
  let q = false;
  for (const ch of inner) {
    if (ch === '"') q = !q;
    else if (ch === "," && !q) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur || out.length) out.push(cur);
  return out;
}
function whereSql(params, t, args) {
  const parts = [];
  for (const [key, raw] of params) {
    if (RESERVED.has(key)) continue;
    let v = raw;
    let neg = false;
    if (v.startsWith("not.")) {
      neg = true;
      v = v.slice(4);
    }
    const dot = v.indexOf(".");
    const op = v.slice(0, dot);
    const val = v.slice(dot + 1);
    const col = `${t}.${ident(key)}`;
    let sql;
    const p = (x) => {
      args.push(x);
      return `$${args.length}`;
    };
    switch (op) {
      case "eq":
        sql = `${col} = ${p(val)}`;
        break;
      case "neq":
        sql = `${col} <> ${p(val)}`;
        break;
      case "gt":
        sql = `${col} > ${p(val)}`;
        break;
      case "gte":
        sql = `${col} >= ${p(val)}`;
        break;
      case "lt":
        sql = `${col} < ${p(val)}`;
        break;
      case "lte":
        sql = `${col} <= ${p(val)}`;
        break;
      case "like":
        sql = `${col}::text like ${p(val.replace(/\*/g, "%"))}`;
        break;
      case "ilike":
        sql = `${col}::text ilike ${p(val.replace(/\*/g, "%"))}`;
        break;
      case "in":
        sql = `${col}::text = any(${p(splitList(val))}::text[])`;
        break;
      case "is":
        sql = `${col} is ${{ null: "null", true: "true", false: "false" }[val] ?? "null"}`;
        break;
      default:
        throw httpError(400, `operador no soportado: ${op}`);
    }
    parts.push(neg ? `not (${sql})` : sql);
  }
  return parts.length ? `where ${parts.join(" and ")}` : "";
}
function orderSql(order, t) {
  if (!order) return "";
  return (
    "order by " +
    order
      .split(",")
      .map((o) => {
        const [c, ...mods] = o.split(".");
        const dir = mods.includes("desc") ? "desc" : "asc";
        const nulls = mods.includes("nullsfirst")
          ? " nulls first"
          : mods.includes("nullslast")
            ? " nulls last"
            : "";
        return `${t}.${ident(c)} ${dir}${nulls}`;
      })
      .join(", ")
  );
}

// --- Ejecución con el rol del JWT ------------------------------------------------
async function withRole(claims, fn) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    if (claims?.role !== "service_role") {
      await client.query(`set local role ${claims?.sub ? "authenticated" : "anon"}`);
      await client.query("select set_config('request.jwt.claim.sub', $1, true)", [claims?.sub ?? ""]);
      await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims ?? {})]);
    }
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

function pgError(e) {
  if (e.status)
    return { status: e.status, body: { code: e.code, message: e.message, details: null, hint: null } };
  const status = { 23505: 409, 23503: 409, "23P01": 409, 42501: 403, P0001: 400 }[e.code] ?? 400;
  return {
    status,
    body: { code: e.code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null },
  };
}

async function handleRest(req, res, url, claims, body) {
  const path = url.pathname.replace(/^\/rest\/v1\//, "");
  const prefer = req.headers.prefer ?? "";
  const single = (req.headers.accept ?? "").includes("vnd.pgrst.object");
  const params = [...url.searchParams];
  aliasN = 0;

  if (path.startsWith("rpc/")) {
    const fn = ident(path.slice(4));
    const args = [];
    const named = Object.entries(body ?? {}).map(([k, v]) => {
      args.push(v !== null && typeof v === "object" ? JSON.stringify(v) : v);
      return `${ident(k)} => $${args.length}`;
    });
    const { rows } = await withRole(claims, (c) =>
      c.query(`select to_jsonb(public.${fn}(${named.join(", ")})) as r`, args),
    );
    return send(res, 200, rows[0]?.r ?? null);
  }

  const table = ident(path);
  const t = "t0";
  const items = parseSelect(url.searchParams.get("select") ?? "*");
  const args = [];
  const where = whereSql(params, t, args);

  if (req.method === "GET" || req.method === "HEAD") {
    const limit = url.searchParams.get("limit");
    const offset = url.searchParams.get("offset");
    const lim = limit ? `limit ${Number(limit)}` : "";
    const off = offset ? `offset ${Number(offset)}` : "";
    const wantCount = prefer.includes("count=exact");
    const out = await withRole(claims, async (c) => {
      const data =
        req.method === "HEAD"
          ? null
          : (
              await c.query(
                `select coalesce(json_agg(r), '[]'::json) as r from (select ${selectSql(path, items, t)} from public.${table} ${t} ${where} ${orderSql(url.searchParams.get("order"), t)} ${lim} ${off}) r`,
                args,
              )
            ).rows[0].r;
      const count = wantCount
        ? Number((await c.query(`select count(*) from public.${table} ${t} ${where}`, args)).rows[0].count)
        : null;
      return { data, count };
    });
    const headers = {};
    if (out.count !== null)
      headers["content-range"] = `0-${Math.max((out.data?.length ?? 0) - 1, 0)}/${out.count}`;
    if (single) {
      if (out.data.length !== 1)
        return send(res, 406, {
          code: "PGRST116",
          message: "JSON object requested, multiple (or no) rows returned",
          details: `${out.data.length} rows`,
          hint: null,
        });
      return send(res, 200, out.data[0], headers);
    }
    return send(res, 200, req.method === "HEAD" ? "" : out.data, headers);
  }

  const returning = prefer.includes("return=representation");
  const wrap = (cte) =>
    `with w as (${cte} returning ${t}.*) select coalesce(json_agg(r), '[]'::json) as r from (select ${selectSql(path, items, t)} from w ${t}) r`;
  let sql;
  if (req.method === "POST") {
    const rows = Array.isArray(body) ? body : [body];
    const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))].map(ident);
    args.push(JSON.stringify(rows));
    sql = wrap(
      `insert into public.${table} as ${t} (${cols.join(", ")}) select ${cols.join(", ")} from json_populate_recordset(null::public.${table}, $${args.length})`,
    );
  } else if (req.method === "PATCH") {
    const cols = Object.keys(body ?? {}).map(ident);
    args.push(JSON.stringify(body));
    sql = wrap(
      `update public.${table} ${t} set ${cols.map((c) => `${c} = j.${c}`).join(", ")} from json_populate_record(null::public.${table}, $${args.length}) j ${where}`,
    );
  } else if (req.method === "DELETE") {
    sql = wrap(`delete from public.${table} ${t} ${where}`);
  } else throw httpError(405, "método no soportado");

  const { rows } = await withRole(claims, (c) => c.query(sql, args));
  const data = rows[0].r;
  if (!returning) return send(res, req.method === "POST" ? 201 : 204, "");
  if (single) return send(res, 200, data[0] ?? null);
  return send(res, req.method === "POST" ? 201 : 200, data);
}

// --- Auth (GoTrue mínimo) -----------------------------------------------------------
async function userById(id) {
  const { rows } = await pool.query("select id, email, raw_user_meta_data from auth.users where id = $1", [
    id,
  ]);
  return rows[0] ?? null;
}
const userJson = (u) => ({
  id: u.id,
  aud: "authenticated",
  role: "authenticated",
  email: u.email,
  app_metadata: { provider: "email" },
  user_metadata: u.raw_user_meta_data ?? {},
  created_at: "2026-01-01T00:00:00Z",
});
function session(u) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const access_token = signJwt({
    sub: u.id,
    email: u.email,
    role: "authenticated",
    aud: "authenticated",
    exp,
  });
  return {
    access_token,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: exp,
    refresh_token: `r.${u.id}`,
    user: userJson(u),
  };
}

async function handleAuth(req, res, url, claims, body) {
  const p = url.pathname.replace(/^\/auth\/v1/, "");
  if (p === "/token") {
    const grant = url.searchParams.get("grant_type");
    let u = null;
    if (grant === "password") {
      const { rows } = await pool.query(
        "select id, email, raw_user_meta_data from auth.users where lower(email) = lower($1)",
        [body.email],
      );
      if (rows[0] && body.password === TEST_PASSWORD) u = rows[0];
    } else if (grant === "refresh_token" && body.refresh_token?.startsWith("r.")) {
      u = await userById(body.refresh_token.slice(2));
    }
    if (!u)
      return send(res, 400, {
        code: 400,
        error_code: "invalid_credentials",
        msg: "Invalid login credentials",
      });
    return send(res, 200, session(u));
  }
  if (p === "/user") {
    const u = claims?.sub ? await userById(claims.sub) : null;
    if (!u) return send(res, 401, { code: 401, error_code: "bad_jwt", msg: "invalid JWT" });
    return send(res, 200, userJson(u));
  }
  if (p === "/logout") return send(res, 204, "");
  if (p === "/admin/users" && req.method === "POST") {
    if (claims?.role !== "service_role") return send(res, 403, { msg: "forbidden" });
    const id = crypto.randomUUID();
    await pool.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
      id,
      body.email,
      body.user_metadata ?? {},
    ]);
    return send(res, 200, userJson(await userById(id)));
  }
  if (p.startsWith("/admin/users/")) return send(res, 200, userJson(await userById(p.split("/").pop())));
  return send(res, 404, { msg: `auth no soportado: ${p}` });
}

function send(res, status, body, headers = {}) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    ...headers,
  });
  res.end(status === 204 ? undefined : text);
}

export async function startShim(port = PORT) {
  await loadFks();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "*",
      });
      return res.end();
    }
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : null;
    const bearer = (req.headers.authorization ?? "").replace(/^Bearer /, "");
    const claims = verifyJwt(bearer) ?? verifyJwt(req.headers.apikey);
    try {
      if (url.pathname.startsWith("/auth/v1")) return await handleAuth(req, res, url, claims, body);
      if (url.pathname.startsWith("/rest/v1/")) return await handleRest(req, res, url, claims, body);
      send(res, 404, { msg: "no encontrado" });
    } catch (e) {
      const { status, body: b } = pgError(e);
      if (process.env.SHIM_DEBUG) console.error(req.method, req.url, e.message);
      send(res, status, b);
    }
  });
  await new Promise((r) => server.listen(port, r));
  return server;
}
