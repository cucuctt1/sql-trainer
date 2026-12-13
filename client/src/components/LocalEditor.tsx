/// <reference types="vite/client" />
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor/editor/editor.api';
import 'monaco-editor/editor/contrib/wordOperations/browser/wordOperations';
import 'monaco-editor/editor/contrib/wordPartOperations/browser/wordPartOperations';
import 'monaco-editor/editor/contrib/suggest/browser/suggestController';
import 'monaco-editor/editor/contrib/find/browser/findController';
import 'monaco-editor/languages/definitions/sql/register';
import 'monaco-editor/editor/contrib/clipboard/browser/clipboard';
import 'monaco-editor/editor/contrib/multicursor/browser/multicursor';
import Worker from 'monaco-editor/editor/editor.worker?worker';

Object.assign(self, { MonacoEnvironment: { getWorker: () => new Worker() } });
loader.config({ monaco });
export default Editor;
