import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-list-total',
  standalone: true,
  template: `
    <span aria-live="polite" aria-atomic="true">
      @if (formatted() !== null) {
        <span class="sr-only">تعداد رکوردها </span>{{ formatted() }}
      } @else {
        <span class="sr-only">تعداد نامشخص</span><span aria-hidden="true">—</span>
      }
    </span>
  `,
  styles: [`
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-inline-start: .45rem;
      padding: .12rem .6rem;
      min-width: 2rem;
      border-radius: 9999px;
      color: rgb(var(--color-primary));
      background: rgb(var(--color-primary) / .1);
      font-size: .875rem;
      line-height: 1.65;
      font-weight: 700;
      vertical-align: middle;
      white-space: nowrap;
    }
  `]
})
export class ListTotalComponent {
  readonly total = input.required<number | null | undefined>();
  private readonly format = new Intl.NumberFormat('fa-IR');
  readonly formatted = computed(() => {
    const total = this.total();
    return typeof total === 'number' && Number.isSafeInteger(total) && total >= 0
      ? this.format.format(total) : null;
  });
}
