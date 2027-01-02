import {
  countTruncatedBeats,
  resizeDocumentTaal,
  type DocumentMeta,
  type DocumentStore,
  type MetaSwaraAstKey,
  type MetaSwaraKey,
  type SwarlipiDocument,
  type TaalRegistry,
  type ToastKind,
} from '../core';
import { renderAstToContainer } from '../editor/astRenderer';
import type { CellController } from '../editor/cellController';
import { parsePlainTextToAst } from '../editor/domToAst';
import { RUPAK_NOTATION_NOTE } from '../plugins/builtin-taals';
import { clearNode, el } from './dom';
import { icon } from './icons';
import type { ModalManager } from './modal';

export interface MetadataBarOptions {
  store: DocumentStore;
  taals: TaalRegistry;
  modal: ModalManager;
  toast: (message: string, kind?: ToastKind) => void;
  cellController?: CellController;
}

const FORM_OPTIONS = [
  '',
  'Khayal (Vilambit)',
  'Khayal (Madhya / Drut)',
  'Dhrupad',
  'Dhamar',
  'Thumri',
  'Dadra',
  'Tarana',
  'Gat (Instrumental)',
  'Bhajan / Devotional',
  'Ghazal',
  'Sargam Geet',
  'Alankar / Practice',
];

type StringMetaKey = Exclude<
  keyof DocumentMeta,
  'tempoBpm' | 'createdAt' | 'updatedAt' | MetaSwaraAstKey
>;

/**
 * Composition metadata bar:
 * - Title, Raga, Taal dropdown (all 14 built-in taals + Rupak note), Laya, Composer, Form/Genre, BPM
 * - View toggles: Theka bols row, Split 8+8 view, Notation Legend
 * - Collapsible extended Raga metadata strip (Thaat, Samay, plus full Bhatkhande swara AST editors for Vadi, Samvadi, Aaroh, Avaroh, Pakad)
 * - Every `<label>` has matching `for` attribute (accessibility fix)
 * - Mirrored `.meta-value-print` `.print-only` wrapped text spans (fixes A8 clipping in PDF/print!)
 * - Undo-tracked edits with `groupKey` coalescing & blur flush (fixes Bug #7!)
 * - Taal-switch truncation warning modal with Cancel / Truncate (undoable) / Reflow (fixes Bug #10!)
 */
export class MetadataBar {
  readonly element: HTMLElement;
  readonly compositionHeaderElement: HTMLElement;

  private readonly store: DocumentStore;
  private readonly taals: TaalRegistry;
  private readonly modal: ModalManager;
  private readonly toast: (message: string, kind?: ToastKind) => void;
  private readonly cellController?: CellController;

  private readonly titleInput: HTMLInputElement;
  private readonly titlePrint: HTMLElement;
  private readonly compositionTitleInput: HTMLInputElement;
  private readonly compositionTitlePrint: HTMLElement;
  private readonly taalSelect: HTMLSelectElement;
  private readonly taalPrint: HTMLElement;
  private readonly rupakHint: HTMLElement;
  private readonly thekaToggle: HTMLInputElement;
  private readonly splitToggle: HTMLInputElement;
  private readonly legendToggle: HTMLInputElement;
  private readonly detailsToggle: HTMLButtonElement;
  private readonly detailsPanel: HTMLElement;

  private readonly stringInputs = new Map<StringMetaKey, HTMLInputElement>();
  private readonly stringPrints = new Map<StringMetaKey, HTMLElement>();
  private readonly swaraMetaEditors = new Map<MetaSwaraKey, HTMLElement>();
  private readonly formSelect: HTMLSelectElement;
  private readonly formPrint: HTMLElement;
  private readonly bpmInput: HTMLInputElement;
  private readonly bpmPrint: HTMLElement;

  constructor(options: MetadataBarOptions) {
    this.store = options.store;
    this.taals = options.taals;
    this.modal = options.modal;
    this.toast = options.toast;
    this.cellController = options.cellController;

    // Block 1 — Raga Name / Sheet Title row
    const titleLabel = el('label', {
      htmlFor: 'metaTitle',
      className: 'sr-only',
      text: 'Raga name / sheet title',
    });
    this.titleInput = el('input', {
      id: 'metaTitle',
      type: 'text',
      className: 'meta-title-input meta-control-interactive',
      lang: 'hi',
      placeholder: 'Raga Name / Title…',
      on: {
        input: () => this.updateStringMeta('title', this.titleInput.value),
        blur: () => this.store.flushHistoryGroup(),
      },
    });
    this.titlePrint = el('h1', {
      className: 'meta-value-print print-only meta-title-print',
      lang: 'hi',
    });
    this.stringInputs.set('title', this.titleInput);
    this.stringPrints.set('title', this.titlePrint);

    // Block 2 — Bandish / Composition Title row
    const compTitleLabel = el('label', {
      htmlFor: 'metaCompositionTitle',
      className: 'sr-only',
      text: 'Bandish or composition title',
    });
    this.compositionTitleInput = el('input', {
      id: 'metaCompositionTitle',
      type: 'text',
      className: 'meta-composition-title-input meta-control-interactive',
      lang: 'hi',
      placeholder: 'Bandish / Composition Title…',
      on: {
        input: () => this.updateStringMeta('compositionTitle', this.compositionTitleInput.value),
        blur: () => this.store.flushHistoryGroup(),
      },
    });
    this.compositionTitlePrint = el('h2', {
      className: 'meta-value-print print-only meta-composition-title-print',
      lang: 'hi',
    });
    this.stringInputs.set('compositionTitle', this.compositionTitleInput);
    this.stringPrints.set('compositionTitle', this.compositionTitlePrint);

    // Core grid fields
    const ragaField = this.buildTextField(
      'metaRaga',
      'Raga',
      'raga',
      'e.g. Yaman, Bhairavi…',
      true,
    );
    const layaField = this.buildTextField('metaLaya', 'Laya / Tempo', 'laya', 'e.g. Madhya Laya');
    const composerField = this.buildTextField(
      'metaComposer',
      'Composer / Artist',
      'composer',
      'e.g. Pt. Bhatkhande',
      true,
    );

    // Taal select
    this.taalSelect = el('select', {
      id: 'metaTaal',
      className: 'meta-select meta-control-interactive',
      on: { change: () => this.handleTaalSelection(this.taalSelect.value) },
    });
    this.taalPrint = el('span', { className: 'meta-value-print print-only' });
    this.rupakHint = el('p', {
      className: 'meta-rupak-hint',
      hidden: true,
      text: RUPAK_NOTATION_NOTE,
    });
    this.populateTaalOptions();

    const taalField = el('div', {
      className: 'meta-field',
      children: [
        el('label', { htmlFor: 'metaTaal', className: 'meta-label', text: 'Taal' }),
        this.taalSelect,
        this.taalPrint,
      ],
    });

    // Display preference toggles (Theka row, 8+8 split, Legend)
    this.thekaToggle = el('input', {
      id: 'prefThekaRow',
      type: 'checkbox',
      on: {
        change: () =>
          this.store.dispatch(
            (doc) => {
              doc.preferences = { ...doc.preferences, showThekaRow: this.thekaToggle.checked };
              return doc;
            },
            { history: 'none', reason: 'pref:theka' },
          ),
      },
    });
    this.splitToggle = el('input', {
      id: 'prefSplit16',
      type: 'checkbox',
      on: {
        change: () =>
          this.store.dispatch(
            (doc) => {
              doc.preferences = { ...doc.preferences, compactSplit16: this.splitToggle.checked };
              return doc;
            },
            { history: 'none', reason: 'pref:split' },
          ),
      },
    });
    this.legendToggle = el('input', {
      id: 'prefShowLegend',
      type: 'checkbox',
      checked: true,
      on: {
        change: () =>
          this.store.dispatch(
            (doc) => {
              doc.preferences = {
                ...doc.preferences,
                showNotationLegend: this.legendToggle.checked,
              };
              return doc;
            },
            { history: 'none', reason: 'pref:legend' },
          ),
      },
    });

    const rowSizePresets = [
      { label: 'Compact', beatWidth: '48px', swaraHeight: '4.0rem', lyricHeight: '2.1rem' },
      { label: 'Normal', beatWidth: '58px', swaraHeight: '4.6rem', lyricHeight: '2.4rem' },
      { label: 'Tall', beatWidth: '76px', swaraHeight: '6.0rem', lyricHeight: '3.0rem' },
      { label: 'XL', beatWidth: '96px', swaraHeight: '7.6rem', lyricHeight: '3.6rem' },
    ] as const;

    const ROW_SIZE_KEY = 'swarlipi_row_size';
    let rowSizeIdx = 1;
    try {
      const raw = localStorage.getItem(ROW_SIZE_KEY);
      const saved = raw !== null ? Number(raw) : NaN;
      if (Number.isInteger(saved) && saved >= 0 && saved < rowSizePresets.length) {
        rowSizeIdx = saved;
      }
    } catch {
      // Ignore storage errors cleanly.
    }

    const rowSizeLabel = el('span', { className: 'row-size-label' });
    const rowSizeDecBtn = el('button', {
      id: 'btnRowSizeDec',
      type: 'button',
      className: 'row-size-btn',
      text: '−',
      attrs: { 'aria-label': 'Decrease row size', title: 'Decrease row height and beat width' },
    });
    const rowSizeIncBtn = el('button', {
      id: 'btnRowSizeInc',
      type: 'button',
      className: 'row-size-btn',
      text: '+',
      attrs: { 'aria-label': 'Increase row size', title: 'Increase row height and beat width' },
    });

    const applyRowSize = (idx: number) => {
      rowSizeIdx = Math.max(0, Math.min(rowSizePresets.length - 1, idx));
      const preset = rowSizePresets[rowSizeIdx]!;
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--beat-min-width', preset.beatWidth);
      rootStyle.setProperty('--swara-min-height', preset.swaraHeight);
      rootStyle.setProperty('--lyric-min-height', preset.lyricHeight);
      rowSizeLabel.textContent = preset.label;
      rowSizeDecBtn.disabled = rowSizeIdx === 0;
      rowSizeIncBtn.disabled = rowSizeIdx === rowSizePresets.length - 1;
      try {
        localStorage.setItem(ROW_SIZE_KEY, String(rowSizeIdx));
      } catch {
        // Ignore storage errors cleanly.
      }
    };

    rowSizeDecBtn.addEventListener('click', () => applyRowSize(rowSizeIdx - 1));
    rowSizeIncBtn.addEventListener('click', () => applyRowSize(rowSizeIdx + 1));
    applyRowSize(rowSizeIdx);

    const rowSizeControl = el('div', {
      className: 'row-size-control',
      attrs: { role: 'group', 'aria-label': 'Row size' },
      children: [
        el('span', { className: 'row-size-prefix', text: 'Row:' }),
        rowSizeDecBtn,
        rowSizeLabel,
        rowSizeIncBtn,
      ],
    });

    const prefsBar = el('div', {
      className: 'meta-prefs-bar no-print',
      attrs: { role: 'group', 'aria-label': 'Display options' },
      children: [
        el('label', {
          htmlFor: 'prefThekaRow',
          className: 'meta-toggle-label',
          children: [this.thekaToggle, ' Show Theka bols'],
        }),
        el('label', {
          htmlFor: 'prefSplit16',
          className: 'meta-toggle-label',
          children: [this.splitToggle, ' Split 8+8 view'],
        }),
        el('label', {
          htmlFor: 'prefShowLegend',
          className: 'meta-toggle-label',
          children: [this.legendToggle, ' Notation legend'],
        }),
        rowSizeControl,
      ],
    });

    // Collapsible extended Raga metadata strip
    this.detailsPanel = el('div', {
      id: 'metaExtendedDetails',
      className: 'meta-details',
      hidden: true,
    });

    this.detailsToggle = el('button', {
      id: 'btnMetaDetails',
      type: 'button',
      className: 'meta-details-toggle no-print',
      attrs: {
        'aria-expanded': 'false',
        'aria-controls': 'metaExtendedDetails',
      },
      on: { click: () => this.toggleDetails() },
      children: [icon('chevronDown', { size: 14 }), 'Raga & Performance Details'],
    });

    this.formSelect = el('select', {
      id: 'metaForm',
      className: 'meta-select meta-control-interactive',
      on: {
        change: () => {
          this.updateStringMeta('form', this.formSelect.value);
          this.store.flushHistoryGroup();
        },
      },
      children: FORM_OPTIONS.map((opt) =>
        el('option', { value: opt, text: opt || '— Select form —' }),
      ),
    });
    this.formPrint = el('span', { className: 'meta-value-print print-only' });

    this.bpmInput = el('input', {
      id: 'metaBpm',
      type: 'number',
      className: 'meta-input meta-control-interactive',
      placeholder: 'e.g. 120',
      attrs: { min: 20, max: 320, step: 1 },
      on: {
        input: () => this.updateBpm(this.bpmInput.value),
        blur: () => this.store.flushHistoryGroup(),
      },
    });
    this.bpmPrint = el('span', { className: 'meta-value-print print-only' });

    const formField = el('div', {
      className: 'meta-field',
      children: [
        el('label', { htmlFor: 'metaForm', className: 'meta-label', text: 'Form / Genre' }),
        this.formSelect,
        this.formPrint,
      ],
    });
    const bpmField = el('div', {
      className: 'meta-field',
      children: [
        el('label', { htmlFor: 'metaBpm', className: 'meta-label', text: 'BPM' }),
        this.bpmInput,
        this.bpmPrint,
      ],
    });

    this.detailsPanel.appendChild(
      el('div', {
        className: 'meta-grid meta-grid-wide',
        children: [
          ragaField,
          this.buildTextField('metaThaat', 'Thaat', 'thaat', 'e.g. Kalyan'),
          this.buildTextField(
            'metaSamay',
            'Samay (Time)',
            'samay',
            'e.g. 1st Prahar of night',
            false,
            'meta-field-span-2',
          ),
          this.buildSwaraMetaField('metaVadi', 'Vadi', 'vadi', 'e.g. ग'),
          this.buildSwaraMetaField('metaSamvadi', 'Samvadi', 'samvadi', 'e.g. नि'),
          this.buildSwaraMetaField(
            'metaAaroh',
            'Aaroh',
            'aaroh',
            'e.g. नि़ रे ग म॑ ध नि सां',
            'meta-field-span-2',
          ),
          this.buildSwaraMetaField(
            'metaAvaroh',
            'Avaroh',
            'avaroh',
            'e.g. सां नि ध प म॑ ग रे सा',
            'meta-field-span-2',
          ),
          this.buildSwaraMetaField(
            'metaPakad',
            'Pakad',
            'pakad',
            'e.g. नि़ रे ग, म॑ प, ग रे, नि़ रे सा',
            'meta-field-span-2',
          ),
        ],
      }),
    );

    // Block 1 — Top Raga Header & collapsible Raga Details (toggle directly above panel!)
    this.element = el('section', {
      className: 'metadata-panel metadata-raga-panel',
      attrs: { 'aria-label': 'Raga details' },
      children: [
        el('div', {
          className: 'meta-title-row',
          children: [titleLabel, this.titleInput, this.titlePrint],
        }),
        el('div', {
          className: 'meta-details-section',
          children: [
            el('div', {
              className: 'meta-actions-row',
              children: [this.detailsToggle],
            }),
            this.detailsPanel,
          ],
        }),
      ],
    });

    // Block 2 — Bandish / Composition Title & Performance Header (sits right above Sthayi grid)
    this.compositionHeaderElement = el('section', {
      className: 'metadata-panel metadata-composition-panel pdf-protect',
      attrs: { 'aria-label': 'Bandish and composition details' },
      children: [
        el('div', {
          className: 'meta-composition-title-row',
          children: [compTitleLabel, this.compositionTitleInput, this.compositionTitlePrint],
        }),
        el('div', {
          className: 'meta-grid meta-grid-composition',
          children: [taalField, layaField, formField, bpmField, composerField],
        }),
        this.rupakHint,
        el('div', {
          className: 'meta-prefs-row no-print',
          children: [prefsBar],
        }),
      ],
    });
  }

  populateTaalOptions(): void {
    const prevValue = this.taalSelect.value;
    clearNode(this.taalSelect);
    const list = this.taals.list();
    for (const taal of list) {
      const option = el('option', {
        value: taal.id,
        text: `${taal.name} — ${taal.beats} matras`,
      });
      if (taal.note) {
        option.title = taal.note;
      }
      this.taalSelect.appendChild(option);
    }
    if (prevValue && this.taals.has(prevValue)) {
      this.taalSelect.value = prevValue;
    }
  }

  syncFromDocument(doc: SwarlipiDocument, force = false): void {
    const activeEl = document.activeElement;

    for (const [key, input] of this.stringInputs.entries()) {
      const val = doc.meta[key] ?? '';
      if (force || activeEl !== input) {
        input.value = val;
      }
      const printEl = this.stringPrints.get(key);
      if (printEl) {
        printEl.textContent = val;
      }
    }

    const taal = doc.taal.custom ?? this.taals.get(doc.taal.id) ?? this.taals.get('teentaal');
    if (taal) {
      if (this.taalSelect.value !== taal.id && this.taals.has(taal.id)) {
        this.taalSelect.value = taal.id;
      }
      this.taalPrint.textContent = `${taal.name} (${taal.beats} matras)`;
      this.rupakHint.hidden = taal.id !== 'rupak';
    }

    const formVal = doc.meta.form ?? '';
    if (force || activeEl !== this.formSelect) {
      this.formSelect.value = formVal;
    }
    this.formPrint.textContent = formVal;

    const bpmStr = doc.meta.tempoBpm !== undefined ? String(doc.meta.tempoBpm) : '';
    if (force || activeEl !== this.bpmInput) {
      this.bpmInput.value = bpmStr;
    }
    this.bpmPrint.textContent = bpmStr ? `${bpmStr} BPM` : '';

    for (const [key, editorEl] of this.swaraMetaEditors.entries()) {
      editorEl.lang = doc.script === 'deva' ? 'hi' : 'en';
      if (!force && activeEl === editorEl) {
        continue;
      }
      const astKey = `${key}Ast` as MetaSwaraAstKey;
      const ast = doc.meta[astKey];
      if (ast && ast.length > 0) {
        renderAstToContainer(editorEl, ast);
      } else {
        const legacy = doc.meta[key] ?? '';
        if (legacy) {
          renderAstToContainer(editorEl, parsePlainTextToAst(legacy));
        } else {
          clearNode(editorEl);
        }
      }
    }

    this.thekaToggle.checked = Boolean(doc.preferences?.showThekaRow);
    this.splitToggle.checked = Boolean(doc.preferences?.compactSplit16);
    this.legendToggle.checked = doc.preferences?.showNotationLegend !== false;
  }

  private buildSwaraMetaField(
    id: string,
    labelText: string,
    key: MetaSwaraKey,
    placeholder: string,
    extraClass?: string,
  ): HTMLElement {
    const labelId = `${id}Label`;
    const editorEl = el('div', {
      id,
      className: 'meta-input meta-swara-input',
      lang: 'hi',
      attrs: {
        contenteditable: 'true',
        role: 'textbox',
        'aria-multiline': 'false',
        'aria-labelledby': labelId,
        'data-placeholder': placeholder,
        'data-meta-key': key,
        spellcheck: 'false',
      },
    });
    if (this.cellController) {
      this.cellController.bindCell(editorEl, {
        sectionId: '__meta__',
        rowId: key,
        beatIndex: 0,
        field: 'swaras',
        mode: 'meta',
        metaKey: key,
      });
    }
    this.swaraMetaEditors.set(key, editorEl);

    const labelEl = el('span', {
      id: labelId,
      className: 'meta-label',
      text: labelText,
      style: { cursor: 'pointer' },
      on: { click: () => editorEl.focus() },
    });

    return el('div', {
      className: extraClass ? `meta-field ${extraClass}` : 'meta-field',
      children: [labelEl, editorEl],
    });
  }

  private buildTextField(
    id: string,
    labelText: string,
    key: StringMetaKey,
    placeholder: string,
    hindi = false,
    extraClass?: string,
  ): HTMLElement {
    const input = el('input', {
      id,
      type: 'text',
      className: 'meta-input meta-control-interactive',
      placeholder,
      lang: hindi ? 'hi' : undefined,
      on: {
        input: () => this.updateStringMeta(key, input.value),
        blur: () => this.store.flushHistoryGroup(),
      },
    });
    const printVal = el('span', {
      className: 'meta-value-print print-only',
      lang: hindi ? 'hi' : undefined,
    });
    this.stringInputs.set(key, input);
    this.stringPrints.set(key, printVal);

    return el('div', {
      className: extraClass ? `meta-field ${extraClass}` : 'meta-field',
      children: [
        el('label', { htmlFor: id, className: 'meta-label', text: labelText }),
        input,
        printVal,
      ],
    });
  }

  private updateStringMeta(key: StringMetaKey, value: string): void {
    const printEl = this.stringPrints.get(key);
    if (printEl) {
      printEl.textContent = value;
    }
    this.store.dispatch(
      (doc) => {
        if ((doc.meta[key] ?? '') === value) {
          return doc;
        }
        doc.meta[key] = value;
        doc.meta.updatedAt = new Date().toISOString();
        return doc;
      },
      {
        history: 'push',
        groupKey: `meta:${key}`,
        reason: `meta:${key}`,
      },
    );
  }

  private updateBpm(raw: string): void {
    const trimmed = raw.trim();
    const num = trimmed === '' ? undefined : Number(trimmed);
    const valid =
      num !== undefined && Number.isFinite(num) && num > 0 ? Math.round(num) : undefined;
    this.bpmPrint.textContent = valid !== undefined ? `${valid} BPM` : '';

    this.store.dispatch(
      (doc) => {
        if (doc.meta.tempoBpm === valid) {
          return doc;
        }
        if (valid !== undefined) {
          doc.meta.tempoBpm = valid;
        } else {
          delete doc.meta.tempoBpm;
        }
        doc.meta.updatedAt = new Date().toISOString();
        return doc;
      },
      {
        history: 'push',
        groupKey: 'meta:tempoBpm',
        reason: 'meta:tempoBpm',
      },
    );
  }

  private toggleDetails(): void {
    const isHidden = this.detailsPanel.hidden;
    this.detailsPanel.hidden = !isHidden;
    this.detailsToggle.setAttribute('aria-expanded', String(isHidden));
    clearNode(this.detailsToggle);
    this.detailsToggle.append(
      icon(isHidden ? 'chevronUp' : 'chevronDown', { size: 14 }),
      'Raga & Performance Details',
    );
  }

  private handleTaalSelection(nextTaalId: string): void {
    this.cellController?.commitDirtyCell();
    const targetTaal = this.taals.get(nextTaalId);
    if (!targetTaal) {
      return;
    }

    const currentDoc = this.store.getState();
    const previousTaalId = currentDoc.taal.id;
    if (nextTaalId === previousTaalId && !currentDoc.taal.custom) {
      return;
    }

    const impact = countTruncatedBeats(currentDoc, targetTaal.beats);
    if (!impact.hasContent) {
      const next = resizeDocumentTaal(
        currentDoc,
        { id: targetTaal.id },
        targetTaal.beats,
        'truncate',
      );
      this.store.dispatch(next, { history: 'push', reason: 'taal:change' });
      this.toast(`Switched to ${targetTaal.name} (${targetTaal.beats} matras).`, 'success');
      return;
    }

    // Warn before silently truncating user notation (fixes Bug #10!).
    const body = el('div', {
      children: [
        el('p', {
          text: `Switching to ${targetTaal.name} (${targetTaal.beats} matras) affects ${impact.affectedBeats} filled beat(s) across ${impact.affectedAvartans} line(s) in ${impact.affectedSections} section(s).`,
        }),
        el('p', {
          style: { marginTop: '0.6rem' },
          text: 'Choose how to proceed. You can also Undo immediately afterward with Ctrl+Z.',
        }),
      ],
    });

    this.modal.open({
      id: 'taalSwitchModal',
      title: 'Change Taal — Existing Beats Affected',
      body,
      onClose: () => {
        // Restore dropdown if dismissed without committing.
        const latest = this.store.getState();
        this.taalSelect.value = latest.taal.id;
      },
      actions: [
        {
          label: 'Cancel',
          variant: 'secondary',
          onClick: () => {
            this.taalSelect.value = previousTaalId;
          },
        },
        {
          label: 'Truncate (Undoable)',
          variant: 'danger',
          onClick: () => {
            const latest = this.store.getState();
            const next = resizeDocumentTaal(
              latest,
              { id: targetTaal.id },
              targetTaal.beats,
              'truncate',
            );
            this.store.dispatch(next, { history: 'push', reason: 'taal:change' });
            this.toast(
              `Switched to ${targetTaal.name} (${targetTaal.beats} matras). Press Undo (Ctrl+Z) to restore dropped beats.`,
              'warning',
            );
          },
        },
        {
          label: 'Reflow (Keep All Notes)',
          variant: 'primary',
          onClick: () => {
            const latest = this.store.getState();
            const next = resizeDocumentTaal(
              latest,
              { id: targetTaal.id },
              targetTaal.beats,
              'reflow',
            );
            this.store.dispatch(next, { history: 'push', reason: 'taal:change' });
            this.toast(
              `Reflowed composition into ${targetTaal.name} (${targetTaal.beats} matras) — all notes preserved.`,
              'success',
            );
          },
        },
      ],
    });
  }
}
