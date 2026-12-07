// Testler için en basit SMTP alıcısı: gelen her e-postayı e2e/.mail/ altına yazar.
// Playwright webServer olarak başlatır (playwright.config.ts).
import net from "node:net";
import fs from "node:fs";
import path from "node:path";

const dir = path.join(import.meta.dirname, ".mail");
const port = Number(process.env.E2E_SMTP_PORT || 2626);
fs.mkdirSync(dir, { recursive: true });
let seq = 0;

net
  .createServer((socket) => {
    let inData = false;
    let buffer = "";
    let body = "";
    socket.write("220 e2e-sink\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      let index;
      while ((index = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        if (inData) {
          if (line === ".") {
            inData = false;
            const name = `${Date.now()}-${String(++seq).padStart(4, "0")}.eml`;
            fs.writeFileSync(path.join(dir, name), body);
            body = "";
            socket.write("250 ok\r\n");
          } else {
            body += (line.startsWith("..") ? line.slice(1) : line) + "\n";
          }
          continue;
        }
        const command = line.slice(0, 4).toUpperCase();
        if (command === "EHLO") socket.write("250-e2e-sink\r\n250 OK\r\n");
        else if (command === "DATA") {
          inData = true;
          socket.write("354 go\r\n");
        } else if (command === "QUIT") {
          socket.write("221 bye\r\n");
          socket.end();
        } else socket.write("250 ok\r\n");
      }
    });
    socket.on("error", () => {});
  })
  .listen(port, "127.0.0.1", () => console.log(`[e2e] SMTP alıcısı :${port}`));
