import { ListTotalComponent } from '../../../../shared/ui/data-list/list-total.component';
import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { GridScrollDirective } from '../../../../shared/ui/data-list/grid-scroll.directive';
import { LIST_PAGE_SIZE } from '../../../../shared/ui/data-list/list-pagination';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { finalize, Subscription, timeout, timer, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { normalizeFish24Digits, normalizeJalaliDate } from '../../../../core/fish24/financial/fish24-financial-preview.service';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { InternalListColumn, InternalListColumnSearches, InternalListSort, nextInternalListSort } from '../../../../shared/ui/data-list/internal-list.model';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { EMPLOYER_ACTION_ID_PARAM, EMPLOYER_ACTION_SOURCE_PARAM, readEmployerNavigation, resetForEmployerNavigation } from '../users/employer-list-navigation';
import { Fish24PermissionService } from '../../../../core/fish24/permissions/fish24-permission.service';


const API = '/api/internal/sends';
interface SendRow {
  id: string;
  employerId: string;
  createdAt: string | null;
  expiresAt: string | null;
  name: string | null;
  mobile: string;
  company: string | null;
  title: string;
  amount: number | null;
  paid: boolean | null;
  type: string | null;
  months: number | null;
  pages: number | null;
  withCredit: boolean | null;
  smsRequested: boolean | null;
  removed: boolean | null;
  mainDeleted: boolean;
}

interface SendPage {
  items: SendRow[];
  total: number;
  page: number;
  pageSize: number;
}
interface EmployerOption { id: string; name: string | null; }
interface SendFilters { readonly employerId: string; readonly mobile: string; readonly sendId: string; readonly fromDate: string; readonly toDate: string; }
const LIST_ID = 'internal-document-sends';
const FILTER_DEFAULTS: SendFilters = { employerId: 'all', mobile: '', sendId: '', fromDate: '', toDate: '' };
const COLUMNS: readonly InternalListColumn<SendRow>[] = [
  { id: 'createdAt', label: 'تاریخ', value: row => row.createdAt, minWidth: '120px', ltr: true },
  { id: 'id', label: 'شماره', value: row => row.id, minWidth: '90px', ltr: true },
  { id: 'mobile', label: 'موبایل', value: row => row.mobile, minWidth: '128px', ltr: true },
  { id: 'name', label: 'نام', value: row => row.name, minWidth: '150px' },
  { id: 'company', label: 'شرکت', value: row => row.company, minWidth: '166px' },
  { id: 'title', label: 'عنوان', value: row => row.title, minWidth: '224px' },
  { id: 'amount', label: 'مبلغ', value: row => row.amount, exportValue: row => row.amount, minWidth: '160px' },
  { id: 'paid', label: 'پرداخت', value: row => row.paid == null ? null : row.paid ? 'بله' : 'خیر', minWidth: '90px' },
  { id: 'expiresAt', label: 'انقضاء', value: row => row.expiresAt, minWidth: '120px', ltr: true },
  { id: 'months', label: 'ماه', value: row => row.months, exportValue: row => row.months, minWidth: '78px' },
  { id: 'type', label: 'نوع', value: row => row.type, minWidth: '90px' },
  { id: 'credit', label: 'اعتباری', value: row => row.withCredit == null ? null : row.withCredit ? 'بله' : 'خیر', minWidth: '94px' },
  { id: 'pages', label: 'صفحات', value: row => row.pages, exportValue: row => row.pages, minWidth: '88px' },
  { id: 'sms', label: 'پیامک', value: row => row.smsRequested == null ? null : row.smsRequested ? 'بله' : 'خیر', minWidth: '86px' }
];

function validateFilters(value: unknown): SendFilters | null {
  if (typeof value !== 'object' || value === null) return null;
  const item = value as Partial<SendFilters>;
  const date = (candidate: unknown) => typeof candidate === 'string' && candidate.trim()
    ? normalizeJalaliDate(candidate) : '';
  const from = date(item.fromDate), to = date(item.toDate);
  if (from === null || to === null || (from && to && from > to)) return null;
  const mobile = normalizeFish24Digits(typeof item.mobile === 'string' ? item.mobile : '').trim();
  const sendId = normalizeFish24Digits(typeof item.sendId === 'string' ? item.sendId : '').trim();
  if (!/^\d{0,11}$/.test(mobile) || !/^\d{0,10}$/.test(sendId)) return null;
  return {
    employerId: typeof item.employerId === 'string' ? item.employerId : 'all',
    mobile, sendId, fromDate: from, toDate: to
  };
}

@Component({
  selector: 'app-internal-sends',
  standalone: true,
  imports: [ListTotalComponent, ContentSkeletonComponent, GridScrollDirective, FormsModule, IconComponent],
  template: `
    <div class="mx-auto max-w-[95%] space-y-4 animate-fade-in-up sm:space-y-5" dir="rtl">
      <header class="flex min-w-0 items-center gap-3 sm:gap-4"><div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 sm:h-14 sm:w-14"><ui-icon name="send" [size]="28" class="text-primary"></ui-icon></div><div><h1 class="text-2xl font-bold text-primary sm:text-3xl">لیست ارسال‌ها</h1><p class="mt-0.5 text-sm text-muted">مدیریت پرداخت و دسترسی اسناد ارسالی</p></div></header>

      <section class="rounded-2xl border border-border bg-surface p-3 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-5" aria-labelledby="send-filter-title">
        <div class="mb-3 flex items-center gap-3"><div class="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary"><ui-icon name="search" [size]="19"></ui-icon></div><h2 id="send-filter-title" class="text-base font-extrabold text-foreground dark:text-slate-100 sm:text-lg">جستجو</h2></div>
        <form class="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-5" (submit)="applyFilters($event)">
          <div><label class="field-label" for="send-employer">کارفرما</label><select id="send-employer" [(ngModel)]="draft.employerId" name="employer" [disabled]="!optionsReady()" class="field-input"><option value="all">همه کارفرماها</option>@for (employer of employers(); track employer.id) {<option [value]="employer.id">{{ employer.name || "—" }} ({{ employer.id }})</option>}</select></div>
          <div><label class="field-label" for="send-mobile">موبایل</label><input id="send-mobile" [(ngModel)]="draft.mobile" name="mobile" inputmode="numeric" dir="ltr" maxlength="11" class="field-input text-left"></div>
          <div><label class="field-label" for="send-id">شناسه ارسال</label><input id="send-id" [(ngModel)]="draft.sendId" name="sendId" maxlength="10" inputmode="numeric" dir="ltr" class="field-input text-left"></div>
          <div><label class="field-label" for="send-from">از تاریخ</label><input id="send-from" [(ngModel)]="draft.fromDate" name="from" dir="ltr" placeholder="1405/01/01" class="field-input text-left"></div>
          <div><label class="field-label" for="send-to">تا تاریخ</label><input id="send-to" [(ngModel)]="draft.toDate" name="to" dir="ltr" placeholder="1405/12/29" class="field-input text-left"></div>
          <div class="grid grid-cols-2 gap-2 sm:col-span-2 xl:col-span-5 xl:justify-self-end"><button type="submit" class="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-white"><ui-icon name="search" [size]="17"></ui-icon>جستجو</button><button type="button" (click)="showAll()" class="h-11 rounded-xl border border-border px-4 text-sm font-bold text-foreground dark:border-slate-600 dark:text-slate-200">مشاهده همه</button></div>
        </form>
        @if (filterError()) {<p role="alert" class="mt-3 rounded-xl bg-danger/10 p-3 text-sm font-bold text-danger">{{ filterError() }}</p>}
      </section>

      <section class="rounded-2xl border border-border bg-surface shadow-sm dark:border-slate-700 dark:bg-slate-800" aria-labelledby="send-list-title">
        <div class="flex flex-col gap-3 border-b border-border p-3 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between sm:p-5"><h2 id="send-list-title" class="text-lg font-extrabold text-foreground dark:text-slate-100">لیست ارسال‌ها<app-list-total [total]="loading() || error() ? null : total()" /></h2><div class="flex flex-wrap gap-2"><button type="button" (click)="columnChooserOpen.set(!columnChooserOpen())" class="toolbar-button"><ui-icon name="sliders" [size]="16"></ui-icon>انتخاب ستون</button>@if(canExport()){<button type="button" (click)="exportRows()" class="toolbar-button text-success" [disabled]="loading() || !!error() || exporting()"><ui-icon name="download" [size]="16"></ui-icon>Excel</button>}</div></div>
        <p class="px-4 py-2 text-sm text-muted">مبلغ، جمع ذخیره‌شدهٔ رسید است. پیامک یعنی درخواست ارسال؛ اعتباری وضعیت ثبت‌شدهٔ رسید است.</p>
        <p class="px-4 pb-2 text-sm text-muted">جزئیات رسید، فایل اصلی، پرداخت، حذف و تغییر دسترسی فعلاً در دسترس نیستند.</p>
        @if (columnChooserOpen()) {<div class="border-b border-border bg-background/60 p-3 dark:border-slate-700 dark:bg-slate-900/30"><div class="flex flex-wrap gap-2">@for (column of columns; track column.id) {<label class="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-bold dark:border-slate-600 dark:bg-slate-800"><input type="checkbox" [checked]="visible(column.id)" [disabled]="onlyVisible(column.id)" (change)="toggleColumn(column.id, $event)" class="accent-primary">{{ column.label }}</label>}<button type="button" (click)="restoreColumns()" class="px-3 py-2 text-xs font-bold text-primary">بازگردانی ستون‌های پیش‌فرض</button></div></div>}
        <div appGridScroll class="max-w-full overflow-x-auto">
          <table class="w-full table-fixed text-sm" [style.--sends-width.px]="gridWidth()"><thead class="bg-background/80 dark:bg-slate-900/60"><tr>@for (column of visibleColumns(); track column.id) {<th [attr.data-grid-column]="column.id" [attr.title]="column.id === 'sms' ? 'درخواست ارسال پیامک' : null" class="px-2 py-3 text-right font-bold text-muted" [style.width]="column.minWidth"><button type="button" (click)="sort(column.id)" class="flex w-full items-center justify-between gap-2"><span>{{ column.label }}</span><span>{{ sortMark(column.id) }}</span></button></th>}<th data-grid-column="__actions" style="width:156px" class="sticky left-0 bg-background/95 px-2 py-3 text-center font-bold text-muted dark:bg-slate-900">عملیات</th></tr><tr>@for (column of visibleColumns(); track column.id) {<th class="px-2 pb-2"><input type="search" [value]="columnSearches()[column.id] || ''" (input)="searchColumn(column.id, value($event))" [attr.aria-label]="'جستجو در ستون ' + column.label" class="h-9 w-full min-w-0 rounded-lg border border-border bg-surface px-2 text-xs text-foreground outline-none focus:border-primary dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"></th>}<th class="sticky left-0 bg-background/95 dark:bg-slate-900"></th></tr></thead>
            <tbody class="divide-y divide-border dark:divide-slate-700">@for (row of tableRows(); track row.id) {<tr class="hover:bg-primary/5">@for (column of visibleColumns(); track column.id) {<td class="px-2 py-3 text-foreground dark:text-slate-200" [attr.dir]="column.ltr ? 'ltr' : null" [class.whitespace-nowrap]="column.ltr || column.id==='amount'">@if (column.id === 'amount') { {{ money(row.amount) }} } @else if ((column.id === 'paid' && row.paid == null) || (column.id === 'sms' && row.smsRequested == null)) { — } @else if (column.id === 'paid') {<span [class]="row.paid ? badge('success') : badge('danger')">{{ row.paid ? 'بله' : 'خیر' }}</span>} @else if (column.id === 'sms') {<span [class]="badge(row.smsRequested ? 'success' : 'danger')">{{ row.smsRequested ? 'بله' : 'خیر' }}</span>} @else { {{ cell(column, row) }} } @if (column.id==='title' && row.removed===true) {<span class="ms-2 text-muted text-xs">غیرفعال</span>}</td>}<td class="sticky left-0 bg-surface px-2 py-3 text-center dark:bg-slate-800"><div class="flex justify-center gap-1"><button type="button" disabled class="op text-primary" title="جزئیات رسید"><ui-icon name="eye" [size]="16"></ui-icon></button><button type="button" disabled class="op text-primary" title="دانلود فایل"><ui-icon name="download" [size]="16"></ui-icon></button>@if (row.paid === false) {<button type="button" disabled class="op text-success" title="تأیید پرداخت"><ui-icon name="credit-card" [size]="16"></ui-icon></button><button type="button" disabled class="op text-danger" title="حذف"><ui-icon name="trash-2" [size]="16"></ui-icon></button>} @else if (row.paid === true && row.removed != null) {<button type="button" disabled [class]="row.removed === false ? 'op text-warning' : 'op text-success'" [title]="row.removed === false ? 'غیرفعال کردن' : 'فعال کردن'"><ui-icon [name]="row.removed === false ? 'lock' : 'check-circle'" [size]="16"></ui-icon></button>}</div></td></tr>} @if (loading() || error()) {
              <tr><td [attr.colspan]="visibleColumns().length + 1" class="px-4 py-10 text-center">
                @if (loading()) { <app-content-skeleton shape="table" label="در حال دریافت ارسال‌ها…" /> }
                @else { <span role="alert">{{ error() }}</span> <button type="button" class="toolbar-button" (click)="retry()">تلاش دوباره</button> }
              </td></tr>
            } @else if (!tableRows().length) {<tr><td [attr.colspan]="visibleColumns().length + 1" class="px-4 py-10 text-center font-semibold text-muted">رکوردی مطابق فیلترها پیدا نشد.</td></tr>}</tbody>
          </table>
        </div>
        @if (!loading() && !error() && total() > pageSize) {
          <div class="flex flex-wrap items-center justify-center gap-3 p-3">
            <button type="button" class="toolbar-button" [disabled]="page() === 1" (click)="goTo(page()-1)">قبلی</button>
            <span>صفحه {{ number(page()) }} از {{ number(pageCount()) }}</span>
            <button type="button" class="toolbar-button" [disabled]="page() >= pageCount()" (click)="goTo(page()+1)">بعدی</button>
          </div>
        }
      </section>
    </div>
  `,
  styles: [`
    table { min-width: var(--sends-width); }
    td { overflow-wrap: anywhere; }
    th > button { white-space: nowrap; }
    .field-label{display:block;margin-bottom:.375rem;font-size:.875rem;font-weight:700;color:rgb(var(--color-foreground))}.field-input{width:100%;height:2.75rem;border:1px solid rgb(var(--color-border));border-radius:.75rem;padding-inline:.75rem;color:rgb(var(--color-foreground));background:rgb(var(--color-background));outline:none}.field-input:focus{border-color:rgb(var(--color-primary));box-shadow:0 0 0 2px rgb(var(--color-primary)/.15)}.toolbar-button{display:inline-flex;min-height:2.5rem;align-items:center;gap:.4rem;border:1px solid rgb(var(--color-border));border-radius:.75rem;padding-inline:.75rem;font-size:.75rem;font-weight:700}.op{display:inline-flex;height:2rem;width:2rem;align-items:center;justify-content:center;border:1px solid currentColor;border-radius:.5rem}
  `]
})
export class InternalSendsComponent {

  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private exportRequest?: Subscription;
  private optionsRequest?: Subscription;
  private readonly preferences = inject(InternalListPreferencesService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly permissions = inject(Fish24PermissionService);
  readonly canExport = computed(() => this.permissions.canExport(null, [1006]));
  private readonly restored = this.preferences.loadFilters(LIST_ID, FILTER_DEFAULTS, validateFilters);
  readonly columns = COLUMNS;
  readonly defaultColumns = this.columns.map(column => column.id);
  readonly selectedColumns = signal<readonly string[]>(this.preferences.load(LIST_ID, this.defaultColumns, this.defaultColumns));
  readonly visibleColumns = computed(() => this.columns.filter(column => this.selectedColumns().includes(column.id)));
  readonly gridWidth = computed(() => 156 + this.visibleColumns().reduce(
    (total, column) => total + Number.parseInt(column.minWidth ?? '0', 10), 0));
  readonly columnSearches = signal<InternalListColumnSearches>({});
  readonly tableSort = signal<InternalListSort>({ columnId: null, direction: null });
  readonly columnChooserOpen = signal(false);
  readonly filterError = signal('');
  draft: SendFilters = { ...this.restored };
  readonly applied = signal<SendFilters>(this.restored);

  readonly employers = signal<EmployerOption[]>([]);
  readonly optionsReady = signal(false);
  readonly loading = signal(true);
  readonly exporting = signal(false);
  readonly error = signal('');
  readonly tableRows = signal<SendRow[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = LIST_PAGE_SIZE;
  readonly pageCount = computed(() => Math.ceil(this.total() / this.pageSize));

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      if (!this.optionsReady()) return;
      this.acceptNavigation(params);
    });
    this.loadOptions();
  }

  private loadOptions(): void {
    this.optionsRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.optionsRequest = this.http.get<{ items: EmployerOption[] }>(API + '/employers')
      .pipe(timeout(15000), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.employers.set(result.items);
          this.optionsReady.set(true);
          this.acceptNavigation(this.route.snapshot.queryParamMap);
          if (!this.request && !this.error()) this.load();
        },
        error: () => {
          this.loading.set(false);
          this.error.set('دریافت فهرست کارفرماها انجام نشد.');
        }
      });
  }

  private acceptNavigation(params: ParamMap): void {
    const request = readEmployerNavigation(params, this.employers().map(employer => employer.id));
    if (request.kind === 'absent') return;
    this.columnSearches.set({});
    this.tableSort.set({ columnId: null, direction: null });
    this.filterError.set('');
    if (request.kind === 'valid') {
      const reset = resetForEmployerNavigation(FILTER_DEFAULTS, request.employerId);
      this.draft = { ...reset.filters };
      this.applied.set(reset.filters);
      this.preferences.saveFilters(LIST_ID, reset.filters);
    } else {
      this.draft = { ...FILTER_DEFAULTS };
      this.applied.set({ ...FILTER_DEFAULTS, employerId: '__invalid_employer__' });
    }
    this.load();
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [EMPLOYER_ACTION_ID_PARAM]: null, [EMPLOYER_ACTION_SOURCE_PARAM]: null },
      queryParamsHandling: 'merge', replaceUrl: true
    });
  }

  private mainParams(): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(this.applied())) {
      if (value && !(key === 'employerId' && value === 'all')) params = params.set(key, value);
    }
    return params;
  }

  private load(page = 1, debounce = false): void {
    this.request?.unsubscribe();
    this.exportRequest?.unsubscribe();
    this.error.set('');
    this.page.set(page);
    this.total.set(0);
    this.tableRows.set([]);
    if (!this.optionsReady()) return;
    const employer = this.applied().employerId;
    if (employer !== 'all' && !this.employers().some(option => option.id === employer)) {
      this.loading.set(false);
      this.error.set('کارفرمای این فهرست در دسترس نیست. هیچ رکوردی نمایش داده نمی‌شود.');
      return;
    }
    this.loading.set(true);
    let params = this.mainParams().set('page', page).set('pageSize', this.pageSize);
    for (const column of this.visibleColumns()) {
      const value = this.columnSearches()[column.id]?.trim();
      if (value) params = params.set('header_' + column.id, value);
    }
    const sort = this.tableSort();
    if (sort.columnId && sort.direction && this.visible(sort.columnId)) {
      params = params.set('sort', sort.columnId).set('direction', sort.direction);
    }
    const work = this.http.get<SendPage>(API, { params });
    this.request = (debounce ? timer(250).pipe(switchMap(() => work)) : work)
      .pipe(timeout(25000), takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({
        next: result => {
          this.tableRows.set(result.items);
          this.total.set(result.total);
        },
        error: failure => {
          const code = failure.error?.error?.code;
          this.error.set(code === 'TABLE_LIMIT' ? 'برای جستجو یا مرتب‌سازی، فیلتر اصلی را محدودتر کنید.'
            : code === 'SORT_UNAVAILABLE' ? 'مرتب‌سازی یا جستجوی ستون‌ها در دسترس نیست.'
            : failure.status === 403 ? 'مجوز مشاهدهٔ ارسال‌ها را ندارید.'
            : failure.status === 422 ? 'فیلترهای فهرست معتبر نیستند.' : 'دریافت فهرست ارسال‌ها انجام نشد.');
        }
      });
  }

  retry(): void {
    if (this.optionsReady()) this.load(this.page());
    else this.loadOptions();
  }

  goTo(page: number): void {
    if (page >= 1 && page <= this.pageCount() && page !== this.page()) this.load(page);
  }

  applyFilters(event: Event): void {
    event.preventDefault();
    const normalized = validateFilters(this.draft);
    if (!normalized) {
      this.filterError.set('شناسه، موبایل یا بازهٔ تاریخ معتبر نیست.');
      return;
    }
    this.filterError.set('');
    this.draft = { ...normalized };
    this.applied.set(normalized);
    this.preferences.saveFilters(LIST_ID, normalized);
    this.load();
  }

  showAll(): void {
    this.draft = { ...FILTER_DEFAULTS };
    this.applied.set(FILTER_DEFAULTS);
    this.filterError.set('');
    this.preferences.resetFilters(LIST_ID);
    this.load();
  }
  visible(id: string): boolean { return this.selectedColumns().includes(id); }
  onlyVisible(id: string): boolean { return this.visible(id) && this.selectedColumns().length === 1; }

  toggleColumn(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const next = checked ? [...this.selectedColumns(), id] : this.selectedColumns().filter(item => item !== id);
    if (!next.length) return;
    this.selectedColumns.set(this.preferences.save(LIST_ID, next, this.defaultColumns));
    if (!checked) {
      this.columnSearches.update(searches => ({ ...searches, [id]: '' }));
      if (this.tableSort().columnId === id) this.tableSort.set({ columnId: null, direction: null });
    }
    this.load();
  }

  restoreColumns(): void {
    this.selectedColumns.set(this.preferences.reset(LIST_ID, this.defaultColumns, this.defaultColumns));
    this.columnSearches.set({});
    this.tableSort.set({ columnId: null, direction: null });
    this.load();
  }

  searchColumn(id: string, query: string): void {
    this.columnSearches.update(searches => ({ ...searches, [id]: query }));
    this.load(1, true);
  }

  sort(id: string): void {
    this.tableSort.update(sort => nextInternalListSort(sort, id));
    this.load();
  }
  sortMark(id: string): string { const sort = this.tableSort(); return sort.columnId !== id ? '↕' : sort.direction === 'asc' ? '↑' : '↓'; }
  value(event: Event): string { return (event.target as HTMLInputElement).value; }
  cell(column: InternalListColumn<SendRow>, row: SendRow): string { return String(column.value(row) ?? '—'); }
  number(value: number): string { return new Intl.NumberFormat('fa-IR').format(value); }
  badge(tone: 'success' | 'danger'): string { return `inline-flex rounded-full px-2 py-1 text-xs font-bold ${tone === 'success' ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger'}`; }

  money(value: number | null): string {
    if (value == null) return '—';
    return `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 20 }).format(value)} ریال`;
  }

  exportRows(): void {
    if (!this.canExport() || this.loading() || this.error() || this.exporting()) return;
    const columns = this.visibleColumns().map(column => column.id).join(',');
    if (!columns) return;
    this.exporting.set(true);
    this.exportRequest = this.http.get(API + '/export', {
      params: this.mainParams().set('columns', columns), responseType: 'blob'
    }).pipe(timeout(30000), takeUntilDestroyed(this.destroyRef), finalize(() => this.exporting.set(false)))
      .subscribe({
        next: blob => {
          if (!this.canExport() || columns !== this.visibleColumns().map(column => column.id).join(',')) return;
          if (!blob.size || blob.type !== 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
            this.toast.show('فایل Excel معتبر نیست.', 'error');
            return;
          }
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = 'fish24-sends.xlsx';
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        error: failure => this.toast.show(failure.status === 422
          ? 'برای خروجی Excel، فیلتر اصلی را محدودتر کنید.' : 'دریافت فایل Excel انجام نشد.', 'error')
      });
  }
}
