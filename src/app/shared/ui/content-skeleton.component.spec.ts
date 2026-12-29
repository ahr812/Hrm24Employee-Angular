import { TestBed } from '@angular/core/testing';
import { ContentSkeletonComponent } from './content-skeleton.component';

describe('ContentSkeletonComponent', () => {
  it('announces pending content without displaying text or exposing fake records', () => {
    const fixture = TestBed.createComponent(ContentSkeletonComponent);
    fixture.componentRef.setInput('label', 'دریافت اطلاعات');
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.getAttribute('role')).toBe('status');
    expect(host.getAttribute('aria-busy')).toBe('true');
    expect(host.querySelector('.sr-only')?.textContent).toBe('دریافت اطلاعات');
    expect(host.querySelector('.sr-only')?.getBoundingClientRect().width).toBeLessThanOrEqual(1);
    expect(host.querySelector('.placeholders')?.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('button, input, a, table')).toBeNull();
  });

  it('fits each layout at mobile, tablet and desktop widths with both themes', () => {
    const fixture = TestBed.createComponent(ContentSkeletonComponent);
    const host: HTMLElement = fixture.nativeElement;
    host.dir = 'rtl';
    for (const shape of ['table', 'cards', 'form', 'detail', 'inline']) {
      fixture.componentRef.setInput('shape', shape);
      fixture.detectChanges();
      for (const width of [299, 690, 1060]) {
        host.style.width = width + 'px';
        for (const dark of [false, true]) {
          host.classList.toggle('dark', dark);
          expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
          expect(host.clientHeight).toBeGreaterThan(0);
          expect(host.querySelector('i')!.getBoundingClientRect().width).toBeGreaterThan(0);
        }
      }
    }
  });
})
