/** Keep the natural table layout until the first explicit resize. */
export class GridColumnResizer {
  private table?: HTMLTableElement;
  private headers: HTMLTableCellElement[] = [];
  private widths: number[] = [];
  private keys: string[] = [];
  private readonly overrides = new Map<string, number>();
  private readonly initialWidths = new Map<string, number>();
  private originals: string[] = [];
  private tableStyle = '';
  private handles: HTMLElement[] = [];
  private drag?: { index: number; pointer: number; start: number; width: number; direction: number };

  constructor(private readonly viewport: HTMLElement) {}

  sync(): void {
    const table = this.viewport.querySelector('table') ?? undefined;
    const headers = Array.from(table?.tHead?.rows[0]?.cells ?? []);
    const keys = headers.map((cell, index) => cell.dataset['gridColumn'] || 'static:' + index);
    if (table === this.table && headers.length === this.headers.length &&
        headers.every((header, index) => this.headers[index] === header && this.keys[index] === keys[index])) {
      this.restoreWidths();
      return;
    }
    this.detach();
    if (!table || !headers.length || headers.some(cell => cell.colSpan !== 1)) return;
    this.table = table;
    this.headers = headers;
    this.keys = keys;
    this.tableStyle = table.style.cssText;
    this.originals = headers.map(cell => cell.style.cssText);
    this.handles = headers.map((header, index) => this.handle(header, index));
    this.restoreWidths();
  }

  private restoreWidths(): void {
    if (this.widths.length || !this.keys.some(key => this.overrides.has(key))) return;
    this.applyWidths();
  }

  private handle(header: HTMLTableCellElement, index: number): HTMLElement {
    const element = header.ownerDocument.createElement('span');
    const label = header.textContent?.trim() || String(index + 1);
    element.setAttribute('role', 'separator');
    element.setAttribute('aria-orientation', 'vertical');
    element.setAttribute('aria-label', 'عرض ستون ' + label);
    element.tabIndex = 0;
    element.className = 'grid-column-resize';
    element.style.cssText = 'position:absolute;inset-inline-end:0;top:0;bottom:0;width:10px;cursor:col-resize;touch-action:none;z-index:2';
    if (getComputedStyle(header).position === 'static') header.style.position = 'relative';
    header.append(element);
    element.onclick = e => e.stopPropagation();
    element.onpointerdown = e => {
      if (e.button !== 0 || this.drag) return;
      e.preventDefault();
      e.stopPropagation();
      this.drag = { index, pointer: e.pointerId, start: e.clientX, width: header.getBoundingClientRect().width, direction: this.direction() };
      element.setPointerCapture(e.pointerId);
    };
    element.onpointermove = e => {
      const drag = this.drag;
      if (drag?.pointer === e.pointerId && drag.index === index) {
        this.setWidth(index, drag.width + (e.clientX - drag.start) * drag.direction);
      }
    };
    element.onlostpointercapture = () => { this.drag = undefined; };
    element.onkeydown = e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      e.stopPropagation();
      const delta = (e.key === 'ArrowLeft' ? -1 : 1) * this.direction() * (e.shiftKey ? 40 : 10);
      this.setWidth(index, header.getBoundingClientRect().width + delta);
    };
    element.setAttribute('aria-valuemin', '64');
    element.setAttribute('aria-valuemax', '1600');
    element.setAttribute('aria-valuenow', String(Math.round(header.getBoundingClientRect().width)));
    return element;
  }

  private direction(): number {
    return getComputedStyle(this.viewport).direction === 'rtl' ? -1 : 1;
  }

  private setWidth(index: number, width: number): void {
    if (!this.table) return;
    this.overrides.set(this.keys[index], Math.min(1600, Math.max(64, Math.round(width))));
    this.applyWidths();
  }

  private applyWidths(): void {
    const table = this.table;
    if (!table) return;
    if (!this.widths.length) {
      const natural = this.headers.map(cell => cell.getBoundingClientRect().width);
      if (natural.some(value => value <= 0)) return;
      // A full-width table reallocates space when a column disappears.
      // Remember the original widths, before fixed layout, for each visible ID.
      this.widths = natural.map((width, index) => {
        const key = this.keys[index];
        if (!this.initialWidths.has(key)) this.initialWidths.set(key, width);
        return this.initialWidths.get(key)!;
      });
      table.style.tableLayout = 'fixed';
      table.style.minWidth = '0';
    }
    this.headers.forEach((cell, index) => {
      const width = this.overrides.get(this.keys[index]) ?? this.widths[index];
      this.widths[index] = width;
      cell.style.minWidth = '0';
      cell.style.width = width + 'px';
      this.handles[index].setAttribute('aria-valuenow', String(Math.round(width)));
    });
    table.style.width = this.widths.reduce((sum, size) => sum + size, 0) + 'px';
  }

  destroy(): void {
    this.detach();
    this.overrides.clear();
    this.initialWidths.clear();
  }

  private detach(): void {
    this.handles.forEach(handle => handle.remove());
    if (this.table && this.widths.length) this.table.style.cssText = this.tableStyle;
    this.headers.forEach((cell, index) => cell.style.cssText = this.originals[index]);
    this.handles = [];
    this.headers = [];
    this.keys = [];
    this.originals = [];
    this.widths = [];
    this.table = undefined;
    this.drag = undefined;
  }
}
