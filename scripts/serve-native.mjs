// Serve the exported React Native Web build for component smoke tests only.
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
const root = path.resolve("apps/mobile/dist/web");
const mime = {
  ".js": "application/javascript",
  ".html": "text/html",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".css": "text/css",
  ".ttf": "font/ttf",
};
http
  .createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      let target = path.resolve(root, "." + pathname);
      if (target !== root && !target.startsWith(root + path.sep)) {
        res.writeHead(403);
        return res.end();
      }
      try {
        if (!(await stat(target)).isFile())
          target = path.join(root, "index.html");
      } catch {
        target = path.join(root, "index.html");
      }
      const bytes = await readFile(target);
      res.writeHead(200, {
        "Content-Type":
          mime[path.extname(target)] ?? "application/octet-stream",
        "Cache-Control": "no-store",
      });
      res.end(bytes);
    } catch {
      res.writeHead(500);
      res.end("Export native web first.");
    }
  })
  .listen(Number(process.env.NATIVE_TEST_PORT ?? 8082), "127.0.0.1", () =>
    console.log("Native component smoke-test server: http://127.0.0.1:8082"),
  );
