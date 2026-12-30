const { createThermalManager, decodeResult } = require("../public/windowsThermal");
const encode = (previous, limit) => 100000000 + previous * 100000 + limit * 1000 + 382;

test("decode verified limits and reject invalid helper exits", () => {
  expect(decodeResult(109095382)).toEqual({ previous: 90, limit: 95, temperature: 76.4 });
  for (const code of [null, 0, 9, 13, encode(96, 85), encode(85, 59), 109095000, 4294967295]) {
    expect(decodeResult(code).error).toBeTruthy();
  }
});

test("only bounded, explicit writes reach the helper", async () => {
  const invoke = jest.fn();
  const { perform } = createThermalManager(new Map(), invoke);
  expect(await perform({ action: "status" })).toEqual({ original: null });
  for (const limit of [59, 96, 60.5, "80", undefined, NaN])
    expect(await perform({ action: "apply", limit })).toEqual({ error: "invalid" });
  expect(await perform({ action: "apply", limit: 92, expected: 90 })).toEqual({ error: "ceiling" });
  expect(await perform({ action: "restore" })).toEqual({ error: "stale" });
  expect(await perform({ action: "other" })).toEqual({ error: "invalid" });
  expect(invoke).not.toHaveBeenCalled();
});

test("retain the initial limit across adjustments and restarts, then restore once", async () => {
  const store = new Map();
  const invoke = jest
    .fn()
    .mockResolvedValueOnce(encode(95, 85))
    .mockResolvedValueOnce(encode(85, 90))
    .mockResolvedValueOnce(encode(90, 95));
  const { perform } = createThermalManager(store, invoke);
  expect((await perform({ action: "apply", limit: 85 })).original).toBe(95);
  expect(invoke).toHaveBeenLastCalledWith(["apply", "85", "0"]);
  expect((await perform({ action: "apply", limit: 90 })).original).toBe(95);
  expect(invoke).toHaveBeenLastCalledWith(["apply", "90", "85"]);
  const next = createThermalManager(store, invoke);
  expect(await next.perform({ action: "status" })).toEqual({ original: 95 });
  expect((await next.perform({ action: "restore" })).original).toBeNull();
  expect(invoke).toHaveBeenLastCalledWith(["apply", "95", "90"]);
  expect(store.size).toBe(0);
});

test("an external limit change invalidates the restore point", async () => {
  const invoke = jest
    .fn()
    .mockResolvedValueOnce(encode(95, 85))
    .mockResolvedValueOnce(13)
    .mockResolvedValueOnce(encode(80, 80));
  const { perform } = createThermalManager(new Map(), invoke);
  await perform({ action: "apply", limit: 85 });
  expect(await perform({ action: "restore" })).toEqual({ error: "stale" });
  expect(invoke).toHaveBeenLastCalledWith(["apply", "95", "85"]);
  expect((await perform({ action: "read" })).original).toBeNull();
  expect(await perform({ action: "restore" })).toEqual({ error: "stale" });
  expect(invoke).toHaveBeenCalledTimes(3);
});

test("cancelled or unverified operations never record success", async () => {
  const invoke = jest
    .fn()
    .mockResolvedValueOnce(9)
    .mockResolvedValueOnce(encode(95, 91));
  const store = new Map();
  const { perform } = createThermalManager(store, invoke);
  const pending = perform({ action: "read" });
  expect(await perform({ action: "apply", limit: 90 })).toEqual({ error: "busy" });
  expect(await pending).toEqual({ error: "cancelled" });
  expect(await perform({ action: "apply", limit: 90 })).toEqual({ error: "unconfirmed" });
  expect(store.size).toBe(0);
});
