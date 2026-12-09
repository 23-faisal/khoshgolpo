import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "./app.js";

describe("socket server health endpoint", () => {
  it("returns a healthy response", async () => {
    const response = await request(createApp()).get("/health").expect(200);

    expect(response.body).toEqual({ status: "ok", service: "khoshgolpo-socket", online: 0 });
  });
});
