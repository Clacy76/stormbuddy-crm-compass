import { afterEach, describe, expect, it, vi } from "vitest";
import { ingestDay, nextMissingDay } from "./mrms-ingest.server";

type Db = Parameters<typeof ingestDay>[0];

function dbWithUpsert(result: { error: Error | null }) {
  const upsert = vi.fn(async () => result);
  const from = vi.fn(() => ({ upsert }));
  return { db: { from } as unknown as Db, from, upsert };
}

afterEach(() => vi.unstubAllGlobals());

describe("MRMS archive failure handling", () => {
  it("marks only an authoritative 404 as a known missing archive day", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
    const { db, from, upsert } = dbWithUpsert({ error: null });
    const result = await ingestDay(db, "2026-11-17");
    expect(result).toMatchObject({ day: "2026-11-17", retry: false });
    expect(from).toHaveBeenCalledWith("hail_ingest");
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ day: "2026-11-17", status: "missing", cells: 0 }));
  });

  it("leaves a transient 500 eligible for the next scheduled retry", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 500 })));
    const { db, from } = dbWithUpsert({ error: null });
    const result = await ingestDay(db, "2026-11-17");
    expect(result).toMatchObject({ day: "2026-11-17", retry: true });
    expect(from).not.toHaveBeenCalled();
  });

  it("does not ignore an archive-status write failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
    const { db } = dbWithUpsert({ error: new Error("write denied") });
    await expect(ingestDay(db, "2026-11-17")).rejects.toThrow("write denied");
  });

  it("fails instead of treating a database read error as an empty ingestion history", async () => {
    const select = vi.fn(() => ({ in: () => ({ gte: vi.fn(async () => ({ data: null, error: new Error("read denied") })) }) }));
    const db = { from: vi.fn(() => ({ select })) } as unknown as Db;
    await expect(nextMissingDay(db)).rejects.toThrow("Could not read hail ingestion history: read denied");
  });
});
