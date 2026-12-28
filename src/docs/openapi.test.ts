import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { compileErrors, parse, validate } from "@readme/openapi-parser";
import express, { Router, type Express } from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../app.ts";

const OPENAPI_FILE = path.join(import.meta.dirname, "../../docs/openapi.yaml");

// Pages about the API, not part of it.
const DOCS_PREFIX = "/docs";

const HTTP_METHODS = ["get", "put", "post", "delete", "patch", "head"];

// The parts of Express 5 router layers that the route list reads.
type Layer = {
  rawPath?: unknown;
  route?: { path: unknown; methods: Record<string, boolean | undefined> };
  handle: { stack?: Layer[] };
};

function routeKey(method: string, routePath: string): string {
  const openApiPath = routePath.replace(/\/+/g, "/").replace(/:(\w+)/g, "{$1}");
  const trimmed =
    openApiPath.length > 1 ? openApiPath.replace(/\/$/, "") : openApiPath;
  return `${method.toUpperCase()} ${trimmed}`;
}

// Walks routes on the app itself and in routers at any depth. Fails on a
// route that it cannot turn into "method + path".
function collectRoutes(stack: Layer[], prefix: string, routes: string[]): void {
  for (const layer of stack) {
    if (layer.route !== undefined) {
      const { path: routePath, methods } = layer.route;
      if (typeof routePath !== "string") {
        throw new Error(`Cannot read a route path under "${prefix}"`);
      }
      for (const [method, enabled] of Object.entries(methods)) {
        if (enabled !== true) {
          continue;
        }
        if (method === "_all") {
          throw new Error(
            `"${prefix}${routePath}" uses all(): list its methods instead`,
          );
        }
        routes.push(routeKey(method, prefix + routePath));
      }
    } else if (layer.handle.stack !== undefined) {
      if (typeof layer.rawPath !== "string") {
        throw new Error(`Cannot read a router mount path under "${prefix}"`);
      }
      const mountPath = (prefix + layer.rawPath).replace(/\/+/g, "/");
      if (mountPath !== DOCS_PREFIX) {
        collectRoutes(layer.handle.stack, mountPath, routes);
      }
    }
  }
}

function codeRoutes(target: Express): string[] {
  const { stack } = (target as unknown as { router: { stack: Layer[] } })
    .router;
  const routes: string[] = [];
  collectRoutes(stack, "", routes);
  return routes.sort();
}

async function documentedRoutes(): Promise<string[]> {
  const api = await parse(OPENAPI_FILE);
  const routes: string[] = [];
  for (const [routePath, item] of Object.entries(api.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      if (item !== undefined && method in item) {
        routes.push(routeKey(method, routePath));
      }
    }
  }
  return routes.sort();
}

describe("docs/openapi.yaml", () => {
  it("is a valid OpenAPI description", async () => {
    const result = await validate(OPENAPI_FILE);

    expect(result.valid, compileErrors(result)).toBe(true);
  });

  it("describes exactly the endpoints of the API", async () => {
    const inCode = codeRoutes(app);

    expect(inCode.length).toBeGreaterThan(0);
    expect(await documentedRoutes()).toEqual(inCode);
  });
});

describe("the route list", () => {
  const noop = (): void => undefined;

  it("reads routes on the app and in routers at any depth", () => {
    const nested = Router();
    nested.get("/:id", noop);
    const router = Router();
    router.post("/", noop);
    router.use("/nested", nested);
    const target = express();
    target.get("/health", noop);
    target.use("/items", router);
    target.use(router);

    expect(codeRoutes(target)).toEqual([
      "GET /health",
      "GET /items/nested/{id}",
      "GET /nested/{id}",
      "POST /",
      "POST /items",
    ]);
  });

  it("fails on a router route made with all()", () => {
    const router = Router();
    router.all("/any", noop);
    const target = express();
    target.use("/items", router);

    expect(() => codeRoutes(target)).toThrow(/all\(\)/);
  });
});

describe("GET /docs", () => {
  it("redirects to the page with a trailing slash", async () => {
    const res = await request(app).get("/docs");

    expect(res.status).toBe(301);
    expect(res.headers["location"]).toBe("/docs/");
  });

  it("shows the Swagger UI page without login", async () => {
    const res = await request(app).get("/docs/");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^text\/html/);
    expect(res.text).toContain("swagger-ui");
  });

  it("hides the Authorize field: the browser sends the cookie by itself", async () => {
    const res = await request(app).get("/docs/");

    expect(res.text).toMatch(
      /\.swagger-ui \.auth-wrapper,\s*\.swagger-ui \.authorization__btn\s*\{\s*display: none;?\s*\}/,
    );
  });

  it("redirects within this server for an absolute request target", async () => {
    const server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const location = await new Promise<string | undefined>(
        (resolve, reject) => {
          http
            .get(
              { host: "127.0.0.1", port, path: "http://evil.example/docs" },
              (res) => {
                res.resume();
                resolve(res.headers.location);
              },
            )
            .on("error", reject);
        },
      );

      expect(location).toBe("/docs/");
    } finally {
      server.close();
    }
  });

  it("points the page to the description", async () => {
    const res = await request(app).get("/docs/swagger-ui-init.js");

    expect(res.status).toBe(200);
    expect(res.text).toContain('"/docs/openapi.yaml"');
  });
});

describe("GET /docs/openapi.yaml", () => {
  it("returns the description without login", async () => {
    const res = await request(app).get("/docs/openapi.yaml");

    expect(res.status).toBe(200);
    expect(res.text).toMatch(/^openapi: 3\.1\.0$/m);
  });
});
