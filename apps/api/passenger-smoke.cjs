const express = require("express");

const app = express();
app.get("/health", (_req, res) => res.json({ ok: true, smoke: true }));
app.get("/api/health", (_req, res) => res.json({ ok: true, smoke: true }));

module.exports = app;
