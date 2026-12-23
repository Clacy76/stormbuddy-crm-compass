import { createServer, type Server, type Socket } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { classifyProviderFailure } from "./proposal-delivery";
import { smtpBody, smtpSend, SmtpError } from "./smtp.server";

type Script = { auth?: "PLAIN" | "LOGIN" | "none"; authCode?: number; rcptCode?: number; dataCode?: number; dropAfterBody?: boolean };
let server: Server | null = null;
afterEach(() => new Promise<void>((resolve) => { if (!server) return resolve(); server.close(() => resolve()); server = null; }));

/** Local fake mail server on 127.0.0.1 only; records what the client sent. */
function fakeServer(script: Script = {}) {
  const seen: string[] = [];
  let body = "";
  return new Promise<{ port: number; seen: string[]; body: () => string }>((resolve) => {
    server = createServer((socket: Socket) => {
      let buffer = "", inBody = false, login = 0;
      socket.write("220 fake ESMTP\r\n");
      socket.on("data", (chunk) => {
        buffer += chunk.toString("utf8");
        for (;;) {
          if (inBody) {
            const end = buffer.indexOf("\r\n.\r\n");
            if (end < 0) return;
            body = buffer.slice(0, end); buffer = buffer.slice(end + 5); inBody = false;
            if (script.dropAfterBody) { socket.destroy(); return; }
            socket.write(`${script.dataCode ?? 250} queued\r\n`);
            continue;
          }
          const index = buffer.indexOf("\r\n");
          if (index < 0) return;
          const line = buffer.slice(0, index); buffer = buffer.slice(index + 2);
          seen.push(line);
          if (login === 1) { login = 2; socket.write("334 UGFzc3dvcmQ6\r\n"); }
          else if (login === 2) { login = 0; socket.write(`${script.authCode ?? 235} auth\r\n`); }
          else if (line.startsWith("EHLO")) socket.write(script.auth === "none" ? "250 fake\r\n" : `250-fake\r\n250 AUTH ${script.auth ?? "PLAIN"}\r\n`);
          else if (line.startsWith("AUTH PLAIN")) socket.write(`${script.authCode ?? 235} auth\r\n`);
          else if (line === "AUTH LOGIN") { login = 1; socket.write("334 VXNlcm5hbWU6\r\n"); }
          else if (line.startsWith("MAIL FROM")) socket.write("250 ok\r\n");
          else if (line.startsWith("RCPT TO")) socket.write(`${script.rcptCode ?? 250} ok\r\n`);
          else if (line === "DATA") { inBody = true; socket.write("354 go\r\n"); }
          else if (line === "QUIT") socket.end("221 bye\r\n");
        }
      });
      socket.on("error", () => undefined);
    });
    server.listen(0, "127.0.0.1", () => { const address = server?.address(); resolve({ port: typeof address === "object" && address ? address.port : 0, seen, body: () => body }); });
  });
}
const options = (port: number) => ({ host: "127.0.0.1", port, security: "none" as const, username: "office", password: "s3cret", timeoutMs: 3000 });
const envelope = { from: "office@roofco.com", to: ["buyer@example.com"] };

describe("mail server sending", () => {
  it("signs in, hands over one dot-stuffed message and reports the server's acceptance", async () => {
    const fake = await fakeServer();
    const result = await smtpSend(options(fake.port), envelope, "Subject: Hi\n\n.hidden line\nbye\n");
    expect(result.response).toBe("queued");
    expect(fake.seen).toContain(`AUTH PLAIN ${btoa("\0office\0s3cret")}`);
    expect(fake.seen).toContain("MAIL FROM:<office@roofco.com>");
    expect(fake.seen).toContain("RCPT TO:<buyer@example.com>");
    expect(fake.seen.filter((line) => line === "DATA")).toHaveLength(1);
    expect(fake.body()).toBe("Subject: Hi\r\n\r\n..hidden line\r\nbye");
  });
  it("supports servers that only offer LOGIN sign-in", async () => {
    const fake = await fakeServer({ auth: "LOGIN" });
    await smtpSend(options(fake.port), envelope, "x");
    expect(fake.seen).toEqual(expect.arrayContaining(["AUTH LOGIN", btoa("office"), btoa("s3cret")]));
  });
  it("treats a refused password as a definite failure and never hands over the message", async () => {
    const fake = await fakeServer({ authCode: 535 });
    const error = await smtpSend(options(fake.port), envelope, "x").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SmtpError);
    expect((error as SmtpError).message).toMatch(/username or password/);
    expect((error as SmtpError).message).not.toContain("s3cret");
    expect(classifyProviderFailure(error).outcome).toBe("rejected");
    expect(fake.seen).not.toContain("DATA");
  });
  it("treats a refused recipient and a refused message as definite failures", async () => {
    const refusedRecipient = await fakeServer({ rcptCode: 550 });
    expect(classifyProviderFailure(await smtpSend(options(refusedRecipient.port), envelope, "x").catch((e: unknown) => e)).outcome).toBe("rejected");
    await new Promise<void>((resolve) => server?.close(() => resolve()));
    const refusedMessage = await fakeServer({ dataCode: 552 });
    expect(classifyProviderFailure(await smtpSend(options(refusedMessage.port), envelope, "x").catch((e: unknown) => e)).outcome).toBe("rejected");
  });
  it("reports delivery as unconfirmed when the connection drops after the message was handed over", async () => {
    const fake = await fakeServer({ dropAfterBody: true });
    const failure = classifyProviderFailure(await smtpSend(options(fake.port), envelope, "x").catch((e: unknown) => e));
    expect(failure).toMatchObject({ outcome: "unconfirmed", canFallback: false });
  });
  it("refuses to sign in when the server offers no sign-in, unprotected remote servers and unsafe addresses", async () => {
    const fake = await fakeServer({ auth: "none" });
    await expect(smtpSend(options(fake.port), envelope, "x")).rejects.toThrow(/sign-in/);
    await expect(smtpSend({ ...options(fake.port), host: "smtp.example.com" }, envelope, "x")).rejects.toThrow(/unprotected/);
    await expect(smtpSend(options(fake.port), { from: "office@roofco.com", to: ["a@b.com>\r\nRCPT TO:<x@y.com"] }, "x")).rejects.toThrow(/not valid/);
    expect(fake.seen.some((line) => line.includes("x@y.com"))).toBe(false);
  });
  it("normalizes line endings", () => { expect(smtpBody("a\n.b\r\n")).toBe("a\r\n..b"); });
});
