import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { app } from "../app.ts";
import { prisma } from "../db/prisma.ts";

// An agent keeps the session cookie between requests, like a browser.
let agent = request.agent(app);

beforeEach(async () => {
  // Sessions and media items are deleted together with their user.
  await prisma.user.deleteMany();

  agent = request.agent(app);
  await agent
    .post("/auth/register")
    .send({ email: "user@example.com", password: "password123" });
});

describe("POST /media", () => {
  it("creates an item with the planned status by default", async () => {
    const res = await agent
      .post("/media")
      .send({ title: "Dune", type: "book" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: "Dune",
      type: "book",
      status: "planned",
      rating: null,
      completedAt: null,
    });
  });

  it("sets the completion date when creating a completed item", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed", rating: 5 });

    const item = await prisma.mediaItem.findFirstOrThrow();
    expect(item.completedAt).toBeInstanceOf(Date);
  });

  it("rejects an item without a title", async () => {
    const res = await agent.post("/media").send({ type: "book" });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.title");
  });
});

describe("GET /media/:id", () => {
  it("returns an item by id", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: item.id, title: "Dune" });
  });

  it("returns 404 for an item that does not exist", async () => {
    const res = await agent.get("/media/999999");

    expect(res.status).toBe(404);
  });
});

describe("PATCH /media/:id", () => {
  it("updates the title of an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent
      .patch(`/media/${item.id}`)
      .send({ title: "Dune Messiah" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: "Dune Messiah", type: "book" });
  });

  it("rejects an empty update", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({});

    expect(res.status).toBe(400);
  });
});

describe("DELETE /media/:id", () => {
  it("deletes an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(204);
    expect(await prisma.mediaItem.count()).toBe(0);
  });
});

describe("GET /media", () => {
  it("returns 401 without a session", async () => {
    const res = await request(app).get("/media");

    expect(res.status).toBe(401);
  });

  it("lists the newest items first by default", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Third" }, { title: "Second" }, { title: "First" }],
    });
  });

  it("filters items by status", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed" });
    await agent
      .post("/media")
      .send({ title: "Hades", type: "game", status: "planned" });

    const res = await agent.get("/media?status=completed");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });

  it("returns the requested page with the totals", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media?page=2&perPage=2");

    expect(res.body).toMatchObject({
      items: [{ title: "First" }],
      page: 2,
      perPage: 2,
      totalItems: 3,
      totalPages: 2,
    });
  });

  it("rejects an invalid page number", async () => {
    const res = await agent.get("/media?page=0");

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.page");
  });
});

describe("GET /media with sort", () => {
  type ItemInput = { status?: string; rating?: number };

  // Created oldest first: "A" is the oldest, "F" the newest.
  const items: [string, ItemInput][] = [
    ["A", { status: "completed", rating: 3 }],
    ["B", { status: "planned" }],
    ["C", { status: "completed", rating: 5 }],
    ["D", { status: "completed" }],
    ["E", { status: "completed", rating: 3 }],
    ["F", { status: "in_progress" }],
  ];

  beforeEach(async () => {
    for (const [title, input] of items) {
      await agent.post("/media").send({ title, type: "book", ...input });
    }
  });

  async function titles(query: string): Promise<string[]> {
    const res = await agent.get(`/media${query}`);
    expect(res.status).toBe(200);
    return (res.body as { items: { title: string }[] }).items.map(
      (item) => item.title,
    );
  }

  it("lists the newest items first with sort=newest, as without sort", async () => {
    expect(await titles("?sort=newest")).toEqual([
      "F",
      "E",
      "D",
      "C",
      "B",
      "A",
    ]);
    expect(await titles("")).toEqual(await titles("?sort=newest"));
  });

  it("lists by rating, highest first, then items without a rating, each group newest first", async () => {
    expect(await titles("?sort=rating")).toEqual([
      "C",
      "E",
      "A",
      "F",
      "D",
      "B",
    ]);
  });

  it("sorts after filtering by status", async () => {
    const res = await agent.get("/media?status=completed&sort=rating");

    expect(res.body).toMatchObject({
      items: [{ title: "C" }, { title: "E" }, { title: "A" }, { title: "D" }],
      totalItems: 4,
    });
  });

  it("splits the sorted list into pages without gaps or repeats", async () => {
    const pages = [];
    for (const page of [1, 2, 3]) {
      pages.push(...(await titles(`?sort=rating&perPage=2&page=${page}`)));
    }
    const res = await agent.get("/media?sort=rating&perPage=2");

    expect(await titles("?sort=rating&perPage=2&page=2")).toEqual(["A", "F"]);
    expect(pages).toEqual(await titles("?sort=rating"));
    expect(res.body).toMatchObject({ totalItems: 6, totalPages: 3 });
  });

  it.each([
    ["an unknown value", "?sort=title"],
    ["a value in another case", "?sort=Rating"],
    ["an empty value", "?sort="],
    ["a repeated parameter", "?sort=rating&sort=newest"],
  ])("rejects %s", async (_case, query) => {
    const res = await agent.get(`/media${query}`);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.sort");
  });
});

describe("GET /media with type", () => {
  type ItemInput = { type: string; status?: string; rating?: number };

  // Created oldest first: "A" is the oldest, "F" the newest.
  const items: [string, ItemInput][] = [
    ["A", { type: "game", status: "completed", rating: 3 }],
    ["B", { type: "book" }],
    ["C", { type: "game", status: "completed", rating: 5 }],
    ["D", { type: "game", status: "completed" }],
    ["E", { type: "book", status: "completed", rating: 4 }],
    ["F", { type: "game", status: "in_progress" }],
  ];

  beforeEach(async () => {
    for (const [title, input] of items) {
      await agent.post("/media").send({ title, ...input });
    }
  });

  async function titles(query: string): Promise<string[]> {
    const res = await agent.get(`/media${query}`);
    expect(res.status).toBe(200);
    return (res.body as { items: { title: string }[] }).items.map(
      (item) => item.title,
    );
  }

  it("lists all types without type", async () => {
    expect(await titles("")).toEqual(["F", "E", "D", "C", "B", "A"]);
  });

  it("lists only items of the selected type and counts only them", async () => {
    const res = await agent.get("/media?type=book");

    expect(res.body).toMatchObject({
      items: [{ title: "E" }, { title: "B" }],
      totalItems: 2,
      totalPages: 1,
    });
  });

  it("returns an empty list when no item has the selected type", async () => {
    const res = await agent.get("/media?type=movie");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ items: [], totalItems: 0, totalPages: 0 });
  });

  it("combines with status, sort and pages", async () => {
    expect(await titles("?type=game&status=completed&sort=rating")).toEqual([
      "C",
      "A",
      "D",
    ]);

    const res = await agent.get(
      "/media?type=game&status=completed&sort=rating&perPage=2&page=2",
    );
    expect(res.body).toMatchObject({
      items: [{ title: "D" }],
      totalItems: 3,
      totalPages: 2,
    });
  });

  it.each([
    ["an unknown value", "?type=music"],
    ["a value in another case", "?type=Book"],
    ["an empty value", "?type="],
    ["a repeated parameter", "?type=book&type=game"],
  ])("rejects %s", async (_case, query) => {
    const res = await agent.get(`/media${query}`);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.type");
  });
});

describe("another user's items", () => {
  beforeEach(async () => {
    const otherAgent = request.agent(app);
    await otherAgent
      .post("/auth/register")
      .send({ email: "other@example.com", password: "password123" });
    await otherAgent.post("/media").send({ title: "Hades", type: "game" });
  });

  it("returns 404 when reading another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(404);
  });

  it("returns 404 and changes nothing when updating another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({ title: "Mine" });

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.findFirstOrThrow()).toEqual(item);
  });

  it("returns 404 and keeps the item when deleting another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.count()).toBe(1);
  });

  it("lists only the user's own items", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });
});
