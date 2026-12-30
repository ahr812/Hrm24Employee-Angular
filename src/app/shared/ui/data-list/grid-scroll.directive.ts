import { GridColumnResizer } from './grid-column-resizer';
import { AfterViewInit, Directive, ElementRef, inject, NgZone, OnDestroy } from '@angular/core';

/** Mirror the existing table viewport without changing the table or its sticky cells. */
@Directive({ selector: '[appGridScroll]', standalone: true })
export class GridScrollDirective implements AfterViewInit, OnDestroy {
  private readonly viewport = inject(ElementRef<HTMLElement>).nativeElement;
  private readonly columns = new GridColumnResizer(this.viewport);
  private readonly zone = inject(NgZone);
  private readonly top = this.viewport.ownerDocument.createElement('div');
  private readonly spacer = this.viewport.ownerDocument.createElement('div');
  private resize?: ResizeObserver;
  private changes?: MutationObserver;
  private frame = 0;

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      this.top.className = 'grid-scroll-top';
      this.top.hidden = true;
      this.top.tabIndex = 0;
      this.top.setAttribute('role', 'region');
      this.top.setAttribute('aria-label', 'پیمایش افقی بالای جدول');
      this.top.style.cssText = 'overflow-x:auto;overflow-y:hidden;max-width:100%;height:18px';
      this.spacer.style.height = '1px';
      this.top.append(this.spacer);
      this.viewport.before(this.top);
      this.viewport.addEventListener('scroll', this.fromBottom, { passive: true });
      this.top.addEventListener('scroll', this.fromTop, { passive: true });
      this.resize = new ResizeObserver(this.measure);
      this.resize.observe(this.viewport);
      const table = this.viewport.querySelector('table');
      if (table) this.resize.observe(table);
      this.changes = new MutationObserver(this.scheduleMeasure);
      this.changes.observe(this.viewport, { childList: true, subtree: true, characterData: true });
      this.measure();
    });
  }

  private readonly scheduleMeasure = () => {
    if (!this.frame) {
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.measure();
      });
    }
  };

  private readonly measure = () => {
    this.columns.sync();
    const { clientWidth, scrollWidth } = this.viewport;
    const overflow = clientWidth > 0 && scrollWidth > clientWidth;
    this.top.hidden = !overflow;
    if (!overflow) return;
    this.top.dir = getComputedStyle(this.viewport).direction;
    this.top.style.width = clientWidth + 'px';
    this.top.style.marginLeft = this.viewport.clientLeft + 'px';
    this.spacer.style.width = scrollWidth + 'px';
    this.fromBottom();
  };

  private readonly fromBottom = () => {
    if (!this.top.hidden && this.top.scrollLeft !== this.viewport.scrollLeft) {
      this.top.scrollLeft = this.viewport.scrollLeft;
    }
  };

  private readonly fromTop = () => {
    if (!this.top.hidden && this.viewport.scrollLeft !== this.top.scrollLeft) {
      this.viewport.scrollLeft = this.top.scrollLeft;
    }
  };

  ngOnDestroy(): void {
    this.columns.destroy();
    this.resize?.disconnect();
    this.changes?.disconnect();
    if (this.frame) cancelAnimationFrame(this.frame);
    this.top.removeEventListener('scroll', this.fromTop);
    this.viewport.removeEventListener('scroll', this.fromBottom);
    this.top.remove();
  }
}
