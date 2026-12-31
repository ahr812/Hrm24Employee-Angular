import { ActivatedRoute, RouterLink } from '@angular/router';
import { GridScrollDirective } from '../../../../shared/ui/data-list/grid-scroll.directive';
import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { ListTotalComponent } from '../../../../shared/ui/data-list/list-total.component';
import { LIST_PAGE_SIZE } from '../../../../shared/ui/data-list/list-pagination';
import { Subscription } from 'rxjs';
import { Component, computed, inject, signal, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../../../core/auth/auth.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { timeout, finalize } from 'rxjs';
import { InternalListColumn, InternalListColumnSearches, InternalListSort, filterByInternalListColumns, nextInternalListSort, sortInternalListRows } from '../../../../shared/ui/data-list/internal-list.model';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';


type Subscriber = { id: string; name?: string | null; mobile: string; email?: string | null; createdAt?: string | null; ip?: string };

@Component({
  selector: 'app-internal-subscribers',
  standalone: true,
  imports: [RouterLink, GridScrollDirective, ContentSkeletonComponent, ListTotalComponent],
  template: `
    <main class="mx-auto max-w-[96%] space-y-4" dir="rtl">
      <header><h1 class="text-2xl font-black text-primary">مشترکین</h1><p class="mt-1 text-sm text-muted">{{feeds ? 'ثبت‌های موبایل و IP' : 'کاربران دارای اشتراک خبرنامه ایمیلی'}}</p>
      @if(canAccessFeeds()){<nav class="flex gap-3 pt-3"><a routerLink="/fish24/internal/subscribers" [attr.aria-current]="feeds?null:'page'">خبرنامه ایمیلی</a><a routerLink="/fish24/internal/subscribers/feeds" [attr.aria-current]="feeds?'page':null">موبایل و IP</a></nav>}</header>
      <section class="rounded-2xl border border-border bg-surface overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
          <h2 class="font-bold">فهرست مشترکین<app-list-total [total]="loading() || error() ? null : tableRows().length" /></h2>
          <div class="flex flex-wrap gap-2">
            <button type="button" (click)="chooserOpen.set(!chooserOpen())" [attr.aria-expanded]="chooserOpen()">انتخاب ستون‌ها</button>
            @if(canExport()) { <button type="button" [disabled]="loading() || exporting()" (click)="exportRows()">خروجی Excel</button> }
          </div>
        </div>
        @if(chooserOpen()) {
          <div class="border-b border-border p-4">
            <div class="flex flex-wrap gap-4">
              @for(column of columns; track column.id) {
                <label class="flex items-center gap-2"><input type="checkbox" [checked]="visible(column.id)" [disabled]="visible(column.id) && selectedColumns().length === 1" (change)="toggleColumn(column.id, $event)">{{ column.label }}</label>
              }
            </div>
            <button class="mt-3" type="button" (click)="restoreColumns()">بازگردانی ستون‌های پیش‌فرض</button>
          </div>
        }
        @if(loading()) { <app-content-skeleton shape="table" /> }
        @if(error()) { <div role="alert" class="p-4">{{error()}} <button type="button" (click)="load()">تلاش دوباره</button></div> }
        @if(!loading() && !error()) { <div appGridScroll class="max-w-full overflow-x-auto">
          <table class="w-full table-fixed text-right text-sm" [style.min-width.px]="feeds ? 680 : 576">
            <thead><tr>
              @for(column of visibleColumns(); track column.id) {
                <th [attr.data-grid-column]="column.id" [style.width]="column.minWidth" class="border-b border-border p-3" [attr.aria-sort]="sortState(column.id)">
                  <button class="w-full flex justify-between" type="button" (click)="sort(column.id)">{{column.label}} <span>{{sortMark(column.id)}}</span></button>
                  <input class="mt-2 w-full min-w-0 max-w-full rounded-lg border border-border bg-background p-2 font-normal" type="search" [attr.aria-label]="'جستجو در '+column.label" [value]="searches()[column.id] || ''" (input)="search(column.id, $event)">
                </th>
              }
              @if(feeds){<th class="w-[110px] p-3" data-grid-column="__actions">عملیات</th>}
            </tr></thead>
            <tbody>
              @for(row of pageRows(); track row.id) {
                <tr class="hover:bg-primary/5">@for(column of visibleColumns(); track column.id) {<td class="border-b border-border p-3" [attr.dir]="column.ltr ? 'ltr' : 'rtl'">{{ column.value(row) || '—' }}</td>}@if(feeds){<td class="p-3"><button type="button" disabled title="این فهرست فقط خواندنی است">حذف</button></td>}</tr>
              } @empty {<tr><td class="p-8 text-center text-muted" [attr.colspan]="visibleColumns().length + (feeds ? 1 : 0)">{{ subscribers().length ? 'نتیجه‌ای برای جستجو یافت نشد.' : 'مشترکی ثبت نشده است.' }}</td></tr>}
            </tbody>
          </table>
        </div>
        }
        @if(!loading() && !error() && totalPages() > 1) {
          <nav class="flex items-center justify-center gap-3 p-4" aria-label="صفحه‌بندی مشترکین">
            <button type="button" [disabled]="currentPage() === 1" (click)="page.set(currentPage()-1)">قبلی</button>
            <span>صفحه {{number(currentPage())}} از {{number(totalPages())}}</span>
            <button type="button" [disabled]="currentPage() === totalPages()" (click)="page.set(currentPage()+1)">بعدی</button>
          </nav>
        }
      </section>
    </main>
  `,
  styles: [`a[aria-current]{font-weight:800;color:rgb(var(--color-primary))}input{box-sizing:border-box}button{min-height:2.5rem;border:1px solid rgb(var(--color-border));border-radius:.6rem;padding:.45rem .8rem;font-size:.8rem;font-weight:700}button:disabled{opacity:.45;cursor:not-allowed}td{overflow-wrap:anywhere;max-width:28rem}input:focus-visible,button:focus-visible{outline:2px solid rgb(var(--color-primary));outline-offset:2px}`]
})
export class InternalSubscribersComponent implements OnInit {
  private readonly prefs = inject(InternalListPreferencesService);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  readonly loading = signal(true); readonly exporting = signal(false); readonly error = signal('');
  readonly source = signal<Subscriber[]>([]);
  readonly feeds = inject(ActivatedRoute, {optional:true})?.snapshot?.data?.['feeds'] === true;
  private readonly listId = this.feeds ? 'internal-subscribers-feeds' : 'internal-subscribers';
  private request?: Subscription;
  readonly columns: readonly InternalListColumn<Subscriber>[] = this.feeds ? [
    { id: 'id', label: 'شناسه', value: row => Number(row.id), minWidth: '90px', ltr: true },
    { id: 'createdAt', label: 'تاریخ ایجاد', value: row => row.createdAt ?? '', minWidth: '140px', ltr: true },
    { id: 'mobile', label: 'موبایل', value: row => row.mobile, minWidth: '154px', ltr: true },
    { id: 'ip', label: 'IP', value: row => row.ip ?? '', ltr: true }
  ] : [
    { id: 'name', label: 'نام', value: row => row.name ?? '' },
    { id: 'mobile', label: 'موبایل', value: row => row.mobile, ltr: true },
    { id: 'email', label: 'ایمیل', value: row => row.email ?? '', ltr: true }
  ];
  private readonly columnIds = this.columns.map(column => column.id);
  readonly selectedColumns = signal<readonly string[]>(this.prefs.load(this.listId, this.columnIds, this.columnIds));
  readonly visibleColumns = computed(() => this.columns.filter(column => this.selectedColumns().includes(column.id)));
  readonly chooserOpen = signal(false);
  readonly searches = signal<InternalListColumnSearches>({});
  readonly tableSort = signal<InternalListSort>({ columnId: null, direction: null });
  readonly page = signal(1);
  readonly pageSize = LIST_PAGE_SIZE;
  readonly canAccessFeeds = computed(() => { const x=this.auth.serverSession(); return !!x && [1,4].includes(x.role_id) && x.permissions.includes(1024); });
  readonly canExport = computed(() => !this.feeds && this.canAccessFeeds());
  readonly subscribers = this.source.asReadonly();
  ngOnInit(): void { this.load(); }
  load(): void { this.request?.unsubscribe(); this.source.set([]); this.loading.set(true); this.error.set(''); this.request=this.http.get<{items:Subscriber[]}>(this.feeds ? '/api/internal/subscribers/feeds' : '/api/internal/subscribers').pipe(timeout(20000)).subscribe({next:r=>{this.source.set(r.items);this.loading.set(false);},error:e=>{this.source.set([]);this.loading.set(false);this.error.set(e.status===401?'نشست شما پایان یافته است.':e.status===403?'دسترسی به مشترکین مجاز نیست.':'دریافت مشترکین انجام نشد.');}}); }
  ngOnDestroy(): void { this.request?.unsubscribe(); }
  readonly tableRows = computed(() => sortInternalListRows(filterByInternalListColumns(this.subscribers(), this.columns, this.selectedColumns(), this.searches()), this.columns, this.tableSort()));
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.tableRows().length / this.pageSize)));
  readonly currentPage = computed(() => Math.min(this.page(), this.totalPages()));
  readonly pageRows = computed(() => this.tableRows().slice((this.currentPage()-1)*this.pageSize, this.currentPage()*this.pageSize));

  number(value: number): string { return value.toLocaleString('fa-IR'); }
  visible(id: string): boolean { return this.selectedColumns().includes(id); }
  toggleColumn(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const next = checked ? [...this.selectedColumns(), id] : this.selectedColumns().filter(value => value !== id);
    if (!next.length) return;
    this.selectedColumns.set(this.prefs.save(this.listId, next, this.columnIds));
    if (!checked) this.searches.update(value => ({ ...value, [id]: '' }));
    this.page.set(1);
  }
  restoreColumns(): void {
    this.selectedColumns.set(this.prefs.reset(this.listId, this.columnIds, this.columnIds));
    this.searches.set({}); this.tableSort.set({ columnId: null, direction: null }); this.page.set(1);
  }
  search(id: string, event: Event): void {
    this.searches.update(value => ({ ...value, [id]: (event.target as HTMLInputElement).value })); this.page.set(1);
  }
  sort(id: string): void { this.tableSort.update(value => nextInternalListSort(value, id)); this.page.set(1); }
  sortMark(id: string): string { return this.tableSort().columnId === id ? this.tableSort().direction === 'asc' ? '↑' : '↓' : '↕'; }
  sortState(id: string): string { return this.tableSort().columnId === id ? this.tableSort().direction === 'asc' ? 'ascending' : 'descending' : 'none'; }
  exportRows(): void {
    if (!this.canExport() || this.exporting()) return;
    this.exporting.set(true);
    const columns=this.visibleColumns().map(c=>c.id).join(',');
    this.http.get('/api/internal/subscribers/export',{params:{columns},responseType:'blob'}).pipe(timeout(60000),finalize(()=>this.exporting.set(false))).subscribe({next:blob=>{const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='fish24-subscribers.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},error:()=>this.error.set('دریافت خروجی انجام نشد.')});
  }
}
