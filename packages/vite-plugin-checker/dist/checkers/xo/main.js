import path from "node:path";
import { fileURLToPath } from "node:url";
import { parentPort } from "node:worker_threads";
import invariant from "tiny-invariant";
import { Xo } from "xo";
import { Checker } from "../../Checker.js";
import { FileDiagnosticManager } from "../../FileDiagnosticManager.js";
import {
  composeCheckerSummary,
  consoleLog,
  diagnosticToConsoleLevel,
  diagnosticToRuntimeError,
  diagnosticToTerminalLog,
  normalizeXoDiagnostic,
  toClientPayload
} from "../../logger.js";
import {
  ACTION_TYPES,
  DiagnosticLevel
} from "../../types.js";
const __filename = fileURLToPath(import.meta.url);
const manager = new FileDiagnosticManager();
let createServeAndBuild;
const createDiagnostic = (pluginConfig) => {
  let overlay = true;
  let terminal = true;
  return {
    config: async ({ enableOverlay, enableTerminal }) => {
      overlay = enableOverlay;
      terminal = enableTerminal;
    },
    async configureServer({ root }) {
      invariant(pluginConfig.xo, "config.xo should be `false`");
      const finalConfig = pluginConfig.xo === true ? {
        root,
        configPath: void 0
      } : {
        root,
        configPath: pluginConfig.xo.configPath
      };
      const xo = new Xo({
        cwd: finalConfig.root,
        ...finalConfig.configPath ? {
          configFile: path.resolve(
            finalConfig.root,
            finalConfig.configPath
          )
        } : {}
      });
      const dispatchDiagnostics = () => {
        var _a;
        const diagnostics2 = manager.getDiagnostics();
        if (terminal) {
          for (const d of diagnostics2) {
            consoleLog(
              diagnosticToTerminalLog(d, "xo"),
              diagnosticToConsoleLevel(d)
            );
          }
          const errorCount = diagnostics2.filter(
            (d) => d.level === DiagnosticLevel.Error
          ).length;
          const warningCount = diagnostics2.filter(
            (d) => d.level === DiagnosticLevel.Warning
          ).length;
          consoleLog(
            composeCheckerSummary("xo", errorCount, warningCount),
            errorCount ? "error" : warningCount ? "warn" : "info"
          );
        }
        if (overlay) {
          (_a = parentPort) == null ? void 0 : _a.postMessage({
            type: ACTION_TYPES.overlayError,
            payload: toClientPayload(
              "xo",
              diagnostics2.map((d) => diagnosticToRuntimeError(d))
            )
          });
        }
      };
      const report = await xo.lintFiles();
      const diagnostics = report.results;
      manager.initWith(diagnostics.flatMap((d) => normalizeXoDiagnostic(d)));
      dispatchDiagnostics();
    }
  };
};
class XoChecker extends Checker {
  constructor() {
    super({
      name: "xo",
      absFilePath: __filename,
      build: {
        buildBin: (config) => {
          const configPath = typeof config.xo === "object" && config.xo.configPath;
          if (configPath) {
            return ["xo", ["--config", configPath]];
          }
          return ["xo", [""]];
        }
      },
      createDiagnostic
    });
  }
  init() {
    const _createServeAndBuild = super.initMainThread();
    createServeAndBuild = _createServeAndBuild;
    super.initWorkerThread();
  }
}
const xoChecker = new XoChecker();
xoChecker.prepare();
xoChecker.init();
export {
  XoChecker,
  createServeAndBuild
};
//# sourceMappingURL=main.js.map