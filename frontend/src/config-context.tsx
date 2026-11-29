import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getConfig, type AppConfig } from "./api";

const ConfigContext = createContext<AppConfig>({ authEnabled: false, storageEnabled: false });

export function useConfig(): AppConfig {
  return useContext(ConfigContext);
}

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<AppConfig>({ authEnabled: false, storageEnabled: false });

  useEffect(() => {
    getConfig()
      .then(setConfig)
      .catch(() => setConfig({ authEnabled: false, storageEnabled: false }));
  }, []);

  return <ConfigContext.Provider value={config}>{children}</ConfigContext.Provider>;
}
