import * as React from "react";
import { useRouteMatch } from "react-router-dom";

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
  error?: string;
};

const context: SysInfoState = {
  cpu: false,
  graphics: false,
  mem: false,
  system: false,
  bios: false,
};

const SysInfoContext = React.createContext(context);
SysInfoContext.displayName = "SysInfoContext";

export function SysInfoProvider({ children }: { children: React.ReactNode }) {
  const needsHardware = !!useRouteMatch("/settings");
  const [info, setInfo] = React.useState(context);
  const request = React.useRef<Promise<HardwareInfo>>();

  React.useEffect(() => {
    if (!needsHardware) return;
    let active = true;
    if (!request.current) request.current = window.ryzenController.getSystemInfo();
    request.current
      .then(data => {
        if (active) setInfo(data);
      })
      .catch(error => {
        request.current = undefined;
        if (active) setInfo({ ...context, error: String(error) });
      });
    return () => {
      active = false;
    };
  }, [needsHardware]);

  return <SysInfoContext.Provider value={info}>{children}</SysInfoContext.Provider>;
}

export default SysInfoContext;
