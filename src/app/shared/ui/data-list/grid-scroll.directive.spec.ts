import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GridScrollDirective } from './grid-scroll.directive';

@Component({
  imports: [GridScrollDirective],
  template: `
    <div [style.width.px]="width()" [attr.dir]="direction()">
      <div appGridScroll style="overflow:auto;max-height:80px">
        <table style="border-collapse:collapse;table-layout:fixed" [style.width.px]="columns() * 200">
          <thead><tr><th>شناسه</th></tr></thead>
          <tbody>
            @for (i of rows(); track i) {
              <tr><td style="height:36px">{{ i }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `
})
class GridHost {
  readonly direction = signal('rtl');
  readonly columns = signal(6);
  readonly width = signal(390);
  readonly rows = signal([1, 2, 3]);
}

async function render() {
  for (let i = 0; i < 4; i++) await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
}

describe('Synchronized grid scrollbars', () => {
  function setup() {
    const fixture = TestBed.createComponent(GridHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const top = root.querySelector('.grid-scroll-top') as HTMLElement;
    const bottom = root.querySelector('[appGridScroll]') as HTMLElement;
    return { fixture, top, bottom, host: fixture.componentInstance };
  }

  it('mirrors native negative RTL offsets from the top and the bottom without changing vertical position', async () => {
    const { top, bottom, fixture } = setup();
    await render();
    expect(top.hidden).toBeFalse();
    expect(top.dir).toBe('rtl');
    expect(top.tabIndex).toBe(0);
    expect(top.getAttribute('aria-label')).toContain('پیمایش افقی');
    expect(top.clientWidth).toBe(bottom.clientWidth);
    expect(top.scrollWidth).toBe(bottom.scrollWidth);
    top.focus();
    expect(document.activeElement).toBe(top);
    bottom.scrollTop = 20;
    await render();
    top.scrollLeft = -top.scrollWidth;
    await render();
    expect(top.scrollLeft).withContext(JSON.stringify({
      top: [top.scrollWidth,top.clientWidth,top.dir], bottom: [bottom.scrollWidth,bottom.clientWidth,bottom.scrollLeft]
    })).toBeLessThan(0);
    expect(bottom.scrollLeft).toBe(top.scrollLeft);
    expect(bottom.scrollTop).toBe(20);
    bottom.scrollLeft = -112;
    await render();
    expect(top.scrollLeft).toBe(-112);
    bottom.scrollLeft = 0;
    await render();
    expect(top.scrollLeft).toBe(0);
    fixture.destroy();
    expect(top.isConnected).toBeFalse();
  });

  it('responds to actual viewport width, column changes and loading without adding overflow', async () => {
    const { fixture, host, top, bottom } = setup();
    const update = async () => { fixture.detectChanges(); await render(); };
    host.width.set(1440);
    await update();
    expect(top.hidden).toBeTrue();
    expect(bottom.scrollWidth).toBe(bottom.clientWidth);
    host.width.set(768);
    await update();
    expect(top.hidden).toBeFalse();
    top.scrollLeft = -215;
    await render();
    host.columns.set(2);
    await update();
    expect(top.hidden).toBeTrue();
    expect(bottom.scrollLeft).toBe(0);
    host.rows.set([]);
    host.columns.set(8);
    await update();
    expect(top.hidden).withContext(JSON.stringify([bottom.clientWidth,bottom.scrollWidth,top.scrollWidth])).toBeFalse();
    expect(top.scrollLeft).toBe(0);
    host.rows.set([1, 2, 3, 4]);
    await update();
    expect(top.clientWidth).toBe(bottom.clientWidth);
    expect(top.scrollWidth).toBe(bottom.scrollWidth);
  });
});