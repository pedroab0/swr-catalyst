import {
  ensureMswMode,
  getDataMode,
  setDataMode,
  stopMswMode,
} from "@demo/features/core/dataMode";
import type {
  DemoDataMode,
  DemoScenario,
  FailureMode,
  ScenarioPresetId,
} from "@demo/types";
import { useCallback, useEffect, useRef, useState } from "react";

import { getScenario, scenarioPresets, setScenario } from "./scenario";

type UseDemoScenarioParams = {
  onModeFallback: (reason: string) => void;
};

export function useDemoScenario({ onModeFallback }: UseDemoScenarioParams) {
  const [scenario, setScenarioState] = useState<DemoScenario>(() =>
    getScenario()
  );
  const [dataMode, setDataModeState] = useState<DemoDataMode>(() =>
    getDataMode()
  );

  const scenarioRef = useRef(scenario);
  useEffect(() => {
    scenarioRef.current = scenario;
  });

  const setFailureMode = useCallback((nextFailureMode: FailureMode) => {
    const nextScenario: DemoScenario = {
      ...scenarioRef.current,
      failureMode: nextFailureMode,
    };
    scenarioRef.current = nextScenario;
    setScenario(nextScenario);
    setScenarioState(nextScenario);
  }, []);

  const setDelayMs = useCallback((nextDelayMs: number) => {
    const nextScenario: DemoScenario = {
      ...scenarioRef.current,
      delayMs: nextDelayMs,
    };
    scenarioRef.current = nextScenario;
    setScenario(nextScenario);
    setScenarioState(nextScenario);
  }, []);

  const applyPreset = useCallback((presetId: ScenarioPresetId) => {
    const selectedPreset = scenarioPresets.find(
      (preset) => preset.id === presetId
    );
    if (!selectedPreset) {
      return;
    }

    scenarioRef.current = selectedPreset.scenario;
    setScenario(selectedPreset.scenario);
    setScenarioState(selectedPreset.scenario);
  }, []);

  const switchMode = useCallback(
    async (nextMode: DemoDataMode) => {
      if (nextMode === "inMemory") {
        await stopMswMode();
        setDataMode("inMemory");
        setDataModeState("inMemory");
        return "inMemory" as const;
      }

      const result = await ensureMswMode();
      if (!result.enabled) {
        setDataMode("inMemory");
        setDataModeState("inMemory");
        onModeFallback(result.reason ?? "MSW mode failed to start.");
        return "inMemory" as const;
      }

      setDataMode("msw");
      setDataModeState("msw");
      return "msw" as const;
    },
    [onModeFallback]
  );

  return {
    applyPreset,
    dataMode,
    presetList: scenarioPresets,
    scenario,
    setDelayMs,
    setFailureMode,
    switchMode,
  };
}
