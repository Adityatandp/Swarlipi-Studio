import {
  createEmptyAvartan,
  createEmptyFreeformLine,
  createId,
  createSection,
  cloneDocument,
  type AvartanNode,
  type DocumentStore,
  type FreeformLine,
  type SectionMode,
  type SectionNode,
  type SwarlipiDocument,
  type TaalDefinition,
  type TaalRegistry,
  type ToastKind,
} from '../core';
import { RUPAK_NOTATION_NOTE } from '../plugins/builtin-taals';
import { clearNode, el } from '../ui/dom';
import { icon } from '../ui/icons';
import { renderAstToContainer } from './astRenderer';
import type { CellController } from './cellController';
import { renderLyricToContainer } from './lyricInline';
import {
  hasAnyOverlaySpans,
  observeMeendOverlays,
  renderMeendOverlay,
  type AvartanOverlaySpans,
} from './meendOverlay';

export interface SectionPreset {
  readonly id: string;
  readonly label: string;
  readonly mode: SectionMode;
  readonly numbered?: boolean;
  readonly pinnedTop?: boolean;
}

export function isSwarVistarSection(section: SectionNode): boolean {
  if (section.meta?.['pinnedTop'] === true) return true;
  if (section.mode !== 'freeform') return false;
  return /स्वर विस्तार|swar vistar/i.test(section.title);
}

export const SECTION_PRESETS: readonly SectionPreset[] = [
  { id: 'swar-vistar', label: 'स्वर विस्तार (Swar Vistar)', mode: 'freeform', pinnedTop: true },
  { id: 'palta', label: 'पलटा (Palta)', mode: 'freeform' },
  { id: 'sthayi', label: 'स्थायी (Sthayi)', mode: 'metered' },
  { id: 'antara', label: 'अंतरा (Antara)', mode: 'metered' },
  { id: 'alaap-taal', label: 'आलाप — तालबद्ध (Aalap with Taal)', mode: 'metered', numbered: true },
  { id: 'taan', label: 'तान (Taan)', mode: 'metered' },
];

export interface GridViewOptions {
  store: DocumentStore;
  taals: TaalRegistry;
  cellController: CellController;
  toast: (message: string, kind?: ToastKind) => void;
  onConfirmDeleteSection?: (sectionTitle: string) => Promise<boolean>;
}

const FALLBACK_TAAL: TaalDefinition = {
  id: 'teentaal',
  name: 'Teentaal (तीनताल)',
  beats: 16,
  vibhags: [0, 4, 8, 12],
  symbols: { 0: '×', 4: '2', 8: '0', 12: '3' },
};

/** Resolve active taal safely using `TaalRegistry` (`Map`-backed, zero prototype lookups — fixes A3). */
export function resolveActiveTaal(doc: SwarlipiDocument, taals: TaalRegistry): TaalDefinition {
  if (doc.taal.custom) {
    return doc.taal.custom;
  }
  return taals.get(doc.taal.id) ?? taals.get('teentaal') ?? FALLBACK_TAAL;
}

function shortSectionName(title: string): string {
  const match = /\(([^)]+)\)/.exec(title);
  if (match?.[1]) {
    return match[1].trim();
  }
  return title.trim() || 'Section';
}

/**
 * Renders the complete Bhatkhande notation sheet:
 * - Sections with editable titles (undo-tracked) & 10 section presets (incl. freeform Alaap)
 * - Metered 4-row grid + optional 5th Theka bols row + optional 8+8 split layout
 * - Cross-beat Meend SVG Bezier arcs
 * - Line actions outside `.avartan-scroll` (fixes A6!) visible on touch & focus-within
 * - Accessible `role="textbox"` + beat-specific `aria-label`s
 * - Optional Notation Key Legend
 */
export class GridView {
  readonly element: HTMLElement;
  readonly pinnedTopElement: HTMLElement;
  private readonly sectionsContainer: HTMLElement;
  private readonly addSectionBar: HTMLElement;
  private readonly legendContainer: HTMLElement;
  private readonly store: DocumentStore;
  private readonly taals: TaalRegistry;
  private readonly cellController: CellController;
  private readonly toast: (message: string, kind?: ToastKind) => void;
  private readonly onConfirmDeleteSection?: (sectionTitle: string) => Promise<boolean>;
  private readonly disposeOverlayObserver: () => void;

  constructor(options: GridViewOptions) {
    this.store = options.store;
    this.taals = options.taals;
    this.cellController = options.cellController;
    this.toast = options.toast;
    this.onConfirmDeleteSection = options.onConfirmDeleteSection;

    this.pinnedTopElement = el('div', {
      className: 'pinned-swar-vistar-container sections-container',
      hidden: true,
    });
    this.sectionsContainer = el('div', { className: 'sections-container' });
    this.addSectionBar = this.buildAddSectionBar();
    this.legendContainer = this.buildNotationLegend();

    this.element = el('div', {
      className: 'grid-view-root',
      children: [this.sectionsContainer, this.addSectionBar, this.legendContainer],
    });

    this.disposeOverlayObserver = observeMeendOverlays(this.sectionsContainer);
  }

  setLegendVisible(visible: boolean): void {
    this.legendContainer.hidden = !visible;
  }

  render(doc: SwarlipiDocument): void {
    this.cellController.resetTransientState();
    const taal = resolveActiveTaal(doc, this.taals);
    const showTheka = Boolean(doc.preferences?.showThekaRow);
    const split16 = Boolean(doc.preferences?.compactSplit16);
    const showLegend = doc.preferences?.showNotationLegend !== false;

    clearNode(this.pinnedTopElement);
    clearNode(this.sectionsContainer);

    const pinnedIndices = new Set<number>();
    doc.sections.forEach((section, idx) => {
      if (isSwarVistarSection(section)) {
        pinnedIndices.add(idx);
      }
    });
    const firstNonPinnedIdx = doc.sections.findIndex((_, idx) => !pinnedIndices.has(idx));

    let aalapBlockSeq = 0;
    doc.sections.forEach((section, secIndex) => {
      const isPinned = pinnedIndices.has(secIndex);
      const isNumberedAalap =
        section.mode === 'metered' &&
        (section.meta?.['numbered'] === true || /आलाप|alaap/i.test(section.title));
      const blockNumber = isNumberedAalap ? ++aalapBlockSeq : undefined;
      const sectionEl = this.renderSection(
        section,
        secIndex,
        doc,
        taal,
        showTheka,
        split16,
        isPinned,
        secIndex === firstNonPinnedIdx,
        blockNumber,
      );
      if (isPinned) {
        this.pinnedTopElement.appendChild(sectionEl);
      } else {
        this.sectionsContainer.appendChild(sectionEl);
      }
    });

    if (pinnedIndices.size === 0) {
      const swarVistarPreset = SECTION_PRESETS.find((p) => p.id === 'swar-vistar');
      if (swarVistarPreset) {
        this.pinnedTopElement.appendChild(
          el('div', {
            className: 'swar-vistar-restore-bar no-print',
            children: [
              el('button', {
                type: 'button',
                className: 'btn btn-ghost btn-sm swar-vistar-restore-btn',
                dataset: { restorePreset: 'swar-vistar' },
                on: { click: () => this.addSection(swarVistarPreset) },
                children: [icon('plus', { size: 13 }), `Add ${swarVistarPreset.label}`],
              }),
            ],
          }),
        );
      }
    }
    this.pinnedTopElement.hidden = false;
    this.legendContainer.hidden = !showLegend;
    this.cellController.rebindActiveCell(this.pinnedTopElement.parentElement ?? this.element);
  }

  private buildAddSectionBar(): HTMLElement {
    const presetButtons = SECTION_PRESETS.filter((preset) => !preset.pinnedTop).map((preset) =>
      el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-sm',
        dataset: { presetId: preset.id, presetMode: preset.mode },
        text: `+ ${preset.label}`,
        on: {
          click: () => this.addSection(preset),
        },
      }),
    );

    return el('div', {
      className: 'add-section-bar no-print',
      attrs: { role: 'group', 'aria-label': 'Add composition section' },
      children: [
        el('span', { className: 'add-section-label', text: 'Add Section:' }),
        ...presetButtons,
      ],
    });
  }

  private buildNotationLegend(): HTMLElement {
    const items: Array<[string, string]> = [
      ['×', 'Sam (beat 1)'],
      ['0', 'Khali (wave)'],
      ['2, 3, 4', 'Tali (clap)'],
      ['Komal', 'Bar below (Re, Ga, Dha, Ni)'],
      ['Tivra', 'Tick above (Ma)'],
      ['Taar / Ati-Taar', '1 or 2 dots above'],
      ['Mandra / Ati-Mandra', '1 or 2 dots below'],
      ['Kan', 'Superscript grace note'],
      ['Group', 'Arc below notes'],
      ['Meend', 'Arc above glide'],
      ['( ) / ~ / ≈', 'Khatka / Andolan / Gamak'],
      ['- / ऽ', 'Sustain / Avagraha'],
    ];

    return el('footer', {
      className: 'notation-legend pdf-protect',
      attrs: { 'aria-label': 'Bhatkhande notation legend' },
      children: [
        ...items.map(([label, desc]) =>
          el('span', {
            children: [el('strong', { text: `${label}: ` }), desc],
          }),
        ),
        el('span', {
          className: 'legend-rupak-note',
          children: [el('strong', { text: 'Rupak: ' }), RUPAK_NOTATION_NOTE],
        }),
      ],
    });
  }

  private renderSection(
    section: SectionNode,
    secIndex: number,
    doc: SwarlipiDocument,
    taal: TaalDefinition,
    showTheka: boolean,
    split16: boolean,
    isPinned = false,
    isFirstNonPinned = false,
    blockNumber?: number,
  ): HTMLElement {
    const titleLabel = shortSectionName(section.title);

    const titleInput = el('input', {
      type: 'text',
      className: 'section-title-input',
      value: section.title,
      lang: 'hi',
      attrs: {
        'aria-label': `Section ${secIndex + 1} title`,
        placeholder: 'Section title',
      },
      on: {
        input: () => {
          const val = titleInput.value;
          titlePrint.textContent = val;
          this.store.dispatch(
            (next) => {
              const target = next.sections.find((s) => s.id === section.id);
              if (target && target.title !== val) {
                target.title = val;
                next.meta.updatedAt = new Date().toISOString();
              }
              return next;
            },
            {
              history: 'push',
              groupKey: `section-title:${section.id}`,
              reason: 'section:title',
            },
          );
        },
        blur: () => {
          this.store.flushHistoryGroup();
        },
      },
    });

    const titlePrint = el('span', {
      className: 'meta-value-print print-only section-title-print',
      lang: 'hi',
      text: section.title,
    });

    const modeBadge = el('span', {
      className: 'section-mode-badge',
      text: section.mode === 'freeform' ? 'Free-time (Anibaddha)' : `${taal.beats} matras`,
    });

    const titleGroupChildren: Array<HTMLElement | string> = [];
    if (blockNumber !== undefined) {
      titleGroupChildren.push(
        el('span', {
          className: 'section-block-num',
          text: `${blockNumber}.`,
          attrs: { 'aria-hidden': 'true' },
        }),
      );
    }
    titleGroupChildren.push(titleInput, titlePrint, modeBadge);

    const header = el('div', {
      className: 'section-header',
      children: [
        el('div', {
          className: 'section-title-group',
          children: titleGroupChildren,
        }),
        el('div', {
          className: 'section-actions no-print',
          children: [
            el('button', {
              type: 'button',
              className: 'btn btn-secondary btn-sm',
              attrs: { 'aria-label': `Add line to ${titleLabel}` },
              on: { click: () => this.addLine(section.id, taal.beats) },
              children: [icon('plus', { size: 13 }), 'Add Line'],
            }),
            el('button', {
              type: 'button',
              className: 'btn btn-ghost btn-icon btn-sm',
              title: isPinned ? 'Swar Vistar is fixed below Raga details' : 'Move section up',
              disabled: isPinned || isFirstNonPinned || secIndex === 0,
              attrs: { 'aria-label': `Move ${titleLabel} section up` },
              on: { click: () => this.moveSection(section.id, -1) },
              children: [icon('arrowUp', { size: 14 })],
            }),
            el('button', {
              type: 'button',
              className: 'btn btn-ghost btn-icon btn-sm',
              title: isPinned ? 'Swar Vistar is fixed below Raga details' : 'Move section down',
              disabled: isPinned || secIndex === doc.sections.length - 1,
              attrs: { 'aria-label': `Move ${titleLabel} section down` },
              on: { click: () => this.moveSection(section.id, 1) },
              children: [icon('arrowDown', { size: 14 })],
            }),
            el('button', {
              type: 'button',
              className: 'btn btn-ghost btn-icon btn-sm',
              title: 'Delete section',
              attrs: { 'aria-label': `Delete ${titleLabel} section` },
              on: { click: () => void this.deleteSection(section.id, section.title) },
              children: [icon('trash', { size: 14 })],
            }),
          ],
        }),
      ],
    });

    const linesList = el('div', { className: 'lines-list' });

    if (section.mode === 'freeform') {
      const lines = section.freeformLines ?? [];
      lines.forEach((line, lineIdx) => {
        linesList.appendChild(this.renderFreeformLine(section, line, lineIdx, lines.length, doc));
      });
    } else {
      section.avartans.forEach((av, avIdx) => {
        linesList.appendChild(
          this.renderAvartanRow(
            section,
            av,
            avIdx,
            section.avartans.length,
            doc,
            taal,
            showTheka,
            split16,
          ),
        );
      });
    }

    return el('section', {
      className: 'section-block',
      dataset: { sectionId: section.id, sectionMode: section.mode },
      children: [header, linesList],
    });
  }

  private renderLineActions(
    section: SectionNode,
    lineId: string,
    lineIdx: number,
    totalLines: number,
  ): HTMLElement {
    const secLabel = shortSectionName(section.title);
    const num = lineIdx + 1;

    return el('div', {
      className: 'line-actions no-print',
      attrs: { role: 'group', 'aria-label': `Actions for ${secLabel}, line ${num}` },
      children: [
        el('button', {
          type: 'button',
          className: 'line-action-btn',
          title: 'Add line below',
          attrs: { 'aria-label': `Add line after line ${num} in ${secLabel}` },
          on: { click: () => this.insertLineAfter(section.id, lineIdx) },
          children: [icon('plus', { size: 13 })],
        }),
        el('button', {
          type: 'button',
          className: 'line-action-btn',
          title: 'Duplicate line',
          attrs: { 'aria-label': `Duplicate line ${num} in ${secLabel}` },
          on: { click: () => this.duplicateLine(section.id, lineId) },
          children: [icon('copy', { size: 13 })],
        }),
        el('button', {
          type: 'button',
          className: 'line-action-btn',
          title: 'Move line up',
          disabled: lineIdx === 0,
          attrs: { 'aria-label': `Move line ${num} up in ${secLabel}` },
          on: { click: () => this.moveLine(section.id, lineIdx, -1) },
          children: [icon('arrowUp', { size: 13 })],
        }),
        el('button', {
          type: 'button',
          className: 'line-action-btn',
          title: 'Move line down',
          disabled: lineIdx === totalLines - 1,
          attrs: { 'aria-label': `Move line ${num} down in ${secLabel}` },
          on: { click: () => this.moveLine(section.id, lineIdx, 1) },
          children: [icon('arrowDown', { size: 13 })],
        }),
        el('button', {
          type: 'button',
          className: 'line-action-btn danger',
          title: 'Delete line',
          attrs: { 'aria-label': `Delete line ${num} in ${secLabel}` },
          on: { click: () => this.deleteLine(section.id, lineId) },
          children: [icon('trash', { size: 13 })],
        }),
      ],
    });
  }

  private renderFreeformLine(
    section: SectionNode,
    line: FreeformLine,
    lineIdx: number,
    totalLines: number,
    doc: SwarlipiDocument,
  ): HTMLElement {
    const secLabel = shortSectionName(section.title);
    const num = lineIdx + 1;

    const swaraEl = el('div', {
      className: 'freeform-line',
      lang: doc.script === 'deva' ? 'hi' : 'en',
      attrs: {
        contenteditable: 'true',
        role: 'textbox',
        'aria-multiline': 'false',
        'aria-label': `${secLabel}, line ${num}, swara`,
        'data-placeholder': isSwarVistarSection(section)
          ? 'Write Swar Vistar notes here…'
          : 'Write swaras here…',
        spellcheck: 'false',
        'data-section-id': section.id,
        'data-row-id': line.id,
        'data-beat-index': '0',
        'data-field': 'swaras',
      },
    });
    renderAstToContainer(swaraEl, line.swaras);
    this.cellController.bindCell(swaraEl, {
      sectionId: section.id,
      rowId: line.id,
      beatIndex: 0,
      field: 'swaras',
      mode: 'freeform',
    });

    const lyricEl = el('div', {
      className: 'cell-lyric',
      lang: 'hi',
      attrs: {
        contenteditable: 'true',
        role: 'textbox',
        'aria-multiline': 'false',
        'aria-label': `${secLabel}, Alaap line ${num}, lyric`,
        spellcheck: 'false',
        'data-section-id': section.id,
        'data-row-id': line.id,
        'data-beat-index': '0',
        'data-field': 'lyric',
      },
      text: line.lyric,
    });
    this.cellController.bindCell(lyricEl, {
      sectionId: section.id,
      rowId: line.id,
      beatIndex: 0,
      field: 'lyric',
      mode: 'freeform',
    });

    const content = el('div', {
      className: 'line-row-content avartan-block pdf-protect',
      children: [swaraEl, lyricEl],
    });

    return el('div', {
      className: 'line-row is-freeform-row',
      dataset: { rowId: line.id },
      children: [content, this.renderLineActions(section, line.id, lineIdx, totalLines)],
    });
  }

  private renderAvartanRow(
    section: SectionNode,
    av: AvartanNode,
    avIdx: number,
    totalLines: number,
    doc: SwarlipiDocument,
    taal: TaalDefinition,
    showTheka: boolean,
    split16: boolean,
  ): HTMLElement {
    const isLastAvartan = avIdx === totalLines - 1;
    const content = el('div', {
      className: [
        'line-row-content',
        'avartan-block',
        'pdf-protect',
        isLastAvartan ? 'is-khand-end' : '',
      ]
        .filter(Boolean)
        .join(' '),
    });
    const shouldSplit = split16 && taal.beats >= 12;

    const clipSpans = (spans: AvartanNode['meendSpans'], halfStart: number, halfEnd: number) =>
      spans
        ? spans
            .filter((s) => s.endBeat >= halfStart && s.startBeat < halfEnd)
            .map((s) => {
              const startBeat = Math.max(s.startBeat, halfStart) - halfStart;
              const endBeat = Math.min(s.endBeat, halfEnd - 1) - halfStart;
              const continuesLeft = s.startBeat < halfStart;
              const continuesRight = s.endBeat >= halfEnd;
              return {
                ...s,
                startBeat,
                endBeat,
                ...(continuesLeft ? { continuesLeft: true } : {}),
                ...(continuesRight ? { continuesRight: true } : {}),
              };
            })
            .filter((s) => s.endBeat > s.startBeat || s.continuesLeft || s.continuesRight)
        : undefined;

    if (shouldSplit) {
      const splitWrap = el('div', { className: 'avartan-split' });
      const firstHalfCount = Math.ceil(taal.beats / 2);
      const renderSplitHalf = (halfStart: number, halfEnd: number, isFinalHalf: boolean) => {
        const wrapper = this.buildGridChunk(
          section,
          av,
          avIdx,
          halfStart,
          halfEnd,
          doc,
          taal,
          showTheka,
        );
        if (isLastAvartan && isFinalHalf) {
          wrapper.classList.add('has-khand-end');
        }
        const overlaySpans: AvartanOverlaySpans = {
          meendSpans: clipSpans(av.meendSpans, halfStart, halfEnd),
          groupSpans: clipSpans(av.groupSpans, halfStart, halfEnd),
          lyricMeendSpans: clipSpans(av.lyricMeendSpans, halfStart, halfEnd),
          lyricGroupSpans: clipSpans(av.lyricGroupSpans, halfStart, halfEnd),
        };
        if (hasAnyOverlaySpans(overlaySpans)) {
          wrapper.dataset['overlaySpans'] = JSON.stringify(overlaySpans);
          renderMeendOverlay(wrapper, overlaySpans);
        }
        const scroll = el('div', { className: 'avartan-scroll' });
        scroll.appendChild(wrapper);
        return scroll;
      };
      splitWrap.appendChild(renderSplitHalf(0, firstHalfCount, false));
      splitWrap.appendChild(renderSplitHalf(firstHalfCount, taal.beats, true));
      content.appendChild(splitWrap);
    } else {
      const scroll = el('div', { className: 'avartan-scroll' });
      const wrapper = this.buildGridChunk(section, av, avIdx, 0, taal.beats, doc, taal, showTheka);
      if (isLastAvartan) {
        wrapper.classList.add('has-khand-end');
      }
      const overlaySpans: AvartanOverlaySpans = {
        meendSpans: av.meendSpans,
        groupSpans: av.groupSpans,
        lyricMeendSpans: av.lyricMeendSpans,
        lyricGroupSpans: av.lyricGroupSpans,
      };
      if (hasAnyOverlaySpans(overlaySpans)) {
        wrapper.dataset['overlaySpans'] = JSON.stringify(overlaySpans);
        renderMeendOverlay(wrapper, overlaySpans);
      }
      scroll.appendChild(wrapper);
      content.appendChild(scroll);
    }

    return el('div', {
      className: 'line-row',
      dataset: { rowId: av.id },
      children: [content, this.renderLineActions(section, av.id, avIdx, totalLines)],
    });
  }

  private buildGridChunk(
    section: SectionNode,
    av: AvartanNode,
    avIdx: number,
    startBeat: number,
    endBeat: number,
    doc: SwarlipiDocument,
    taal: TaalDefinition,
    showTheka: boolean,
  ): HTMLElement {
    const chunkLen = Math.max(1, endBeat - startBeat);
    const secLabel = shortSectionName(section.title);
    const lineNum = avIdx + 1;

    const grid = el('div', {
      className: 'avartan-grid',
      dataset: { beats: String(chunkLen) },
    });

    const thekaArr =
      doc.script === 'deva' ? (taal.theka ?? taal.thekaRoman) : (taal.thekaRoman ?? taal.theka);

    for (let b = startBeat; b < endBeat; b += 1) {
      const beat = av.beats[b] ?? { swaras: [], lyric: '' };
      const isVibhagStart = taal.vibhags.includes(b);
      const symbol = taal.symbols[b] ?? '';
      const isKhali = symbol === '0' || symbol === '×/0';

      const cell = el('div', {
        className: isVibhagStart ? 'beat-cell vibhag-start' : 'beat-cell',
        dataset: { beatIndex: String(b) },
      });

      const numCell = el('div', {
        className: 'cell-num',
        text: String(b + 1),
        attrs: { 'aria-hidden': 'true' },
      });

      const swaraEl = el('div', {
        className: 'cell-swara',
        lang: doc.script === 'deva' ? 'hi' : 'en',
        attrs: {
          contenteditable: 'true',
          role: 'textbox',
          'aria-multiline': 'false',
          'aria-label': `${secLabel}, line ${lineNum}, beat ${b + 1}, swara`,
          spellcheck: 'false',
          'data-section-id': section.id,
          'data-row-id': av.id,
          'data-beat-index': String(b),
          'data-field': 'swaras',
        },
      });
      renderAstToContainer(swaraEl, beat.swaras);
      this.cellController.bindCell(swaraEl, {
        sectionId: section.id,
        rowId: av.id,
        beatIndex: b,
        field: 'swaras',
        mode: 'metered',
      });

      const lyricEl = el('div', {
        className: 'cell-lyric',
        lang: 'hi',
        attrs: {
          contenteditable: 'true',
          role: 'textbox',
          'aria-multiline': 'false',
          'aria-label': `${secLabel}, line ${lineNum}, beat ${b + 1}, lyric`,
          spellcheck: 'false',
          'data-section-id': section.id,
          'data-row-id': av.id,
          'data-beat-index': String(b),
          'data-field': 'lyric',
        },
      });
      renderLyricToContainer(lyricEl, beat.lyric, beat.lyricSpans);
      this.cellController.bindCell(lyricEl, {
        sectionId: section.id,
        rowId: av.id,
        beatIndex: b,
        field: 'lyric',
        mode: 'metered',
      });

      const symCell = el('div', {
        className: isKhali ? 'cell-symbol is-khali' : 'cell-symbol',
        text: symbol || '\u200b',
        title:
          symbol === '×/0'
            ? RUPAK_NOTATION_NOTE
            : symbol === '×'
              ? 'Sam'
              : symbol === '0'
                ? 'Khali'
                : symbol
                  ? `Tali ${symbol}`
                  : '',
        attrs: { 'aria-hidden': 'true' },
      });

      cell.append(numCell, swaraEl, lyricEl, symCell);

      if (showTheka) {
        const bol = thekaArr?.[b] ?? '';
        cell.appendChild(
          el('div', {
            className: 'cell-theka',
            lang: doc.script === 'deva' ? 'hi' : 'en',
            text: bol,
            attrs: { 'aria-hidden': 'true' },
          }),
        );
      }

      grid.appendChild(cell);
    }

    return el('div', {
      className: 'avartan-wrapper',
      children: [grid],
    });
  }

  private addSection(preset: SectionPreset): void {
    this.cellController.commitDirtyCell();
    const doc = this.store.getState();
    if (preset.pinnedTop) {
      const existing = doc.sections.find((s) => isSwarVistarSection(s));
      if (existing) {
        const targetEl = this.pinnedTopElement.querySelector<HTMLElement>('.freeform-line');
        targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        targetEl?.focus();
        this.toast('Swar Vistar is already above Bandish — use + Add Line to expand it.', 'info');
        return;
      }
    }
    const taal = resolveActiveTaal(doc, this.taals);
    const nextSec = createSection(preset.label, taal.beats, {
      mode: preset.mode,
      avartanCount: 1,
      freeformLineCount: 1,
    });
    if (preset.numbered) {
      nextSec.meta = { ...nextSec.meta, numbered: true };
    }
    if (preset.pinnedTop) {
      nextSec.meta = { ...nextSec.meta, pinnedTop: true };
    }
    this.store.dispatch(
      (next) => {
        if (preset.pinnedTop) {
          next.sections.unshift(nextSec);
        } else {
          next.sections.push(nextSec);
        }
        next.meta.updatedAt = new Date().toISOString();
        return next;
      },
      { history: 'push', reason: 'section:add' },
    );
    this.toast(`Added ${preset.label}.`, 'success');
  }

  private moveSection(sectionId: string, delta: -1 | 1): void {
    this.cellController.commitDirtyCell();
    this.store.dispatch(
      (doc) => {
        const idx = doc.sections.findIndex((s) => s.id === sectionId);
        const target = idx + delta;
        if (idx === -1 || target < 0 || target >= doc.sections.length) return doc;
        const moving = doc.sections[idx];
        const displaced = doc.sections[target];
        if (!moving || !displaced) return doc;
        if (isSwarVistarSection(moving) || isSwarVistarSection(displaced)) return doc;
        const [item] = doc.sections.splice(idx, 1);
        if (item) {
          doc.sections.splice(target, 0, item);
          doc.meta.updatedAt = new Date().toISOString();
        }
        return doc;
      },
      { history: 'push', reason: 'section:move' },
    );
  }

  private async deleteSection(sectionId: string, title: string): Promise<void> {
    this.cellController.commitDirtyCell();
    const current = this.store.getState();
    if (current.sections.length <= 1) {
      this.toast('A composition must have at least one section.', 'warning');
      return;
    }

    if (this.onConfirmDeleteSection) {
      const ok = await this.onConfirmDeleteSection(title);
      if (!ok) return;
    }

    this.store.dispatch(
      (doc) => {
        if (doc.sections.length <= 1) return doc;
        doc.sections = doc.sections.filter((s) => s.id !== sectionId);
        return doc;
      },
      { history: 'push', reason: 'section:delete' },
    );
    this.toast(`Removed ${title}.`, 'info');
  }

  private addLine(sectionId: string, beats: number): void {
    this.cellController.commitDirtyCell();
    this.store.dispatch(
      (doc) => {
        const sec = doc.sections.find((s) => s.id === sectionId);
        if (!sec) return doc;
        if (sec.mode === 'freeform') {
          sec.freeformLines = [...(sec.freeformLines ?? []), createEmptyFreeformLine()];
        } else {
          sec.avartans.push(createEmptyAvartan(beats));
        }
        return doc;
      },
      { history: 'push', reason: 'line:add' },
    );
  }

  private insertLineAfter(sectionId: string, afterIdx: number): void {
    this.cellController.commitDirtyCell();
    const taal = resolveActiveTaal(this.store.getState(), this.taals);
    this.store.dispatch(
      (doc) => {
        const sec = doc.sections.find((s) => s.id === sectionId);
        if (!sec) return doc;
        if (sec.mode === 'freeform') {
          const lines = [...(sec.freeformLines ?? [])];
          lines.splice(afterIdx + 1, 0, createEmptyFreeformLine());
          sec.freeformLines = lines;
        } else {
          sec.avartans.splice(afterIdx + 1, 0, createEmptyAvartan(taal.beats));
        }
        return doc;
      },
      { history: 'push', reason: 'line:insert' },
    );
  }

  private duplicateLine(sectionId: string, lineId: string): void {
    this.cellController.commitDirtyCell();
    this.store.dispatch(
      (doc) => {
        const sec = doc.sections.find((s) => s.id === sectionId);
        if (!sec) return doc;
        if (sec.mode === 'freeform') {
          const lines = sec.freeformLines ?? [];
          const idx = lines.findIndex((l) => l.id === lineId);
          const src = lines[idx];
          if (!src) return doc;
          const copy = cloneDocument(src);
          copy.id = createId('fl');
          lines.splice(idx + 1, 0, copy);
          sec.freeformLines = lines;
        } else {
          const idx = sec.avartans.findIndex((a) => a.id === lineId);
          const src = sec.avartans[idx];
          if (!src) return doc;
          const copy = cloneDocument(src);
          copy.id = createId('av');
          if (copy.meendSpans) {
            copy.meendSpans = copy.meendSpans.map((m) => ({ ...m, id: createId('meend') }));
          }
          if (copy.groupSpans) {
            copy.groupSpans = copy.groupSpans.map((g) => ({ ...g, id: createId('group') }));
          }
          if (copy.lyricMeendSpans) {
            copy.lyricMeendSpans = copy.lyricMeendSpans.map((m) => ({
              ...m,
              id: createId('meend'),
            }));
          }
          if (copy.lyricGroupSpans) {
            copy.lyricGroupSpans = copy.lyricGroupSpans.map((g) => ({
              ...g,
              id: createId('group'),
            }));
          }
          sec.avartans.splice(idx + 1, 0, copy);
        }
        return doc;
      },
      { history: 'push', reason: 'line:duplicate' },
    );
    this.toast('Duplicated line.', 'success');
  }

  private moveLine(sectionId: string, idx: number, delta: -1 | 1): void {
    this.cellController.commitDirtyCell();
    this.store.dispatch(
      (doc) => {
        const sec = doc.sections.find((s) => s.id === sectionId);
        if (!sec) return doc;
        const target = idx + delta;
        if (sec.mode === 'freeform') {
          const lines = sec.freeformLines ?? [];
          if (target < 0 || target >= lines.length) return doc;
          const [item] = lines.splice(idx, 1);
          if (item) lines.splice(target, 0, item);
          sec.freeformLines = lines;
        } else {
          if (target < 0 || target >= sec.avartans.length) return doc;
          const [item] = sec.avartans.splice(idx, 1);
          if (item) sec.avartans.splice(target, 0, item);
        }
        return doc;
      },
      { history: 'push', reason: 'line:move' },
    );
  }

  private deleteLine(sectionId: string, lineId: string): void {
    this.cellController.commitDirtyCell();
    const doc = this.store.getState();
    const sec = doc.sections.find((s) => s.id === sectionId);
    if (!sec) return;
    const count = sec.mode === 'freeform' ? (sec.freeformLines?.length ?? 0) : sec.avartans.length;
    if (count <= 1) {
      this.toast('Each section must keep at least one line.', 'warning');
      return;
    }

    this.store.dispatch(
      (next) => {
        const target = next.sections.find((s) => s.id === sectionId);
        if (!target) return next;
        if (target.mode === 'freeform') {
          const lines = target.freeformLines ?? [];
          if (lines.length <= 1) return next;
          target.freeformLines = lines.filter((l) => l.id !== lineId);
        } else {
          if (target.avartans.length <= 1) return next;
          target.avartans = target.avartans.filter((a) => a.id !== lineId);
        }
        return next;
      },
      { history: 'push', reason: 'line:delete' },
    );
  }

  dispose(): void {
    this.disposeOverlayObserver();
  }
}
