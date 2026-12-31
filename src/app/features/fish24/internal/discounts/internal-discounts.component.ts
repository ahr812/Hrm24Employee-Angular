import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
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

type Kind = 'time-based' | 'quantity' | 'coupon';
interface Discount {
  id: number;
  code?: number;
  createdAt: string | null;
  startDate: string | null;
  endDate: string | null;
  title?: string;
  name?: string | null;
  mobile?: string | null;
  percentage?: string | null;
  amount?: string | null;
  allowed?: number;
  used?: number;
  grades?: string | null;
  removed: boolean | null;
}

const TITLES = { 'time-based': 'تخفیف زمانی', quantity: 'تخفیف تعدادی', coupon: 'کوپن تخفیف' };
const API = '/api/internal/discounts/';

@Component({
  selector: 'app-internal-discounts',
  standalone: true,
  imports: [FormsModule, GridScrollDirective, ContentSkeletonComponent, ListTotalComponent, ListPaginationComponent],
  styleUrl: '../../../../shared/ui/data-list/server-list.css',
  styles: [`
    .data-table { table-layout: fixed; }
    .data-table th { min-width: 0; }
    .column-search { box-sizing: border-box; min-width: 0; max-width: 100%; }
    .sort-button { white-space: nowrap; }
    .data-table .actions-cell { width: 148px; }
    .data-table td { overflow-wrap: anywhere; }
    .field-input { min-width: 0; }
  `],
  template: `
    <main class="mx-auto max-w-[96%] min-w-0 space-y-4" dir="rtl">
      <h1 class="text-2xl font-black text-primary">{{title}}</h1>
      <form class="list-card flex flex-wrap items-end gap-3 p-4" (ngSubmit)="load()">
        <label class="field-label">تاریخ شروع<input name="start" class="field-input" [(ngModel)]="start" placeholder="سال/ماه/روز"></label>
        <label class="field-label">تاریخ پایان<input name="end" class="field-input" [(ngModel)]="end" placeholder="سال/ماه/روز"></label>
        <label class="column-choice"><input type="checkbox" name="inactiveOnly" [(ngModel)]="inactiveOnly">غیرفعال</label>
        <button class="toolbar-button" type="submit">جستجو</button>
        <button class="toolbar-button" type="button" (click)="clear()">مشاهده همه</button>
      </form>
      <section class="list-card overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
          <h2 class="font-bold">فهرست {{title}}<app-list-total [total]="loading() || error() ? null : rows().length" /></h2>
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
                      <td [attr.dir]="column.ltr ? 'ltr' : null"><div class="cell-text">{{column.value(row) ?? '—'}}</div></td>
                    }
                    <td class="actions-cell"><button type="button" class="toolbar-button" disabled title="تغییر تخفیف در این فهرست غیرفعال است">ویرایش</button></td>
                  </tr>
                } @empty {
                  <tr><td class="empty-state" [attr.colspan]="visible().length+1">رکوردی یافت نشد.</td></tr>
                }
              </tbody>
            </table>
          </div>
          <app-list-pagination [pagination]="pagination" />
        }
      </section>
    </main>
  `
})
export class InternalDiscountsComponent {
  private readonly http = inject(HttpClient);
  private readonly prefs = inject(InternalListPreferencesService);
  private listRequest?: Subscription;
  readonly kind: Kind = inject(ActivatedRoute).snapshot.data['kind'];
  readonly title = TITLES[this.kind];
  private readonly listId = 'internal-discounts-' + this.kind;
  start = '';
  end = '';
  inactiveOnly = false;
  readonly loading = signal(true);
  readonly error = signal('');
  readonly chooser = signal(false);
  readonly source = signal<Discount[]>([]);
  private readonly common: InternalListColumn<Discount>[] = [
    { id: 'id', label: 'شناسه', value: row => row.id, minWidth: '86px' },
    { id: 'createdAt', label: 'تاریخ ایجاد', value: row => row.createdAt, minWidth: '124px', ltr:true }
  ];
  private readonly dates: InternalListColumn<Discount>[] = [
    { id: 'startDate', label: 'تاریخ شروع', value: row => row.startDate, minWidth: '124px', ltr:true },
    { id: 'endDate', label: 'تاریخ پایان', value: row => row.endDate, minWidth: '124px', ltr:true }
  ];
  private readonly amounts: InternalListColumn<Discount>[] = [
    { id: 'percentage', label: this.kind === 'coupon' ? 'تخفیف' : 'درصد تخفیف',
      value: row => row.percentage == null ? null : row.percentage + '٪', minWidth:'124px',
      compare: (a,b) => Number(a.percentage) - Number(b.percentage) },
    { id: 'amount', label: 'مبلغ تخفیف', value: row => row.amount, minWidth: '156px', ltr:true,
      compare: (a,b) => Number(a.amount) - Number(b.amount) }
  ];
  private readonly status: InternalListColumn<Discount> = {
    id: 'status', label: 'وضعیت', value: row => row.removed == null ? 'نامشخص' : row.removed ? 'غیرفعال' : 'فعال', minWidth: '98px'
  };
  readonly columns: InternalListColumn<Discount>[] = this.kind === 'coupon' ? [
    this.common[0], {id:'code',label:'کد تخفیف', value: row => row.code, minWidth:'120px'},
    this.common[1], {id:'name',label:'نام شخص',value: row => row.name, minWidth:'170px'},
    {id:'mobile',label:'موبایل',value: row => row.mobile, minWidth:'134px', ltr:true},
    ...this.dates, ...this.amounts,
    {id:'allowed',label:'مجاز',value: row => row.allowed, minWidth:'84px'},
    {id:'used',label:'مصرف',value: row => row.used, minWidth:'84px'}, this.status
  ] : [
    ...this.common, {id:'title',label:'عنوان تخفیف',value: row => row.title, minWidth:'222px'},
    ...this.dates, ...(this.kind === 'time-based' ? this.amounts : []),
    {id:'grades', label:this.kind==='time-based' ? 'تخفیف برای' : 'اعمال برای',
      value: row => row.grades?.trim() ? 'رتبه‌های: ' + row.grades : 'همه‌کاربران', minWidth:'152px'},
    this.status
  ];
  private readonly ids = this.columns.map(c => c.id);
  readonly selected = signal(this.prefs.load(this.listId, this.ids, this.ids));
  readonly searches = signal<InternalListColumnSearches>({});
  readonly sorting = signal<InternalListSort>({columnId: null, direction: null});
  readonly visible = computed(() => this.columns.filter(c => this.selected().includes(c.id)));
  readonly gridWidth = computed(() => 148 + this.visible().reduce((sum, c) => sum + parseInt(c.minWidth ?? '120', 10), 0));
  readonly rows = computed(() => sortInternalListRows(
    filterByInternalListColumns(this.source(), this.columns, this.selected(), this.searches()), this.columns, this.sorting()));
  readonly pagination = new ListPagination(this.rows);

  ngOnInit() { this.load(); }
  ngOnDestroy() { this.listRequest?.unsubscribe(); }

  load() {
    this.listRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.source.set([]);
    this.listRequest = this.http.get<{items: Discount[]}>(API + this.kind, {
      params: {inactiveOnly:this.inactiveOnly, start:this.start.trim(), end:this.end.trim()}
    }).pipe(timeout(15000)).subscribe({
      next: result => { this.source.set(result.items); this.loading.set(false); },
      error: error => { this.loading.set(false); this.error.set(error.status===422 ? 'بازهٔ تاریخ را بررسی کنید.' : 'دریافت تخفیف‌ها انجام نشد.'); }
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
    this.selected.set(this.prefs.save(this.listId, next, this.ids));
    this.searches.update(searches => ({...searches, [id]: ''}));
  }
  reset() {
    this.selected.set(this.prefs.reset(this.listId, this.ids, this.ids));
    this.searches.set({});
    this.sorting.set({columnId: null, direction: null});
  }

  clear() {
    this.inactiveOnly = false;
    this.start = '';
    this.end = '';
    this.searches.set({});
    this.load();
  }
}
