import path from "node:path";
import { Router } from "express";
import swaggerUi from "swagger-ui-express";

const OPENAPI_FILE = path.join(import.meta.dirname, "../../docs/openapi.yaml");
const OPENAPI_URL = "/docs/openapi.yaml";

// The browser sends the session cookie by itself, so the page needs no
// Authorize field: a value typed there would never be sent.
const HIDE_AUTHORIZE_CSS =
  ".swagger-ui .auth-wrapper, .swagger-ui .authorization__btn { display: none; }";

export const docsRouter = Router();

docsRouter.get("/openapi.yaml", (_req, res) => {
  res.sendFile(OPENAPI_FILE);
});

// The Swagger UI page loads its assets by relative URLs, so `/docs` must end
// with a slash. The target is built from the mount path, never from the
// request target, which may hold another host.
docsRouter.get(
  "/",
  (req, res, next) => {
    const [pathname = "", search] = req.originalUrl.split("?");
    if (!pathname.endsWith("/")) {
      res.redirect(
        301,
        `${req.baseUrl}/${search === undefined ? "" : `?${search}`}`,
      );
      return;
    }
    next();
  },
  swaggerUi.setup(null, {
    swaggerUrl: OPENAPI_URL,
    customCss: HIDE_AUTHORIZE_CSS,
  }),
);

docsRouter.use(swaggerUi.serve);
