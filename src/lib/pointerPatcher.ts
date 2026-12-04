import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface PointerPatchOptions {
  code: string;
  language?: 'javascript' | 'typescript' | 'python' | 'cpp' | 'lua' | string;
  snapshot: {
    stepIndex?: number;
    line?: number;
    callStack?: Array<{
      fnName?: string;
      line?: number;
      locals?: Record<string, string>;
      typedLocals?: Record<string, { value?: string; type?: string; refId?: string }>;
    }>;
    heap?: Array<{ id: string; kind?: string; fields?: Record<string, unknown> }>;
    edges?: Array<{ fromId: string; field: string; toId: string; kind?: string }>;
  };
  fromNodeId: string;
  field: string;
  toNodeId: string;
  isStackPtr?: boolean;
  stackVarName?: string;
  caseObj?: { id?: string; slug?: string };
}

export interface PointerPatchResult {
  patched: boolean;
  code: string;
  statement: string;
  lineInserted: number;
  note: string;
}

interface PointerPatcherEngine {
  patchPointerAssignment: (options: PointerPatchOptions) => PointerPatchResult;
  resolveNodeExpression: (
    targetAddr: string,
    snapshot: PointerPatchOptions['snapshot'],
    language: string,
    codeStr: string,
    avoidExpr?: string
  ) => string | null;
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const patcherPath = resolve(__dirname, '../../public/pointer-patcher.js');
const patcherSource = readFileSync(patcherPath, 'utf8');
const mod: { exports: Partial<PointerPatcherEngine> } = { exports: {} };
new Function('module', 'exports', patcherSource)(mod, mod.exports);

const engine = mod.exports as PointerPatcherEngine;

export const patchPointerAssignment = engine.patchPointerAssignment;
export const resolveNodeExpression = engine.resolveNodeExpression;
export default engine;
