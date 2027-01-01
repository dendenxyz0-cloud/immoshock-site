const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".json": "application/json; charset=utf-8",
};

const ROUTES = {
  "/": "index.html",
  "/index.html": "index.html",
  "/tools": "tools.html",
  "/refresher": "refresher.html",
};

function sendJSON(res, status, obj) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(obj));
}

function readJSON(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > limit) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const buf = Buffer.concat(chunks);
      resolve(buf.length ? JSON.parse(buf.toString("utf8")) : {});
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = urlObj.pathname;

  try {
    if (pathname === "/.__zcode/zcode-site.js") {
      res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
      res.end("/* local mirror */\n");
      return;
    }

    if (req.method === "POST" && pathname === "/api/refresh") {
      const body = await readJSON(req);
      const cookie = String(body.cookie || "").trim();
      if (!cookie) {
        return sendJSON(res, 400, { success: false, message: "Please provide a cookie." });
      }
      return sendJSON(res, 200, {
        success: true,
        message: "Local preview mode — simulated refresh completed.",
        data: {
          username: "guest",
          displayName: "Guest",
          userId: "10000001",
          loggedOutAll: Boolean(body.logout_all),
          oldSessionExpired: body.logout_all ? "yes" : "no",
          sessionsRemaining: body.logout_all ? 1 : 2,
          isDifferent: true,
          cookie: cookie + "_LOCAL_PREVIEW",
          fullAccount: body.show_info
            ? {
                robux: 0,
                pendingRobux: 0,
                rap: 0,
                limiteds: 0,
                credit: 0,
                creditCurrency: "$",
                spent1y: 0,
                hasPremium: false,
                premiumTier: "None",
                hasRobloxPlus: false,
                ageBracket: "13+",
                ageVerified: "Not verified",
                emailDisplay: "Local Preview",
                has2FA: "DISABLED",
                voiceChat: false,
                voiceVerified: false,
                ageDays: 365,
                gameVisits: 0,
                hasBilling: false,
                deathspeaker: false,
                deathwalker: false,
                headless: false,
                valkyrie: false,
              }
            : null,
        },
      });
    }

    if (req.method === "GET" && ROUTES[pathname]) {
      const filePath = path.join(ROOT, ROUTES[pathname]);
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    if (req.method === "GET" && pathname.startsWith("/assets/")) {
      const safeRel = path.normalize(pathname).replace(/^(\.\.[/\\])+/, "");
      const filePath = path.join(ROOT, safeRel);
      if (filePath.startsWith(path.join(ROOT, "assets")) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  } catch (err) {
    sendJSON(res, 500, { ok: false, error: err.message || "Server error" });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Idominus copy server listening on http://localhost:${PORT}`);
});
