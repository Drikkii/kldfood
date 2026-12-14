import "dotenv/config";
import { createApp } from "./src/app.js";

/** Экспорт для mod_passenger (собирается в passenger.cjs) */
const app = createApp();

/**
 * mod_passenger не запускает сервер за нас — приложение обязано само
 * вызвать listen(). Под Passenger глобальный PhusionPassenger указывает
 * на файловый дескриптор/сокет, который нужно слушать вместо порта.
 * https://www.phusionpassenger.com/library/walkthroughs/deploy/nodejs/
 */
if (typeof PhusionPassenger !== "undefined") {
  app.listen("passenger", () => {
    console.log("kldfood API listening via Passenger");
  });
} else {
  const port = Number(process.env.PORT) || 3001;
  app.listen(port, () => {
    console.log(`kldfood API (passenger.cjs standalone) listening on ${port}`);
  });
}

export default app;
