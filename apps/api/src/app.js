import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { assertProductionConfig, config } from "./config.js";
import { locationsRouter } from "./routes/locations.js";
import { menuRouter } from "./routes/menu.js";
import { ordersRouter } from "./routes/orders.js";
import { healthRouter } from "./routes/health.js";
import { adminAuthRouter } from "./routes/admin/auth.js";
import { adminUsersRouter } from "./routes/admin/users.js";
import { adminHeroSlidesRouter } from "./routes/admin/hero-slides.js";
import { adminMenuRouter } from "./routes/admin/menu.js";
import { adminReviewsRouter } from "./routes/admin/reviews.js";
import { adminVacanciesRouter } from "./routes/admin/vacancies.js";
import { heroSlidesRouter } from "./routes/hero-slides.js";
import { reviewsRouter } from "./routes/reviews.js";
import { privacyPolicyRouter } from "./routes/privacy-policy.js";
import { adminPrivacyPolicyRouter } from "./routes/admin/privacy-policy.js";
import { vacanciesRouter } from "./routes/vacancies.js";
import { webhooksRouter } from "./routes/webhooks.js";
import { requirePermission } from "./middleware/admin-auth.js";

assertProductionConfig();

/** Passenger для Node не обрезает PassengerBaseURI — путь приходит как есть */
function apiMount(path) {
  const prefix = process.env.API_MOUNT_PREFIX ?? "/api";
  return `${prefix}${path}`;
}

export function createApp() {
  const app = express();

  const liveServerOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

  app.use(
    cors({
      origin(origin, callback) {
        if (config.nodeEnv === "production") {
          callback(null, origin === config.webOrigin ? origin : false);
          return;
        }
        if (!origin || liveServerOrigin.test(origin) || origin === config.webOrigin) {
          callback(null, true);
          return;
        }
        callback(null, true);
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  app.use(apiMount("/health"), healthRouter);
  app.use(apiMount("/locations"), locationsRouter);
  app.use(apiMount("/menu"), menuRouter);
  app.use(apiMount("/hero-slides"), heroSlidesRouter);
  app.use(apiMount("/reviews"), reviewsRouter);
  app.use(apiMount("/vacancies"), vacanciesRouter);
  app.use(apiMount("/privacy-policy"), privacyPolicyRouter);
  app.use(apiMount("/admin/auth"), adminAuthRouter);
  app.use(apiMount("/admin/users"), adminUsersRouter);
  app.use(apiMount("/admin/hero-slides"), requirePermission("slider"), adminHeroSlidesRouter);
  app.use(apiMount("/admin/menu"), requirePermission("menu"), adminMenuRouter);
  app.use(apiMount("/admin/reviews"), requirePermission("reviews"), adminReviewsRouter);
  app.use(apiMount("/admin/vacancies"), requirePermission("career"), adminVacanciesRouter);
  app.use(apiMount("/admin/privacy-policy"), requirePermission("privacy"), adminPrivacyPolicyRouter);
  app.use(apiMount("/orders"), ordersRouter);
  app.use(apiMount("/webhooks"), webhooksRouter);

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "internal_error" });
  });

  return app;
}
