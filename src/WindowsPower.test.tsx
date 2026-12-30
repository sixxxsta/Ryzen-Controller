import * as React from "react";
import { act } from "react-dom/test-utils";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { newerRelease } from "./components/WindowsUpdates";
import { recordSample, SampleProvider } from "./components/WindowsMonitor";
import Scene from "./scenes/Scene";
import { SysInfoProvider } from "./contexts/SysInfoContext";
import { getTranslation } from "./contexts/LocaleContext";
import { executeRyzenAdjUsingPreset } from "./contexts/RyzenControllerAppContext";

const { parseProcessorLimits } = require("../public/windowsPower");
const bridge = window.ryzenController;

beforeEach(() => {
  bridge.platform = "win32";
});

afterEach(() => {
  bridge.platform = "linux";
  jest.restoreAllMocks();
});

function renderScene(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SysInfoProvider>
        <SampleProvider>
          <Scene />
        </SampleProvider>
      </SysInfoProvider>
    </MemoryRouter>
  );
}

test("Windows opens the power plan without activating old RyzenAdj settings", async () => {
  const hardware = jest.spyOn(bridge, "getSystemInfo");
  const execute = jest.spyOn(bridge, "executeRyzenAdj");
  const subscribe = jest.spyOn(bridge, "onPowerEvent");
  const fileExists = jest.spyOn(bridge, "fileExists");
  const open = jest.spyOn(bridge, "openPowerSettings");
  jest
    .spyOn(bridge.settings, "get")
    .mockImplementation(key =>
      key.endsWith(".settings") ? { ryzenAdjPath: "old.exe", onRCStart: "old", reApplyPeriodically: 1 } : undefined
    );
  const view = renderScene("/");
  expect(view.getByText("Overview")).toBeInTheDocument();
  expect(await view.findByText("95%")).toBeInTheDocument();
  expect(view.getByText("100%")).toBeInTheDocument();
  expect(executeRyzenAdjUsingPreset("old")).toBe(false);
  expect(hardware).not.toHaveBeenCalled();
  expect(execute).not.toHaveBeenCalled();
  expect(fileExists).not.toHaveBeenCalled();
  expect(subscribe).not.toHaveBeenCalled();
  expect(open).not.toHaveBeenCalled();
  act(() => {
    view.getByText(/Open power settings/).click();
  });
  expect(open).toHaveBeenCalledTimes(1);
});

test("local presets do not request hardware information", () => {
  const hardware = jest.spyOn(bridge, "getSystemInfo");
  const view = renderScene("/presets");
  expect(view.getByText("Create preset")).toBeInTheDocument();
  expect(hardware).not.toHaveBeenCalled();
});

test("settings load hardware on demand and tolerate missing GPU memory data", async () => {
  const hardware = jest.spyOn(bridge, "getSystemInfo").mockResolvedValue({
    cpu: { manufacturer: "AMD", brand: "Ryzen", speedmax: "3.30", physicalCores: 6, cores: 12 },
    graphics: { controllers: [{ model: "Sample GPU" }] },
    system: { manufacturer: "MSI", model: "Bravo", version: "1" },
    bios: { version: "1.0" },
    mem: { total: 16 * 1024 ** 3 },
  });
  const view = renderScene("/settings");
  expect(await view.findByText(/Sample GPU/)).toBeInTheDocument();
  expect(view.getByText(/AMD Ryzen/)).toBeInTheDocument();
  expect(hardware).toHaveBeenCalledTimes(1);
});

test("Windows can retry when powercfg is unavailable", async () => {
  jest.spyOn(bridge, "power").mockRejectedValueOnce(new Error("unavailable"));
  const view = renderScene("/status");
  expect(await view.findByText(/Could not read/)).toBeInTheDocument();
  act(() => {
    view.getByText("Refresh").click();
  });
  expect(await view.findByText("95%")).toBeInTheDocument();
  expect(view.queryByText(/Could not read/)).toBeNull();
});

test("Windows retains the preset editor without allowing Apply", () => {
  const view = renderScene("/cpu");
  expect(view.getByText("Apply")).toBeDisabled();
  expect(view.getByText("Create preset")).toBeEnabled();
});

test("editing a draft does not write settings until a preset is saved", () => {
  const write = jest.spyOn(bridge.settings, "set");
  const view = renderScene("/cpu");
  act(() => {
    view.getByLabelText("CPU TDP (W)").click();
  });
  expect(view.container.querySelector("input[type=range]")).toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
});

test("translations use the cached locale and substitute variables", () => {
  const read = jest.spyOn(bridge.settings, "get");
  expect(getTranslation("presetButtons.loadedPreset", "Loaded {preset}", { preset: "Test" })).toBe("Loaded Test");
  expect(read).not.toHaveBeenCalled();
});

test("powercfg parsing is language independent and rejects partial responses", () => {
  const header = "Min 0x00000000 Max 0x00000064 Step 0x00000001";
  expect(parseProcessorLimits(header + " Сеть 0x00000064 Батарея 0x0000005f")).toEqual({ ac: 100, dc: 95 });
  expect(() => parseProcessorLimits(header + " AC 0x00000064")).toThrow();
  expect(() => parseProcessorLimits(header + " AC 0x00000065 DC 0x00000000")).toThrow();
});

test("profiles stay local until the user applies them", async () => {
  const request = jest.spyOn(bridge, "power");
  const view = renderScene("/controls");
  const quiet = await view.findByText("Quiet");
  act(() => {
    quiet.click();
  });
  expect(request).toHaveBeenCalledTimes(1);
  expect(view.getByLabelText("Plugged in · Maximum")).toHaveValue("85");
  await act(async () => {
    view.getByText("Apply changes").click();
  });
  expect(request).toHaveBeenLastCalledWith(
    expect.objectContaining({
      action: "apply",
      id: "test",
      policy: { ac: { min: 5, max: 85, boost: 0 }, dc: { min: 5, max: 70, boost: 0 } },
    })
  );
});

test("plan manager does not activate a plan just by opening the page", async () => {
  const request = jest.spyOn(bridge, "power");
  const view = renderScene("/plans");
  expect(await view.findByText("Balanced")).toBeInTheDocument();
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith({ action: "read" });
});
test("release numbers compare numerically and include retries", () => {
  expect(newerRelease("build-9-1", "build-10-1")).toBe(true);
  expect(newerRelease("build-10-1", "build-10-2")).toBe(true);
  expect(newerRelease("build-10-2", "build-10-1")).toBe(false);
  expect(newerRelease("build-10-1", "build-10-1")).toBe(false);
  expect(newerRelease("", "build-4-1")).toBeNull();
  expect(() => newerRelease("build-2-1", "unexpected")).toThrow();
});
test("monitor retains the last hour and drops data after a backwards clock jump", async () => {
  const sample = await bridge.sample();
  const old = { ...sample, time: sample.time - 3600001 };
  const recent = { ...sample, time: sample.time - 3599000 };
  const history = recordSample([old, recent], sample);
  expect(history).toEqual([recent, sample]);
  expect(recordSample(history, old)).toEqual([old]);
});
