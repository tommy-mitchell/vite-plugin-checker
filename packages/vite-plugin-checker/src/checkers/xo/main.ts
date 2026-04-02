import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parentPort } from 'node:worker_threads'
import invariant from 'tiny-invariant'
import { Xo } from 'xo'
import { Checker } from '../../Checker.js'
import { FileDiagnosticManager } from '../../FileDiagnosticManager.js'
import {
  composeCheckerSummary,
  consoleLog,
  diagnosticToConsoleLevel,
  diagnosticToRuntimeError,
  diagnosticToTerminalLog,
  normalizeXoDiagnostic,
  toClientPayload,
} from '../../logger.js'
import {
  ACTION_TYPES,
  type CreateDiagnostic,
  DiagnosticLevel,
} from '../../types.js'

const __filename = fileURLToPath(import.meta.url)

const manager = new FileDiagnosticManager()
let createServeAndBuild: any

const createDiagnostic: CreateDiagnostic<'xo'> = (pluginConfig) => {
  let overlay = true
  let terminal = true

  return {
    config: async ({ enableOverlay, enableTerminal }) => {
      overlay = enableOverlay
      terminal = enableTerminal
    },
    async configureServer({ root }) {
      invariant(pluginConfig.xo, 'config.xo should be `false`')
      const finalConfig =
        pluginConfig.xo === true
          ? {
              root,
              configPath: undefined,
            }
          : {
              root,
              configPath: pluginConfig.xo.configPath,
            }

      const xo = new Xo({
        cwd: finalConfig.root,
        ...(finalConfig.configPath
          ? {
              configFile: path.resolve(
                finalConfig.root,
                finalConfig.configPath,
              ),
            }
          : {}),
      })

      const dispatchDiagnostics = () => {
        const diagnostics = manager.getDiagnostics()
        if (terminal) {
          for (const d of diagnostics) {
            consoleLog(
              diagnosticToTerminalLog(d, 'xo'),
              diagnosticToConsoleLevel(d),
            )
          }

          const errorCount = diagnostics.filter(
            (d) => d.level === DiagnosticLevel.Error,
          ).length
          const warningCount = diagnostics.filter(
            (d) => d.level === DiagnosticLevel.Warning,
          ).length
          consoleLog(
            composeCheckerSummary('xo', errorCount, warningCount),
            errorCount ? 'error' : warningCount ? 'warn' : 'info',
          )
        }

        if (overlay) {
          parentPort?.postMessage({
            type: ACTION_TYPES.overlayError,
            payload: toClientPayload(
              'xo',
              diagnostics.map((d) => diagnosticToRuntimeError(d)),
            ),
          })
        }
      }

      // initial lint
      const report = await xo.lintFiles()
      const diagnostics = report.results

      manager.initWith(diagnostics.flatMap((d) => normalizeXoDiagnostic(d)))
      dispatchDiagnostics()
    },
  }
}

export class XoChecker extends Checker<'xo'> {
  public constructor() {
    super({
      name: 'xo',
      absFilePath: __filename,
      build: {
        buildBin: (config) => {
          const configPath =
            typeof config.xo === 'object' && config.xo.configPath

          if (configPath) {
            return ['xo', ['--config', configPath]]
          }

          return ['xo', ['']]
        },
      },
      createDiagnostic,
    })
  }

  public init() {
    const _createServeAndBuild = super.initMainThread()
    createServeAndBuild = _createServeAndBuild
    super.initWorkerThread()
  }
}

export { createServeAndBuild }
const xoChecker = new XoChecker()
xoChecker.prepare()
xoChecker.init()
