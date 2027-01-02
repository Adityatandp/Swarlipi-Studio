import {
  MAX_DOCUMENT_BYTES,
  parseDocumentJson,
  sanitizeFilename,
  serializeDocument,
  type PluginContext,
  type SwarlipiDocument,
  type SwarlipiPlugin,
} from '../../core';
import { el, svg } from '../../ui/dom';

export const OBJECT_URL_REVOKE_DELAY_MS = 1000;

/**
 * Determine whether the active document contains meaningful user content
 * so opening another file asks for confirmation before discarding unsaved work (fixes A5).
 */
export function hasDocumentContent(doc: SwarlipiDocument): boolean {
  const m = doc.meta;
  if (
    m.title.trim() ||
    m.raga.trim() ||
    m.laya.trim() ||
    m.composer.trim() ||
    (m.thaat ?? '').trim() ||
    (m.aaroh ?? '').trim() ||
    (m.avaroh ?? '').trim() ||
    (m.pakad ?? '').trim() ||
    (m.vadi ?? '').trim() ||
    (m.samvadi ?? '').trim() ||
    (m.samay ?? '').trim() ||
    (m.form ?? '').trim() ||
    (m.keySa ?? '').trim() ||
    (m.notes ?? '').trim() ||
    (typeof m.tempoBpm === 'number' && Number.isFinite(m.tempoBpm) && m.tempoBpm > 0)
  ) {
    return true;
  }

  if (doc.sections.length > 1) return true;

  for (const section of doc.sections) {
    if (section.mode === 'freeform') {
      const freeformLines = section.freeformLines ?? [];
      if (freeformLines.length > 1) return true;
      for (const line of freeformLines) {
        if (line.swaras.length > 0 || line.lyric.trim().length > 0) {
          return true;
        }
      }
      continue;
    }

    if (section.avartans.length > 1) return true;
    for (const av of section.avartans) {
      for (const cell of av.beats) {
        if (cell.swaras.length > 0 || cell.lyric.trim().length > 0) {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * Trigger a browser download for a Blob with deferred `URL.revokeObjectURL`
 * (fixes Bug #9 synchronous revoke breaking downloads in Safari/Firefox/slow devices).
 */
export function downloadBlobFile(
  blob: Blob,
  filename: string,
  revokeDelayMs = OBJECT_URL_REVOKE_DELAY_MS,
): ReturnType<typeof setTimeout> {
  const url = URL.createObjectURL(blob);
  const anchor = el('a', {
    attrs: {
      href: url,
      download: filename,
      rel: 'noopener',
    },
    className: 'sr-only',
  });

  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
  }

  return setTimeout(() => {
    URL.revokeObjectURL(url);
  }, revokeDelayMs);
}

export interface BuiltinFileIoPluginOptions {
  onBeforeSave?: () => void;
  onBeforeOpen?: () => void;
  confirmReplace?: (currentTitle: string, nextTitle: string) => Promise<boolean>;
  revokeDelayMs?: number;
}

export function createBuiltinFileIoPlugin(
  options: BuiltinFileIoPluginOptions = {},
): SwarlipiPlugin {
  return {
    id: 'builtin-file-io',
    version: '2.0.0',
    description: 'Save and open validated .swarlipi v2 and legacy v1 project files',
    activate(ctx: PluginContext) {
      const pendingTimers = new Set<ReturnType<typeof setTimeout>>();
      let fileInputEl: HTMLInputElement | null = null;

      const saveProject = () => {
        options.onBeforeSave?.();
        const doc = ctx.store.getState();
        const json = serializeDocument(doc);
        const filename = `${sanitizeFilename(doc.meta.title)}.swarlipi`;
        const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
        const timer = downloadBlobFile(
          blob,
          filename,
          options.revokeDelayMs ?? OBJECT_URL_REVOKE_DELAY_MS,
        );
        pendingTimers.add(timer);
        const cleanupTimer = setTimeout(
          () => pendingTimers.delete(timer),
          (options.revokeDelayMs ?? OBJECT_URL_REVOKE_DELAY_MS) + 50,
        );
        pendingTimers.add(cleanupTimer);
        ctx.toast(`Saved "${filename}".`, 'success');
        return { filename, bytes: blob.size };
      };

      const handleFileSelected = async (file: File | undefined) => {
        if (!file) return;
        options.onBeforeOpen?.();

        if (file.size > MAX_DOCUMENT_BYTES) {
          ctx.toast(
            `File "${file.name}" exceeds maximum allowed size (${Math.round(MAX_DOCUMENT_BYTES / (1024 * 1024))} MB).`,
            'error',
          );
          return;
        }

        let raw: string;
        try {
          raw = await file.text();
        } catch {
          ctx.toast(`Could not read "${file.name}".`, 'error');
          return;
        }

        const result = parseDocumentJson(raw, ctx.taals, ctx.migrations);
        if (!result.ok) {
          ctx.toast(`Invalid project file: ${result.error}`, 'error');
          return;
        }

        const currentDoc = ctx.store.getState();
        if (hasDocumentContent(currentDoc) && options.confirmReplace) {
          const ok = await options.confirmReplace(
            currentDoc.meta.title.trim() || 'Untitled composition',
            result.doc.meta.title.trim() || file.name,
          );
          if (!ok) {
            return;
          }
        }

        ctx.store.dispatch(result.doc, { history: 'push', reason: 'file:open' });

        const label = result.doc.meta.title.trim() || file.name;
        if (result.warnings.length > 0) {
          ctx.toast(
            `Opened "${label}" with ${result.warnings.length} warning(s): ${result.warnings[0]}`,
            'warning',
          );
        } else {
          ctx.toast(`Opened "${label}".`, 'success');
        }
      };

      const triggerOpen = () => {
        fileInputEl?.click();
      };

      const unregExporter = ctx.exporters.register({
        id: 'swarlipi-v2',
        label: 'Swarlipi Project (.swarlipi)',
        description: 'Versioned v2 JSON composition file with canonical swara AST',
        mimeType: 'application/json',
        extension: 'swarlipi',
        export: (doc) => serializeDocument(doc),
      });

      const unregImporter = ctx.importers.register({
        id: 'swarlipi-v1-v2',
        label: 'Swarlipi Project (v1 / v2)',
        description: 'Validates v2 files and safely migrates legacy v1 HTML files via allowlist',
        extensions: ['swarlipi', 'json'],
        mimeTypes: ['application/json'],
        import: (input) => {
          const raw = typeof input === 'string' ? input : new TextDecoder('utf-8').decode(input);
          return parseDocumentJson(raw, ctx.taals, ctx.migrations);
        },
      });

      const unregSaveCmd = ctx.commands.register({
        id: 'file.save',
        label: 'Save .swarlipi project file',
        keybinding: 'Mod+S',
        category: 'File',
        execute: () => {
          saveProject();
        },
      });

      const unregOpenCmd = ctx.commands.register({
        id: 'file.open',
        label: 'Open .swarlipi project file',
        keybinding: 'Mod+O',
        category: 'File',
        execute: () => {
          triggerOpen();
        },
      });

      const unregToolbar = ctx.ui.toolbar.register({
        id: 'file-io-controls',
        group: 'right',
        order: 10,
        render(container) {
          const fileInput = el('input', {
            id: 'fileOpenInput',
            type: 'file',
            className: 'sr-only',
            attrs: {
              accept: '.swarlipi,application/json,.json',
              'aria-label': 'Open Swarlipi project file',
            },
            on: {
              change: () => {
                const file = fileInput.files?.[0];
                void handleFileSelected(file).finally(() => {
                  fileInput.value = '';
                });
              },
            },
          });
          fileInputEl = fileInput;

          const openBtn = el('button', {
            id: 'btnOpen',
            type: 'button',
            className: 'btn btn-header',
            title: 'Open .swarlipi file (Ctrl+O)',
            attrs: { 'aria-label': 'Open project file' },
            children: [
              svg(
                'svg',
                {
                  viewBox: '0 0 24 24',
                  width: 15,
                  height: 15,
                  fill: 'none',
                  stroke: 'currentColor',
                  'stroke-width': 2,
                  'stroke-linecap': 'round',
                  'stroke-linejoin': 'round',
                  'aria-hidden': 'true',
                  focusable: 'false',
                },
                [
                  svg('path', {
                    d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
                  }),
                ],
              ),
              'Open',
            ],
            on: {
              click: () => triggerOpen(),
            },
          });

          const saveBtn = el('button', {
            id: 'btnSave',
            type: 'button',
            className: 'btn btn-header',
            title: 'Save .swarlipi file (Ctrl+S)',
            attrs: { 'aria-label': 'Save project file' },
            children: [
              svg(
                'svg',
                {
                  viewBox: '0 0 24 24',
                  width: 15,
                  height: 15,
                  fill: 'none',
                  stroke: 'currentColor',
                  'stroke-width': 2,
                  'stroke-linecap': 'round',
                  'stroke-linejoin': 'round',
                  'aria-hidden': 'true',
                  focusable: 'false',
                },
                [
                  svg('path', {
                    d: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z',
                  }),
                  svg('polyline', { points: '17 21 17 13 7 13 7 21' }),
                  svg('polyline', { points: '7 3 7 8 15 8' }),
                ],
              ),
              'Save',
            ],
            on: {
              click: () => saveProject(),
            },
          });

          const wrap = el('div', {
            className: 'header-group',
            children: [fileInput, openBtn, saveBtn],
          });
          container.appendChild(wrap);

          return () => {
            if (fileInputEl === fileInput) {
              fileInputEl = null;
            }
            wrap.remove();
          };
        },
      });

      return () => {
        unregToolbar();
        unregOpenCmd();
        unregSaveCmd();
        unregImporter();
        unregExporter();
        for (const timer of pendingTimers) {
          clearTimeout(timer);
        }
        pendingTimers.clear();
      };
    },
  };
}

export const builtinFileIoPlugin: SwarlipiPlugin = createBuiltinFileIoPlugin();
