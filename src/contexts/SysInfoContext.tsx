import * as React from "react";
import { useRouteMatch } from "react-router-dom";

const hasher = require("object-hash");

type GraphicsController = {
  model: string;
  vendor?: string;
  vram?: number;
  vramDynamic?: boolean;
};

export type HardwareInfo = {
  cpu: { manufacturer: string; brand: string; speedmax: string; physicalCores: number; cores: number } | false;
  graphics: { controllers: GraphicsController[] } | false;
  mem: { total: number } | false;
  system: { manufacturer: string; model: string; version: string } | false;
  bios: { version: string; revision?: string } | false;
};

export type SysInfoState = HardwareInfo & {
  signature: string | false;
  permissiveSignature: string | false;
  error?: string;
};

const createMachineSignature = function(data: HardwareInfo): string | false {
  if (data.system === false || data.mem === false || data.cpu === false || data.graphics === false) {
    return false;
  }

  return hasher({
    "system.manufacturer": data.system.manufacturer,
    "system.model": data.system.model,
    "system.version": data.system.version,
    "mem.total": data.mem.total,
    "cpu.manufacturer": data.cpu.manufacturer,
    "cpu.brand": data.cpu.brand,
    "cpu.speedmax": data.cpu.speedmax,
    "cpu.physicalCores": data.cpu.physicalCores,
    "cpu.cores": data.cpu.cores,
    "gpu.controllers": data.graphics.controllers,
  });
};

const createPermissiveMachineSignature = function(data: HardwareInfo): string | false {
  if (data.system === false || data.graphics === false) {
    return false;
  }

  return hasher({
    "system.manufacturer": data.system.manufacturer,
    "system.model": data.system.model,
  });
};

const context: SysInfoState = {
  cpu: false,
  graphics: false,
  mem: false,
  system: false,
  bios: false,
  signature: false,
  permissiveSignature: false,
};

const SysInfoContext = React.createContext(context);
SysInfoContext.displayName = "SysInfoContext";

export function SysInfoProvider({ children }: { children: React.ReactNode }) {
  const needsHardware = !!useRouteMatch(["/settings", "/presets"]);
  const [info, setInfo] = React.useState(context);
  const request = React.useRef<Promise<HardwareInfo>>();

  React.useEffect(() => {
    if (!needsHardware || info.signature) return;
    let active = true;
    if (!request.current) request.current = window.ryzenController.getSystemInfo();
    request.current
      .then(data => {
        if (active) {
          setInfo({
            ...data,
            signature: createMachineSignature(data),
            permissiveSignature: createPermissiveMachineSignature(data),
          });
        }
      })
      .catch(error => {
        request.current = undefined;
        if (active) setInfo({ ...context, error: String(error) });
      });
    return () => {
      active = false;
    };
  }, [needsHardware, info.signature]);

  return <SysInfoContext.Provider value={info}>{children}</SysInfoContext.Provider>;
}

export default SysInfoContext;
export { createMachineSignature, createPermissiveMachineSignature };
