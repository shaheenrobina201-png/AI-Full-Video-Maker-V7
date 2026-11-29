import http from "node:http";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.PORT || 3000);
const FAL_KEY = process.env.FAL_KEY;
const VIDEO_MODEL = process.env.FAL_VIDEO_MODEL || "fal-ai/ovi";
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "*").split(",").map(s => s.trim());
const HERE = path.dirname(fileURLToPath(import.meta.url));
const HTML_FILE = path.join(HERE, "AI_Full_Video_Maker_V7.html");
const jobs = new Map();

function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data));
}

function cors(req, res) {
  const origin = req.headers.origin || "";
  if (ALLOWED_ORIGINS.includes("*") || ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGINS.includes("*") ? "*" : origin);
  }
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

async function serveHtml(res) {
  try {
    const html = await readFile(HTML_FILE);
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache"
    });
    res.end(html);
  } catch {
    send(res, 500, {
      error: "HTML فائل سرور پر نہیں ملی۔ HTML فائل کو server.mjs کے ساتھ اسی فولڈر میں رکھیں۔"
    });
  }
}

async function readJson(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 1_000_000) throw new Error("Request body too large.");
  }
  return body ? JSON.parse(body) : {};
}

async function falFetch(url, options = {}) {
  if (!FAL_KEY) throw new Error("Server پر FAL_KEY موجود نہیں۔");
  const r = await fetch(url, {
    ...options,
    headers: {
      "Authorization": `Key ${FAL_KEY}`,
      ...(options.headers || {})
    }
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = d.detail || d.error || `Fal API HTTP ${r.status}`;
    throw new Error(typeof e === "string" ? e : JSON.stringify(e));
  }
  return d;
}

function makePrompt(p) {
  const s = p.settings || {};
  const story = String(p.story || p.prompt || "").trim();
  return [
    `Create a coherent family-friendly animated video based on this story: ${story}`,
    `Language: ${s.language || "Urdu"}.`,
    `Visual style: ${s.visual_style || "High-quality 3D cartoon"}.`,
    `Mood: ${s.mood || "Bright and cheerful"}.`,
    `Aspect ratio: ${s.format || p.aspect_ratio || "9:16"}.`,
    p.duration ? `Target duration: ${p.duration} seconds.` : "",
    s.character_notes ? `Character continuity: ${s.character_notes}` : "",
    s.world_notes ? `World and location: ${s.world_notes}` : "",
    "Keep character appearance and clothing consistent throughout this generated clip."
  ].filter(Boolean).join("\n");
}

function findVideoUrl(v) {
  if (!v || typeof v !== "object") return null;
  if (Array.isArray(v)) {
    for (const x of v) {
      const u = findVideoUrl(x);
      if (u) return u;
    }
    return null;
  }
  for (const k of ["video", "video_url", "url"]) {
    const x = v[k];
    if (typeof x === "string" && /^https?:\/\//i.test(x)) return x;
    if (x && typeof x === "object" && typeof x.url === "string") return x.url;
  }
  for (const x of Object.values(v)) {
    const u = findVideoUrl(x);
    if (u) return u;
  }
  return null;
}

http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const u = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (req.method === "GET" && (u.pathname === "/" || u.pathname === "/index.html")) {
    return serveHtml(res);
  }

  if (req.method === "GET" && u.pathname === "/api/health") {
    return send(res, 200, {
      ok: true,
      service: "AI Full Video Maker V7",
      frontend: "available",
      fal_key_configured: Boolean(FAL_KEY),
      video_model: VIDEO_MODEL
    });
  }

  if (req.method === "POST" && u.pathname === "/api/generate") {
    try {
      const p = await readJson(req);
      const story = String(p.story || p.prompt || "").trim();

      if (!story) return send(res, 400, { error: "پہلے کہانی یا ویڈیو پرامپٹ درج کریں۔" });
      if (!FAL_KEY) return send(res, 503, { error: "سرور پر FAL_KEY سیٹ نہیں۔" });

      const submitted = await falFetch(`https://queue.fal.run/${VIDEO_MODEL}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: makePrompt(p) })
      });

      if (!submitted.request_id || !submitted.status_url || !submitted.response_url) {
        return send(res, 502, {
          error: "Fal کا queue response نامکمل ہے۔",
          provider_response: submitted
        });
      }

      const id = randomUUID();
      jobs.set(id, {
        statusUrl: submitted.status_url,
        responseUrl: submitted.response_url,
        createdAt: Date.now()
      });

      while (jobs.size > 300) jobs.delete(jobs.keys().next().value);

      return send(res, 202, {
        status: "queued",
        job_id: id,
        message: "Generation request queue میں جمع ہوگئی ہے۔"
      });
    } catch (e) {
      return send(res, 500, { error: e.message || "Generation request ناکام ہوگئی۔" });
    }
  }

  const m = u.pathname.match(/^\/api\/status\/([a-f0-9-]+)$/i);
  if (req.method === "GET" && m) {
    const job = jobs.get(m[1]);
    if (!job) {
      return send(res, 404, {
        status: "not_found",
        error: "Job نہیں ملی؛ ممکن ہے server restart ہوا ہو۔ دوبارہ Generate کریں۔"
      });
    }

    try {
      const st = await falFetch(job.statusUrl);

      if (st.status === "IN_QUEUE" || st.status === "IN_PROGRESS") {
        return send(res, 200, {
          status: st.status === "IN_QUEUE" ? "queued" : "processing",
          queue_position: st.queue_position ?? null
        });
      }

      if (st.status === "COMPLETED") {
        if (st.error) return send(res, 200, { status: "failed", error: st.error });

        const result = await falFetch(job.responseUrl);
        const video_url = findVideoUrl(result);

        if (!video_url) {
          return send(res, 200, {
            status: "completed",
            result,
            note: "Model completed, but no standard video URL was found."
          });
        }

        jobs.delete(m[1]);
        return send(res, 200, { status: "completed", video_url });
      }

      return send(res, 200, {
        status: "processing",
        provider_status: st.status || "unknown"
      });
    } catch (e) {
      return send(res, 502, { status: "error", error: e.message });
    }
  }

  return send(res, 404, { error: "Route not found" });
}).listen(PORT, () => {
  console.log(`AI Full Video Maker V7 listening on ${PORT}; model=${VIDEO_MODEL}`);
});
