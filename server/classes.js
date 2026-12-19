// Classroom mode: a teacher makes a class code, students join as guests (no accounts, no names),
// and the teacher sees class totals only. Students are identified by a random ID their browser makes up.
const now = () => Math.floor(Date.now() / 1000);
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L
const ANON_RE = /^[a-z0-9]{16,40}$/;
const NICK_RE = /^[A-Z][a-z]{2,10} [A-Z][a-z]{2,10} \d{1,3}$/; // made-up nicknames like "Brave Otter 42", never real names
const KINDS = new Set(["joined", "before", "after", "lesson", "portfolio", "exit"]);

function makeCode() {
  const b = crypto.getRandomValues(new Uint8Array(6));
  return [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join("");
}
const cleanCode = (c) => (/^[A-Z0-9]{6}$/.test(String(c || "").toUpperCase()) ? String(c).toUpperCase() : null);

export async function createClass(env, user, body, h) {
  if (user.age_band !== "18+" && !h.isAdmin) return h.err(403, "teachers_only", "Classes can be created by adults (18+) only, like teachers or club advisers.");
  const name = h.cleanText(body.name, 60);
  if (!name) return h.err(400, "name", "Give your class a name, like \"9B Economics\".");
  const n = (await env.DB.prepare(`SELECT COUNT(*) n FROM classes WHERE owner_id = ?1`).bind(user.id).first()).n;
  if (n >= 30) return h.err(400, "too_many", "You have 30 classes already. Delete an old one first.");
  for (let i = 0; i < 5; i++) {
    const code = makeCode();
    const r = await env.DB.prepare(`INSERT OR IGNORE INTO classes(id, code, name, owner_id, created_at) VALUES(?1, ?2, ?3, ?4, ?5)`)
      .bind(crypto.randomUUID(), code, name, user.id, now()).run();
    if ((r.meta?.changes ?? 0) > 0) return h.json({ code, name });
  }
  return h.err(500, "server_error", "Couldn't make a class code. Try again.");
}

export async function myClasses(env, user) {
  const { results } = await env.DB.prepare(
    `SELECT c.code, c.name, c.created_at, c.closed,
       (SELECT COUNT(*) FROM class_events e WHERE e.class_id = c.id AND e.kind = 'joined') joined
     FROM classes c WHERE c.owner_id = ?1 ORDER BY c.created_at DESC`
  ).bind(user.id).all();
  return results;
}

async function findClass(env, code) {
  const c = cleanCode(code);
  return c ? env.DB.prepare(`SELECT * FROM classes WHERE code = ?1`).bind(c).first() : null;
}

export async function classInfo(env, code, h) {
  const c = await findClass(env, code);
  if (!c) return h.err(404, "no_class", "We couldn't find that class code. Check it with your teacher.");
  return h.json({ code: c.code, name: c.name, open: !c.closed });
}

export async function classEvent(env, code, body, h, ipKey) {
  const c = await findClass(env, code);
  if (!c) return h.err(404, "no_class", "We couldn't find that class code.");
  if (c.closed) return h.err(410, "closed", "This class has finished.");
  const anon = String(body.anonId || "");
  const kind = String(body.kind || "");
  if (!ANON_RE.test(anon) || !KINDS.has(kind)) return h.err(400, "bad_event", "Bad request.");
  if (!(await h.rateLimit(env, `cls:${ipKey}`, 600, 3600)) || !(await h.rateLimit(env, `clsa:${anon}`, 60, 3600))) return h.json({ ok: true });
  let score = null, total = null;
  if (["before", "after", "exit"].includes(kind)) {
    total = Math.floor(Number(body.total)); score = Math.floor(Number(body.score));
    if (!(total > 0 && total <= 50 && score >= 0 && score <= total)) return h.err(400, "bad_score", "Bad score.");
  }
  // The first "before" score counts; for everything else the latest one does.
  const sql = kind === "before" || kind === "joined"
    ? `INSERT OR IGNORE INTO class_events(class_id, anon_id, kind, score, total, created_at) VALUES(?1, ?2, ?3, ?4, ?5, ?6)`
    : `INSERT INTO class_events(class_id, anon_id, kind, score, total, created_at) VALUES(?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(class_id, anon_id, kind) DO UPDATE SET score = excluded.score, total = excluded.total, created_at = excluded.created_at`;
  await env.DB.prepare(sql).bind(c.id, anon, kind, score, total, now()).run();
  if (kind !== "joined") await env.DB.prepare(`INSERT OR IGNORE INTO class_events(class_id, anon_id, kind, created_at) VALUES(?1, ?2, 'joined', ?3)`).bind(c.id, anon, now()).run();
  return h.json({ ok: true });
}

export async function postChallenge(env, code, body, h, ipKey) {
  const c = await findClass(env, code);
  if (!c || c.closed) return h.err(404, "no_class", "That class isn't running.");
  const anon = String(body.anonId || ""), nick = String(body.nickname || "");
  const pct = Number(body.pct);
  if (!ANON_RE.test(anon) || !NICK_RE.test(nick) || !Number.isFinite(pct)) return h.err(400, "bad_entry", "Bad request.");
  if (!(await h.rateLimit(env, `chl:${ipKey}`, 600, 3600))) return h.json({ ok: true });
  await env.DB.prepare(`INSERT INTO challenge_entries(class_id, anon_id, nickname, pct, updated_at) VALUES(?1, ?2, ?3, ?4, ?5)
    ON CONFLICT(class_id, anon_id) DO UPDATE SET nickname = excluded.nickname, pct = excluded.pct, updated_at = excluded.updated_at`)
    .bind(c.id, anon, nick, Math.max(-100, Math.min(1000, Math.round(pct * 100) / 100)), now()).run();
  return h.json({ ok: true });
}

export async function leaderboard(env, code, h) {
  const c = await findClass(env, code);
  if (!c) return h.err(404, "no_class", "We couldn't find that class code.");
  const { results } = await env.DB.prepare(`SELECT nickname, pct FROM challenge_entries WHERE class_id = ?1 ORDER BY pct DESC LIMIT 20`).bind(c.id).all();
  return h.json({ name: c.name, entries: results });
}

export async function classResults(env, code, user, h) {
  const c = await findClass(env, code);
  if (!c || (c.owner_id !== user.id && !h.isAdmin)) return h.err(404, "no_class", "We couldn't find that class.");
  const { results } = await env.DB.prepare(`SELECT anon_id, kind, score, total FROM class_events WHERE class_id = ?1`).bind(c.id).all();
  const by = {};
  for (const r of results) (by[r.anon_id] ||= {})[r.kind] = r;
  const people = Object.values(by);
  const pct = (e) => e.score / e.total;
  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const pairs = people.filter((p) => p.before && p.after);
  const exits = people.filter((p) => p.exit);
  const board = (await env.DB.prepare(`SELECT nickname, pct FROM challenge_entries WHERE class_id = ?1 ORDER BY pct DESC LIMIT 10`).bind(c.id).all()).results;
  return h.json({
    code: c.code, name: c.name, open: !c.closed, createdAt: c.created_at,
    joined: people.filter((p) => p.joined).length,
    before: people.filter((p) => p.before).length,
    after: people.filter((p) => p.after).length,
    lesson: people.filter((p) => p.lesson).length,
    portfolio: people.filter((p) => p.portfolio).length,
    pairs: pairs.length,
    avgBefore: avg(pairs.map((p) => pct(p.before) * 10)),
    avgAfter: avg(pairs.map((p) => pct(p.after) * 10)),
    improved: pairs.filter((p) => pct(p.after) > pct(p.before)).length,
    exitAnswered: exits.length,
    exitCorrect: exits.filter((p) => p.exit.score === p.exit.total).length,
    leaderboard: board,
  });
}

export async function setClosed(env, code, user, body, h) {
  const c = await findClass(env, code);
  if (!c || (c.owner_id !== user.id && !h.isAdmin)) return h.err(404, "no_class", "We couldn't find that class.");
  await env.DB.prepare(`UPDATE classes SET closed = ?1 WHERE id = ?2`).bind(body.closed ? 1 : 0, c.id).run();
  return h.json({ ok: true });
}

export async function deleteClass(env, code, user, h) {
  const c = await findClass(env, code);
  if (!c || (c.owner_id !== user.id && !h.isAdmin)) return h.err(404, "no_class", "We couldn't find that class.");
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM class_events WHERE class_id = ?1`).bind(c.id),
    env.DB.prepare(`DELETE FROM challenge_entries WHERE class_id = ?1`).bind(c.id),
    env.DB.prepare(`DELETE FROM classes WHERE id = ?1`).bind(c.id),
  ]);
  return h.json({ ok: true });
}
