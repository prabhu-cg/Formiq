import "fake-indexeddb/auto";
import { afterEach, beforeEach } from "vitest";
import { resetDatabase } from "@/storage/db";
import { resetRateLimits } from "@/server/rate-limit";

beforeEach(async () => {
  await resetDatabase();
  resetRateLimits();
});
afterEach(async () => {
  await resetDatabase();
});
