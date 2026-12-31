import { Component, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Subscription, timeout } from 'rxjs';
import { GridScrollDirective } from '../../../../shared/ui/data-list/grid-scroll.directive';
import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { ListTotalComponent } from '../../../../shared/ui/data-list/list-total.component';
import { ListPagination, ListPaginationComponent } from '../../../../shared/ui/data-list/list-pagination';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import {
  InternalListColumn, InternalListColumnSearches, InternalListSort, filterByInternalListColumns,
  sortInternalListRows, nextInternalListSort
} from '../../../../shared/ui/data-list/internal-list.model';

interface ContactMessage {
  id: number;
  createdAt: string | null;
  name: string;
  family: string;
  email: string | null;
  mobile: string;
  checked: boolean | null;
}

const API = '/api/internal/messages';
const LIST_ID = 'internal-contact-messages';

@Component({
  selector: 'app-internal-contact-messages',
  standalone: true,
  imports: [GridScrollDirective, ContentSkeletonComponent, ListTotalComponent, ListPaginationComponent],
  styleUrl: '../../../../shared/ui/data-list/server-list.css',
  styles: [`
    .data-table { table-layout: fixed; }
    .data-table th { min-width: 0; }
    .data-table .actions-cell { width: 124px; }
    .column-search { box-sizing: border-box; min-width: 0; max-width: 100%; }
    .sort-button { white-space: nowrap; }
    dialog { width: min(35rem, 92vw); max-height: 85vh; padding: 1.25rem; border-radius: 1rem;
      background: rgb(var(--color-surface)); color: rgb(var(--color-foreground)); }
    dialog::backdrop { background: rgb(15 23 42 / .6); }
  `],
  template: `
    <main class="mx-auto max-w-[96%] min-w-0 space-y-4" dir="rtl">
      <h1 class="text-2xl font-black text-primary">پیام‌های تماس</h1>
      <section class="list-card overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
          <h2 class="font-bold">فهرست پیام‌ها<app-list-total [total]="loading() || error() ? null : rows().length" /></h2>
          <button class="toolbar-button" type="button" (click)="chooser.set(!chooser())"
            [attr.aria-expanded]="chooser()">انتخاب ستون‌ها</button>
        </div>
        @if (chooser()) {
          <div class="column-chooser">
            @for (column of columns; track column.id) {
              <label class="column-choice"><input type="checkbox" [checked]="selected().includes(column.id)"
                [disabled]="selected().length===1 && selected().includes(column.id)"
                (change)="toggle(column.id)">{{column.label}}</label>
            }
            <button class="reset-columns" type="button" (click)="reset()">بازگردانی ستون‌ها</button>
          </div>
        }
        @if (loading()) { <app-content-skeleton shape="table" /> }
        @else if (error()) {
          <div class="feedback" role="alert">{{error()}} <button type="button" (click)="load()">تلاش دوباره</button></div>
        } @else {
          <div appGridScroll class="table-scroll">
            <table class="data-table" [style.min-width.px]="gridWidth()">
              <thead><tr>
                @for (column of visible(); track column.id) {
                  <th [attr.data-grid-column]="column.id" [style.width]="column.minWidth">
                    <button class="sort-button" type="button" (click)="sort(column.id)">
                      {{column.label}} <span aria-hidden="true">{{sorting().columnId===column.id ? sorting().direction==='asc' ? '↑' : '↓' : '↕'}}</span>
                    </button>
                    <input #search type="search" class="column-search mt-2" [attr.aria-label]="'جستجو در '+column.label"
                      [value]="searches()[column.id] || ''" (input)="searchColumn(column.id, search.value)">
                  </th>
                }
                <th data-grid-column="__actions" class="actions-cell">عملیات</th>
              </tr></thead>
              <tbody>
                @for (row of pagination.items(); track row.id) {
                  <tr>
                    @for (column of visible(); track column.id) {
                      <td [attr.dir]="column.ltr ? 'ltr' : null"><div class="cell-text">{{column.value(row) || '—'}}</div></td>
                    }
                    <td class="actions-cell"><button type="button" class="toolbar-button" (click)="open(row.id, detail)">مشاهده پیام</button></td>
                  </tr>
                } @empty {
                  <tr><td class="empty-state" [attr.colspan]="visible().length+1">پیامی یافت نشد.</td></tr>
                }
              </tbody>
            </table>
          </div>
          <app-list-pagination [pagination]="pagination" />
        }
      </section>
      <dialog #detail aria-labelledby="message-title" (close)="close()">
        <h2 id="message-title" class="font-bold">متن پیام</h2>
        @if (reading()) { <app-content-skeleton shape="detail" /> }
        @else if (detailError()) { <p role="alert">{{detailError()}}</p> }
        @else { <p class="cell-text my-4">{{message() || '—'}}</p> }
        <button type="button" class="toolbar-button" (click)="detail.close()">بستن</button>
      </dialog>
    </main>
  `
})
export class InternalContactMessagesComponent {
  private readonly http = inject(HttpClient);
  private readonly prefs = inject(InternalListPreferencesService);
  private listRequest?: Subscription;
  private detailRequest?: Subscription;
  readonly loading = signal(true);
  readonly error = signal('');
  readonly reading = signal(false);
  readonly detailError = signal('');
  readonly message = signal('');
  readonly chooser = signal(false);
  readonly source = signal<ContactMessage[]>([]);
  readonly columns: InternalListColumn<ContactMessage>[] = [
    { id: 'id', label: 'شناسه', value: row => row.id, minWidth: '90px' },
    { id: 'createdAt', label: 'تاریخ', value: row => row.createdAt, minWidth: '130px', ltr: true },
    { id: 'name', label: 'نام', value: row => row.name, minWidth: '130px' },
    { id: 'family', label: 'نام خانوادگی', value: row => row.family, minWidth: '166px' },
    { id: 'email', label: 'ایمیل', value: row => row.email, minWidth: '220px', ltr: true },
    { id: 'mobile', label: 'موبایل', value: row => row.mobile, minWidth: '144px', ltr: true },
    { id: 'status', label: 'وضعیت', value: row => row.checked == null ? 'نامشخص' : row.checked ? 'پیگیری‌شد' : 'فعال', minWidth: '116px' }
  ];
  private readonly ids = this.columns.map(c => c.id);
  readonly selected = signal(this.prefs.load(LIST_ID, this.ids, this.ids));
  readonly searches = signal<InternalListColumnSearches>({});
  readonly sorting = signal<InternalListSort>({columnId: null, direction: null});
  readonly visible = computed(() => this.columns.filter(c => this.selected().includes(c.id)));
  readonly gridWidth = computed(() => 124 + this.visible().reduce((sum, c) => sum + parseInt(c.minWidth ?? '120', 10), 0));
  readonly rows = computed(() => sortInternalListRows(
    filterByInternalListColumns(this.source(), this.columns, this.selected(), this.searches()), this.columns, this.sorting()));
  readonly pagination = new ListPagination(this.rows);

  ngOnInit() { this.load(); }
  ngOnDestroy() { this.listRequest?.unsubscribe(); this.close(); }

  load() {
    this.listRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.source.set([]);
    this.listRequest = this.http.get<{items: ContactMessage[]}>(API).pipe(timeout(15000)).subscribe({
      next: result => { this.source.set(result.items); this.loading.set(false); },
      error: () => { this.loading.set(false); this.error.set('دریافت پیام‌ها انجام نشد.'); }
    });
  }

  searchColumn(id: string, value: string) {
    this.searches.update(searches => ({...searches, [id]: value}));
  }
  sort(id: string) { this.sorting.update(current => nextInternalListSort(current,id)); }
  toggle(id: string) {
    const current = this.selected();
    const next = current.includes(id) ? current.filter(key => key !== id) : [...current, id];
    if (!next.length) return;
    this.selected.set(this.prefs.save(LIST_ID, next, this.ids));
    this.searches.update(searches => ({...searches, [id]: ''}));
  }
  reset() {
    this.selected.set(this.prefs.reset(LIST_ID, this.ids, this.ids));
    this.searches.set({});
    this.sorting.set({columnId: null, direction: null});
  }

  open(id: number, dialog: HTMLDialogElement) {
    this.close();
    this.reading.set(true);
    dialog.showModal();
    this.detailRequest = this.http.get<{message: string}>(API + '/' + id).pipe(timeout(15000)).subscribe({
      next: result => { this.reading.set(false); this.message.set(result.message); },
      error: () => { this.reading.set(false); this.detailError.set('دریافت متن پیام انجام نشد.'); }
    });
  }
  close() {
    this.detailRequest?.unsubscribe();
    this.message.set('');
    this.detailError.set('');
    this.reading.set(false);
  }
}
