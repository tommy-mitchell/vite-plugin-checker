import { Checker } from '../../Checker.js';
import 'vite';
import '../../types.js';
import 'node:worker_threads';
import 'eslint';
import 'stylelint';
import '../vls/initParams.js';
import 'vscode-languageserver/node';
import 'vscode-uri';
import '../../worker.js';

declare let createServeAndBuild: any;
declare class XoChecker extends Checker<'xo'> {
    constructor();
    init(): void;
}

export { XoChecker, createServeAndBuild };
