import { Component, computed, input, linkedSignal, Signal } from '@angular/core';

export const LIST_PAGE_SIZE = 200;

/** Slice the final filtered and sorted rows, keeping the complete set for exports. */
export class ListPagination<T> {
  readonly page = linkedSignal({ source: () => this.rows(), computation: () => 1 });
  readonly count = computed(() => Math.ceil(this.rows().length / LIST_PAGE_SIZE));
  readonly items = computed(() => {
    const start = (this.page() - 1) * LIST_PAGE_SIZE;
    return this.rows().slice(start, start + LIST_PAGE_SIZE);
  });

  constructor(private readonly rows: Signal<readonly T[]>) {}
}

@Component({
  selector: 'app-list-pagination',
  standalone: true,
  template: `
    @if (pagination().count() > 1) {
      <nav aria-label="صفحه‌بندی" class="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <button type="button" class="rounded-xl border border-border px-3 py-2 disabled:opacity-50"
          [disabled]="pagination().page() === 1" (click)="pagination().page.set(pagination().page() - 1)">قبلی</button>
        <span>صفحه {{ pagination().page() }} از {{ pagination().count() }}</span>
        <button type="button" class="rounded-xl border border-border px-3 py-2 disabled:opacity-50"
          [disabled]="pagination().page() === pagination().count()" (click)="pagination().page.set(pagination().page() + 1)">بعدی</button>
      </nav>
    }
  `
})
export class ListPaginationComponent {
  readonly pagination = input.required<ListPagination<unknown>>();
}
