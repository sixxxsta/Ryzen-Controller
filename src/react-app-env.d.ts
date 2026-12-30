/// <reference types="react-scripts" />

type Policy = { min: number; max: number; boost: number | null };
type CpuPolicy = { ac: Policy; dc: Policy };
type GameRule = { exe: string; target: string; previous: string | null; error?: boolean };
type PowerPlan = { id: string; name: string; active: boolean };
type PowerState = {
  preview?: CpuPolicy;
  cpuExported?: boolean;
  id: string;
  plans: PowerPlan[];
  policy: CpuPolicy;
  backup: CpuPolicy | null;
};
type PowerRequest =
  | { action: "read" }
  | { action: "apply"; id: string; policy: CpuPolicy; expected: CpuPolicy }
  | { action: "restore"; id: string; expected: CpuPolicy }
  | { action: "activate" | "export"; id: string; target: string }
  | { action: "import"; id: string };
type ThermalRequest = { action: "status" | "read" | "restore" } | { action: "apply"; limit: number; expected?: number };
type ThermalResult = {
  limit?: number;
  previous?: number;
  temperature?: number;
  error?: string;
  original?: number | null;
};
type MonitorSample = {
  time: number;
  cpu: string;
  threads: number;
  onBattery: boolean;
  memory: number;
  total: number;
  load: number | null;
  frequency: number | null;
  temperature: number | null;
  watts: number | null;
};

interface Window {
  ryzenController: {
    platform: string;
    isWindowVisible(): boolean;
    fileExists(filePath: string): boolean;
    settings: {
      get(key: string): any;
      set(key: string, value: any): void;
    };
    getSystemInfo(): Promise<import("./contexts/SysInfoContext").HardwareInfo>;
    thermal(request: ThermalRequest): Promise<ThermalResult>;
    power(request: PowerRequest): Promise<{ result?: PowerState | null; error?: string }>;
    game(
      request: { action: "status" | "stop" } | { action: "start"; exe: string; target: string }
    ): Promise<GameRule | null>;
    onGameChange(callback: (rule: GameRule | null) => void): () => void;
    setTray(profiles: { name: string; policy: CpuPolicy }[], ru: boolean): void;
    onProfileChange(callback: () => void): () => void;
    sample(): Promise<MonitorSample>;
    backgroundMonitoring(enabled: boolean): void;
    stopMonitor(): void;
    openPowerSettings(): Promise<void>;
    executeRyzenAdj(args: Array<string>): Promise<string>;
    setAutoStart(enabled: boolean): Promise<boolean>;
    selectExecutable(): Promise<string | null>;
    openExternal(url: string): Promise<void>;
    writeMissingLocaleKey(locale: string, id: string, fallback?: string): Promise<boolean>;
    focusWindow(): Promise<void>;
    onPowerEvent(callback: (event: "unlock-screen") => void): () => void;
  };
}

/* Add language here */
type AvailableLanguages = keyof typeof import("./locales/LocaleTranslations").default;

type RyzenControllerTabForRyzenAdj = "power" | "cpu" | "gpu";

type RyzenAdjArguments =
  | "--slow-time="
  | "--psi0-current="
  | "--vrmmax-current="
  | "--min-gfxclk="
  | "--max-gfxclk="
  | "--min-fclk-frequency="
  | "--max-fclk-frequency="
  | "--tctl-temp="
  | "--stapm-limit="
  | "--stapm-time="
  | "--fast-limit="
  | "--slow-limit=";

type RyzenAdjConverter = "toHex" | "roundTen" | "toThousand" | null;

type RyzenAdjOptionDefinition = {
  description: string;
  label: string;
  tab: RyzenControllerTabForRyzenAdj;
  min: number;
  max: number;
  step: number;
  default: number;
  ryzenadj_arg: RyzenAdjArguments;
  ryzenadj_value_convert: RyzenAdjConverter;
};

type RyzenAdjOptionValue = {
  enabled: boolean;
  value: number;
};

type RyzenAdjOptionListType = { [args in RyzenAdjArguments]: RyzenAdjOptionValue };
type RyzenAdjOptionListNamedType = { [name: string]: RyzenAdjOptionListType };

type PartialRyzenAdjOptionListType = { [args in RyzenAdjArguments]?: RyzenAdjOptionValue };
type PartialRyzenAdjOptionListNamedType = {
  [name: string]: PartialRyzenAdjOptionListType;
};

type RyzenAdjOptionContextType = {
  update(name: RyzenAdjArguments, value: Partial<RyzenAdjOptionValue>): void;
  list: PartialRyzenAdjOptionListType;
};

type RyzenControllerSettingsNames =
  | "autoStartOnBoot"
  | "minimizeOnLaunch"
  | "minimizeToTray"
  | "reApplyPeriodically"
  | "statusUpdateInterval"
  | "ryzenAdjPath"
  | "onLaptopPluggedIn"
  | "onLaptopPluggedOut"
  | "onRCStart"
  | "onSessionResume";

type RyzenControllerSettings = {
  autoStartOnBoot: boolean;
  minimizeOnLaunch: boolean;
  minimizeToTray: boolean;
  reApplyPeriodically: number | false;
  statusUpdateInterval: number;
  ryzenAdjPath: string;
  onLaptopPluggedIn: string | false;
  onLaptopPluggedOut: string | false;
  onRCStart: string | false;
  onSessionResume: string | false;
};

type RyzenControllerSettingDefinition = {
  displayTitle: boolean;
  name: string;
  short_description: string;
  description?: string;
  type: "boolean" | "range" | "path";
  default: boolean | number | string;
  compatibility: {
    win32: boolean;
    linux: boolean;
  };
  apply(value: boolean | number | string): Promise<string | boolean>;
};

type RyzenControllerSettingDefinitionList = {
  [args in RyzenControllerSettingsNames]: RyzenControllerSettingDefinition;
};

type RyzenControllerAppContextType = {
  latestSettings: RyzenAdjOptionListType;
  currentSettings: RyzenAdjOptionListType;
  presets: RyzenAdjOptionListNamedType;
  settings: RyzenControllerSettings;
  updateLatestSettings(): void;
  updateCurrentSettings(list: PartialRyzenAdjOptionListType): void;
  addPreset(name: string, preset: PartialRyzenAdjOptionListType): void;
  removePreset(name: keyof RyzenAdjOptionListNamedType): void;
  updateSettings(settings: Partial<RyzenControllerSettings>): void;
};
