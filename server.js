const http = require("http");
const fs = require("fs");
const path = require("path");

const mimeTypes = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
};

http
  .createServer((req, res) => {
    let filePath = req.url === "/" ? "./index.html" : "." + req.url;
    const extname = String(path.extname(filePath)).toLowerCase();
    const contentType = mimeTypes[extname] || "application/octet-stream";

    fs.readFile(filePath, (error, content) => {
      if (error) {
        res.writeHead(404);
        res.end();
      } else {
        // 设置响应头
        res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
        res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
        res.setHeader("Content-Type", contentType);
        res.writeHead(200);
        res.end(content, "utf-8");
      }
    });
  })
  .listen(8080);
console.log("服务器运行在 http://localhost:8080");
