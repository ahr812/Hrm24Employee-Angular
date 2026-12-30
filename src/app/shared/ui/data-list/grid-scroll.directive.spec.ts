import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GridScrollDirective } from './grid-scroll.directive';

@Component({
  imports: [GridScrollDirective],
  template: `
    <div [style.width.px]="width()" [attr.dir]="direction()">
      <div appGridScroll style="overflow:auto;max-height:80px">
        <table style="border-collapse:collapse;table-layout:fixed" [style.width.px]="columns() * 200">
          <thead><tr>
            @for (id of visible(); track id) {
              <th [attr.data-grid-column]="id" (click)="sorts = sorts + 1">{{ id }}</th>
            }
          </tr></thead>
          <tbody>
            @for (i of rows(); track i) {
              <tr>
                @for (id of visible(); track id) {
                  <td style="height:36px">{{ i }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `
})
class GridHost {
  sorts = 0;
  readonly visible = signal(['id']);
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

  it('resizes a column in RTL without sorting, and syncs both scrollbars', async () => {
    const { fixture, host, top, bottom } = setup();
    await render();
    const handle = bottom.querySelector<HTMLElement>('[role=separator]')!;
    const cell = bottom.querySelector('th')!;
    const width = cell.getBoundingClientRect().width;
    handle.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowLeft', bubbles:true}));
    handle.click();
    await render();
    expect(host.sorts).toEqual(0);
    expect(cell.getBoundingClientRect().width).toBeCloseTo(width + 10, 0);
    expect(top.scrollWidth).toBe(bottom.scrollWidth);
    handle.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowRight', bubbles:true}));
    await render();
    expect(cell.getBoundingClientRect().width).toBeCloseTo(width, 0);
    fixture.destroy();
  });

  it('restores manual widths by ID across hidden columns, paging and reorder', async () => {
    const { fixture, host, top, bottom } = setup();
    const update = async () => { fixture.detectChanges(); await render(); };
    const cell = (id: string) => bottom.querySelector<HTMLElement>('[data-grid-column="' + id + '"]')!;
    const width = (id: string) => cell(id).getBoundingClientRect().width;
    const step = (id: string, key: string) => cell(id).querySelector('[role=separator]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    bottom.style.maxHeight = '300px';
    host.columns.set(3);
    host.width.set(600);
    host.visible.set(['id', 'name', 'email']);
    await update();
    expect(top.hidden).toBeTrue();
    step('name', 'ArrowLeft');
    step('email', 'ArrowLeft');
    await update();
    expect(top.hidden).toBeFalse();
    expect(width('name')).toBeCloseTo(210, 0);
    expect(width('email')).toBeCloseTo(210, 0);
    host.visible.set(['id', 'name']);
    await update();
    expect(width('name')).toBeCloseTo(210, 0);
    expect(bottom.querySelector('table')!.getBoundingClientRect().width).toBeCloseTo(410, 0);
    expect(top.hidden).toBeTrue();
    host.visible.set(['email', 'name', 'id']);
    host.rows.set([201, 202]);
    await update();
    expect(width('email')).toBeCloseTo(210, 0);
    expect(width('name')).toBeCloseTo(210, 0);
    expect(bottom.querySelector('td')!.getBoundingClientRect().width).toBeCloseTo(210, 0);
    expect(top.scrollWidth).toBe(bottom.scrollWidth);
    step('name', 'ArrowRight');
    step('email', 'ArrowRight');
    await update();
    expect(top.hidden).toBeTrue();
    expect(host.sorts).toBe(0);
    fixture.destroy();
  });

  it('keeps exact header and body geometry when an untouched column disappears', async () => {
    const { fixture, host, top, bottom } = setup();
    const update = async () => { fixture.detectChanges(); await render(); };
    bottom.style.maxHeight = '300px';
    host.width.set(1070);
    host.visible.set(['id', 'name', 'email', 'role', 'actions']);
    await update();
    const table = bottom.querySelector('table')!;
    table.style.width = '100%';
    await render();
    const width = (id: string) => bottom.querySelector<HTMLElement>('[data-grid-column="' + id + '"]')!.getBoundingClientRect().width;
    const handle = bottom.querySelector<HTMLElement>('[data-grid-column="name"] [role=separator]')!;
    const original = width('name');
    const email = width('email');
    expect(top.hidden).toBeTrue();
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true }));
    await render();
    const resized = width('name');
    expect(resized).toBeCloseTo(original + 40, 0);
    const fullWidth = table.getBoundingClientRect().width;
    host.visible.set(['id', 'name', 'role', 'actions']);
    await update();
    expect(width('name')).toBeCloseTo(resized, 0);
    expect(table.rows[1].cells[1].getBoundingClientRect().width).toBeCloseTo(resized, 0);
    expect(table.getBoundingClientRect().width).toBeCloseTo(fullWidth - email, 0);
    expect(top.hidden).toBeTrue();
    host.visible.set(['id', 'name', 'email', 'role', 'actions']);
    await update();
    expect(width('name')).toBeCloseTo(resized, 0);
    expect(table.getBoundingClientRect().width).toBeCloseTo(fullWidth, 0);
    fixture.destroy();
  });
});