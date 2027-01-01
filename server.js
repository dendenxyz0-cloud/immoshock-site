const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const UPSTREAM = "https://immortal-tools-h5tnbm.freebuff.site";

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
  "/favicon.svg": "favicon.svg",
};

function readRawBody(req, limit = 10 * 1024 * 1024) {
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
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function proxyApi(req, res, targetPath) {
  const targetUrl = new URL(targetPath, UPSTREAM);
  const headers = { ...req.headers, host: targetUrl.host };
  delete headers["content-length"];

  readRawBody(req)
    .then((body) => {
      if (body.length) headers["content-length"] = Buffer.byteLength(body);
      const upstreamReq = https.request(
        targetUrl,
        { method: req.method, headers },
        (upstreamRes) => {
          const outHeaders = { ...upstreamRes.headers };
          delete outHeaders["content-security-policy"];
          res.writeHead(upstreamRes.statusCode || 502, outHeaders);
          upstreamRes.pipe(res);
        }
      );
      upstreamReq.on("error", (err) => {
        res.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: false, error: err.message || "Upstream error" }));
      });
      if (body.length) upstreamReq.write(body);
      upstreamReq.end();
    })
    .catch((err) => {
      res.writeHead(413, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    });
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = urlObj.pathname;

  if (pathname === "/.__zcode/zcode-site.js") {
    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
    res.end("/* local mirror */\n");
    return;
  }

  if (pathname.startsWith("/api/")) {
    proxyApi(req, res, urlObj.pathname + urlObj.search);
    return;
  }

  if (req.method === "GET" && ROUTES[pathname]) {
    const filePath = path.join(ROOT, ROUTES[pathname]);
    if (fs.existsSync(filePath)) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
      return;
    }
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
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Idominus copy server listening on http://localhost:${PORT}`);
});
