'use client';

import React, { createContext, useContext, useEffect } from 'react';

interface DemoDataContextType {
  showDemoData: boolean;
  setShowDemoData: (value: boolean) => void;
  toggleDemoData: () => void;
  isDemoLoaded: boolean;
  isLoadingStatus: boolean;
  refreshDemoStatus: () => Promise<void>;
  seedDemoData: () => Promise<boolean>;
  resetDemoData: () => Promise<boolean>;
}

const PRODUCTION_CONTEXT_VALUE: DemoDataContextType = {
  showDemoData: false,
  setShowDemoData: () => {},
  toggleDemoData: () => {},
  isDemoLoaded: false,
  isLoadingStatus: false,
  refreshDemoStatus: async () => {},
  seedDemoData: async () => false,
  resetDemoData: async () => true,
};

const DemoDataContext = createContext<DemoDataContextType>(PRODUCTION_CONTEXT_VALUE);

export function DemoDataProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    try {
      localStorage.removeItem('diksha_show_demo_data');
      document.cookie = 'diksha_demo_mode=false; path=/; max-age=0; SameSite=Lax';
    } catch {
      // ignore SSR/storage restrictions
    }
  }, []);

  return (
    <DemoDataContext.Provider value={PRODUCTION_CONTEXT_VALUE}>
      {children}
    </DemoDataContext.Provider>
  );
}

export function useDemoData() {
  return useContext(DemoDataContext);
}
