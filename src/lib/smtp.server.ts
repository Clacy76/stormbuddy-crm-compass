// Minimal SMTP submission client (implicit TLS or STARTTLS, AUTH PLAIN/LOGIN).
// Uses the hosting runtime's sockets when present and Node sockets otherwise.
import type { Socket } from "node:net";

export type SmtpTransportSecurity = "tls" | "starttls" | "none";
export interface SmtpConn { readLine(): Promise<string>; write(data: string): Promise<void>; upgrade(host: string): Promise<SmtpConn>; close(): void }
export type SmtpConnect = (host: string, port: number, security: SmtpTransportSecurity) => Promise<SmtpConn>;
export interface SmtpOptions { host: string; port: number; security: SmtpTransportSecurity; username: string; password: string; clientName?: string; timeoutMs?: number }

/** providerStatus is set only when the server definitely did not take the message. */
export class SmtpError extends Error {
  providerStatus?: number;
  constructor(message: string, definitive: boolean, public readonly smtpCode: number | null) {
    super(message);
    this.name = "SmtpError";
    if (definitive) this.providerStatus = 422;
  }
}

const CLOSED = "The mail server closed the connection.";

function wrapNode(socket: Socket, tls: typeof import("node:tls")): SmtpConn {
  let buffer = "";
  let ended = false;
  let waiter: { resolve: (line: string) => void; reject: (error: Error) => void } | null = null;
  const take = () => {
    const index = buffer.indexOf("\n");
    if (index < 0) return null;
    const line = buffer.slice(0, index).replace(/\r$/, "");
    buffer = buffer.slice(index + 1);
    return line;
  };
  const flush = () => {
    if (!waiter) return;
    const line = take();
    if (line !== null) { const w = waiter; waiter = null; w.resolve(line); }
    else if (ended) { const w = waiter; waiter = null; w.reject(new Error(CLOSED)); }
  };
  const onData = (chunk: Buffer) => { buffer += chunk.toString("utf8"); flush(); };
  const onEnd = () => { ended = true; flush(); };
  socket.on("data", onData); socket.on("close", onEnd); socket.on("error", onEnd);
  return {
    readLine: () => new Promise<string>((resolve, reject) => { waiter = { resolve, reject }; flush(); }),
    write: (data) => new Promise<void>((resolve, reject) => { socket.write(data, "utf8", (error) => (error ? reject(error) : resolve())); }),
    upgrade: (host) => new Promise<SmtpConn>((resolve, reject) => {
      socket.off("data", onData); socket.off("close", onEnd); socket.off("error", onEnd);
      const secure = tls.connect({ socket, servername: host });
      secure.once("error", reject);
      secure.once("secureConnect", () => { secure.off("error", reject); resolve(wrapNode(secure, tls)); });
    }),
    close: () => { socket.destroy(); },
  };
}

async function nodeConnect(host: string, port: number, security: SmtpTransportSecurity): Promise<SmtpConn> {
  const [net, tls] = await Promise.all([import("node:net"), import("node:tls")]);
  const socket = await new Promise<Socket>((resolve, reject) => {
    const s: Socket = security === "tls" ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
    s.once("error", reject);
    s.once(security === "tls" ? "secureConnect" : "connect", () => { s.off("error", reject); resolve(s); });
  });
  return wrapNode(socket, tls);
}

type RuntimeSocket = { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array>; startTls(): RuntimeSocket; close(): Promise<void> };
type RuntimeSockets = { connect(address: { hostname: string; port: number }, options: { secureTransport: "on" | "off" | "starttls"; allowHalfOpen: boolean }): RuntimeSocket };

function wrapRuntime(socket: RuntimeSocket): SmtpConn {
  const reader = socket.readable.getReader();
  const writer = socket.writable.getWriter();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  return {
    readLine: async () => {
      for (;;) {
        const index = buffer.indexOf("\n");
        if (index >= 0) { const line = buffer.slice(0, index).replace(/\r$/, ""); buffer = buffer.slice(index + 1); return line; }
        const { value, done } = await reader.read();
        if (done) throw new Error(CLOSED);
        if (value) buffer += decoder.decode(value, { stream: true });
      }
    },
    write: async (data) => { await writer.write(encoder.encode(data)); },
    upgrade: async () => { reader.releaseLock(); writer.releaseLock(); return wrapRuntime(socket.startTls()); },
    close: () => { void socket.close().catch(() => undefined); },
  };
}

/** The hosting runtime's socket module; absent on Node, where Node sockets are used. */
async function runtimeSockets(): Promise<RuntimeSockets | null> {
  try {
    const name = "cloudflare:sockets";
    const mod = (await import(/* @vite-ignore */ name)) as Partial<RuntimeSockets>;
    return typeof mod.connect === "function" ? (mod as RuntimeSockets) : null;
  } catch { return null; }
}

export const defaultSmtpConnect: SmtpConnect = async (host, port, security) => {
  const runtime = await runtimeSockets();
  if (!runtime) return nodeConnect(host, port, security);
  return wrapRuntime(runtime.connect({ hostname: host, port }, { secureTransport: security === "tls" ? "on" : security === "starttls" ? "starttls" : "off", allowHalfOpen: false }));
};

const b64 = (value: string) => btoa(Array.from(new TextEncoder().encode(value), (byte) => String.fromCharCode(byte)).join(""));
/** CRLF line endings and RFC 5321 dot-stuffing. */
export const smtpBody = (data: string) => data.replace(/\r?\n/g, "\r\n").replace(/^\./gm, "..").replace(/(\r\n)+$/, "");

function timed<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("The mail server took too long to answer.")), ms); });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

/**
 * Sends one message. Throws SmtpError; when the failure happens after the
 * message body was handed over without a clear answer, the error carries no
 * providerStatus so callers treat delivery as unconfirmed, never as a safe retry.
 */
export async function smtpSend(options: SmtpOptions, envelope: { from: string; to: string[] }, data: string, connect: SmtpConnect = defaultSmtpConnect): Promise<{ response: string }> {
  const ms = options.timeoutMs ?? 20_000;
  const addresses = [envelope.from, ...envelope.to];
  if (!envelope.to.length || addresses.some((address) => /[\r\n<>\s]/.test(address))) throw new SmtpError("The sender or a recipient address is not valid. Nothing was sent.", true, null);
  if (options.security === "none" && options.host !== "127.0.0.1") throw new SmtpError("An unprotected mail connection is not allowed. Nothing was sent.", true, null);
  let conn: SmtpConn;
  try { conn = await timed(connect(options.host, options.port, options.security), ms); }
  catch { throw new SmtpError("Could not reach the mail server. Check the server name, port and security type. Nothing was sent.", true, null); }
  let bodySent = false;
  try {
    const reply = async () => {
      const text: string[] = [];
      for (;;) {
        const match = /^(\d{3})([ -]?)(.*)$/.exec(await timed(conn.readLine(), ms));
        if (!match) throw new Error("The mail server sent an unexpected answer.");
        text.push(match[3] ?? "");
        if (match[2] !== "-") return { code: Number(match[1]), text: text.join("\n") };
      }
    };
    const command = async (line: string, accept: number[], problem: string) => {
      await conn.write(`${line}\r\n`);
      const answer = await reply();
      if (!accept.includes(answer.code)) throw new SmtpError(`${problem} (mail server code ${answer.code}). Nothing was sent.`, true, answer.code);
      return answer;
    };
    const greeting = await reply();
    if (greeting.code !== 220) throw new SmtpError(`The mail server is not accepting connections (mail server code ${greeting.code}). Nothing was sent.`, true, greeting.code);
    const hello = `EHLO ${options.clientName ?? "stormbuddy.co"}`;
    let features = await command(hello, [250], "The mail server did not accept the connection");
    if (options.security === "starttls") {
      if (!/^STARTTLS\b/im.test(features.text)) throw new SmtpError("The mail server does not offer a protected connection on this port. Try port 465. Nothing was sent.", true, null);
      await command("STARTTLS", [220], "The mail server could not start a protected connection");
      conn = await timed(conn.upgrade(options.host), ms);
      features = await command(hello, [250], "The mail server did not accept the protected connection");
    }
    const mechanisms = (/^AUTH[ =](.*)$/im.exec(features.text)?.[1] ?? "").toUpperCase().split(/\s+/);
    const refused = "The mail server rejected the username or password";
    if (mechanisms.includes("PLAIN")) await command(`AUTH PLAIN ${b64(`\0${options.username}\0${options.password}`)}`, [235], refused);
    else if (mechanisms.includes("LOGIN")) {
      await command("AUTH LOGIN", [334], "The mail server did not start sign-in");
      await command(b64(options.username), [334], refused);
      await command(b64(options.password), [235], refused);
    } else throw new SmtpError("The mail server does not accept username and password sign-in. Nothing was sent.", true, null);
    await command(`MAIL FROM:<${envelope.from}>`, [250], "The mail server refused the sending address");
    for (const recipient of envelope.to) await command(`RCPT TO:<${recipient}>`, [250, 251], "The mail server refused a recipient address");
    await command("DATA", [354], "The mail server refused to take the message");
    bodySent = true;
    await conn.write(`${smtpBody(data)}\r\n.\r\n`);
    const done = await reply();
    if (done.code !== 250) throw new SmtpError(`The mail server refused the message (mail server code ${done.code}). Nothing was sent.`, true, done.code);
    try { await conn.write("QUIT\r\n"); } catch { /* the message is already accepted */ }
    return { response: done.text };
  } catch (error) {
    if (error instanceof SmtpError) throw error;
    throw new SmtpError(bodySent ? "The mail server did not confirm the message." : "The connection to the mail server failed before the message was handed over. Nothing was sent.", !bodySent, null);
  } finally { conn.close(); }
}
