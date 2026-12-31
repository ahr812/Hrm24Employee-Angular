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


const API = '/api/internal/transactions';

type Fish24TransactionDirection = 'debit' | 'credit';
interface TransactionRow {
  id: string;
  employerId: string;
  invoice: string | null;
  mobile: string;
  name: string | null;
  company: string | null;
  createdAt: string | null;
  description: string;
  workplace: string | null;
  tracking: string | null;
  userType: string | null;
  status: 'success' | 'failed';
  direction: Fish24TransactionDirection | null;
  debit: string | null;
  credit: string | null;
  origin: null;
  invoiceAmbiguous: boolean;
}

interface Summary { debit: string; credit: string; balance: string; }
interface TransactionPage {
  items: TransactionRow[];
  total: number;
  page: number;
  pageSize: number;
  summary: Summary;
}
interface EmployerOption { id: string; name: string | null; }

type StatusFilter = 'all' | 'success' | 'failed';
type DirectionFilter = 'all' | Fish24TransactionDirection;
type InvoiceFilter = 'all' | 'with' | 'without';
interface TransactionFilters {
  employerId: string;
  name: string;
  mobile: string;
  company: string;
  amount: string;
  trackingCode: string;
  status: StatusFilter;
  fromTimestamp: string;
  toTimestamp: string;
  direction: DirectionFilter;
  exactDebit: string;
  exactCredit: string;
  invoice: InvoiceFilter;
}

const LIST_ID = 'internal-transactions';
const FILTER_DEFAULTS: TransactionFilters = { employerId: 'all', name: '', mobile: '', company: '', amount: '', trackingCode: '', status: 'all', fromTimestamp: '', toTimestamp: '', direction: 'all', exactDebit: '', exactCredit: '', invoice: 'all' };
const COLUMNS: readonly InternalListColumn<TransactionRow>[] = [
  { id: 'id', label: 'شناسه', value: row => row.id, minWidth: '95px', ltr: true },
  { id: 'invoice', label: 'ملخی', value: row => row.invoice ?? '', minWidth: '100px', ltr: true },
  { id: 'mobile', label: 'موبایل', value: row => row.mobile, minWidth: '132px', ltr: true },
  { id: 'name', label: 'نام', value: row => row.name, minWidth: '150px' },
  { id: 'company', label: 'نام شرکت', value: row => row.company, minWidth: '166px' },
  { id: 'createdAt', label: 'تاریخ‌و‌ساعت', value: row => row.createdAt, minWidth: '160px', ltr: true },
  { id: 'description', label: 'شرح تراکنش', value: row => row.description, minWidth: '254px' },
  { id: 'workplace', label: 'نام‌کارگاه', value: row => row.workplace, minWidth: '154px' },
  { id: 'tracking', label: 'کدپیگیری', value: row => row.tracking, minWidth: '160px', ltr: true },
  { id: 'userType', label: 'نوع', value: row => row.userType, minWidth: '90px' },
  { id: 'status', label: 'وضعیت', value: row => row.status === 'success' ? 'موفق' : 'ناموفق', minWidth: '96px' },
  { id: 'debit', label: 'مبلغ/بدهکار', value: row => row.debit, exportValue: row => row.debit, minWidth: '216px' },
  { id: 'credit', label: 'مبلغ/بستانکار', value: row => row.credit, exportValue: row => row.credit, minWidth: '216px' }
];

function storedAmount(value: unknown): string {
  if (typeof value !== 'string') return '';
  const digits = normalizeFish24Digits(value).trim();
  return /^[0-9]{1,19}$/.test(digits) && BigInt(digits) > 0n && BigInt(digits) <= 9223372036854775807n ? digits : '';
}
function storedTimestamp(value: unknown, endOfDay = false): string {
  if (typeof value !== 'string' || !value) return '';
  const normalized = normalizeFish24Digits(value).trim();
  const match = /^(\d{4}\/\d{1,2}\/\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?$/.exec(normalized);
  const date = match ? normalizeJalaliDate(match[1]) : null;
  if (!date || (match?.[2] && (Number(match[2]) > 23 || Number(match[3]) > 59))) return '';
  return match?.[2] ? `${date} ${match[2].padStart(2, '0')}:${match[3]}` : `${date} ${endOfDay ? '23:59' : '00:00'}`;
}
function validateStoredFilters(value: unknown): TransactionFilters | null {
  if (typeof value !== 'object' || value === null) return null;
  const item = value as Partial<TransactionFilters>;
  const text = (candidate: unknown) => typeof candidate === 'string' ? candidate.trim() : '';
  const status: StatusFilter = item.status === 'success' || item.status === 'failed' ? item.status : 'all';
  const direction: DirectionFilter = item.direction === 'debit' || item.direction === 'credit' ? item.direction : 'all';
  const invoice: InvoiceFilter = item.invoice === 'with' || item.invoice === 'without' ? item.invoice : 'all';
  return { employerId: typeof item.employerId === 'string' ? item.employerId : 'all', name: text(item.name), mobile: normalizeFish24Digits(text(item.mobile)).replace(/\D/g, '').slice(0, 11), company: text(item.company), amount: storedAmount(item.amount), trackingCode: text(item.trackingCode), status, fromTimestamp: storedTimestamp(item.fromTimestamp), toTimestamp: storedTimestamp(item.toTimestamp, true), direction, exactDebit: storedAmount(item.exactDebit), exactCredit: storedAmount(item.exactCredit), invoice };
}

@Component({
  selector: 'app-internal-transactions', standalone: true, imports: [ListTotalComponent, ContentSkeletonComponent, GridScrollDirective, FormsModule, IconComponent],
  template: `
  <div class="mx-auto max-w-[95%] space-y-4 animate-fade-in-up sm:space-y-5" dir="rtl">
    <header class="flex min-w-0 items-center gap-3"><div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10"><ui-icon name="credit-card" [size]="25" class="text-primary"></ui-icon></div><div><h1 class="text-2xl font-bold text-primary sm:text-3xl">لیست تراکنش‌ها</h1><p class="text-sm text-muted">گزارش یکپارچه گردش مالی و تراکنش‌های دستی</p></div></header>

    <section class="card p-3 sm:p-5" aria-labelledby="transaction-filter-title">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-3"><div class="flex items-center gap-2"><ui-icon name="search" [size]="19" class="text-primary"></ui-icon><h2 id="transaction-filter-title" class="text-lg font-extrabold">جستجو</h2></div><button type="button" disabled class="primary"><ui-icon name="plus" [size]="17"></ui-icon>تراکنش دستی</button></div>
      <form class="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6" (submit)="applyFilters($event)">
        <div><label class="label">کارفرما</label><select [(ngModel)]="draft.employerId" name="employerFilter" [disabled]="!optionsReady()" class="input"><option value="all">همه کارفرماها</option>@for (employer of employers(); track employer.id) {<option [value]="employer.id">{{ employer.name || "—" }} ({{ employer.id }})</option>}</select></div>
        <div><label class="label">نام</label><input [(ngModel)]="draft.name" name="name" class="input"></div>
        <div><label class="label">موبایل</label><input [(ngModel)]="draft.mobile" name="mobile" inputmode="numeric" dir="ltr" class="input text-left"></div>
        <div><label class="label">شرکت</label><input [(ngModel)]="draft.company" name="company" class="input"></div>
        <div><label class="label">مبلغ دقیق</label><input [(ngModel)]="draft.amount" name="amount" inputmode="numeric" class="input"></div>
        <div><label class="label">کد پیگیری</label><input [(ngModel)]="draft.trackingCode" name="tracking" dir="ltr" class="input text-left"></div>
        <div><label class="label">وضعیت</label><select [(ngModel)]="draft.status" name="status" class="input"><option value="all">همه</option><option value="success">موفق</option><option value="failed">ناموفق</option></select></div>
        <div><label class="label">از تاریخ و ساعت</label><input [(ngModel)]="draft.fromTimestamp" name="from" dir="ltr" placeholder="1405/06/01 08:00" class="input text-left"></div>
        <div><label class="label">تا تاریخ و ساعت</label><input [(ngModel)]="draft.toTimestamp" name="to" dir="ltr" placeholder="1405/06/30 23:59" class="input text-left"></div>
        <div><label class="label">نوع تراکنش</label><select [(ngModel)]="draft.direction" name="direction" class="input"><option value="all">بدهکار و بستانکار</option><option value="debit">بدهکار</option><option value="credit">بستانکار</option></select></div>
        <div><label class="label">مبلغ دقیق بدهکار</label><input [(ngModel)]="draft.exactDebit" name="debit" inputmode="numeric" class="input"></div>
        <div><label class="label">مبلغ دقیق بستانکار</label><input [(ngModel)]="draft.exactCredit" name="credit" inputmode="numeric" class="input"></div>
        <div><label class="label">فاکتور رسمی</label><select [(ngModel)]="draft.invoice" name="invoice" class="input"><option value="all">همه</option><option value="with">دارای شماره</option><option value="without">بدون شماره</option></select></div>
        <div class="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-3 2xl:col-span-6 2xl:justify-self-end"><button type="submit" class="primary"><ui-icon name="search" [size]="16"></ui-icon>جستجو</button><button type="button" (click)="showAll()" class="secondary">مشاهده همه</button></div>
      </form>
      @if (filterError()) {<p role="alert" class="mt-3 rounded-xl bg-danger/10 p-3 text-sm font-bold text-danger">{{ filterError() }}</p>}
    </section>

    <section class="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="خلاصه مالی نتایج فیلترشده">
      <div class="summary text-danger"><span>جمع بدهکار</span><strong>{{ summary() ? money(summary()!.debit) : '—' }}</strong></div>
      <div class="summary text-success"><span>جمع بستانکار</span><strong>{{ summary() ? money(summary()!.credit) : '—' }}</strong></div>
      <div class="summary text-primary"><span>تراز (بستانکار منهای بدهکار)</span><strong>{{ summary() ? money(summary()!.balance) : '—' }}</strong><small>این عدد مانده مرجع کیف پول نیست.</small></div>
    </section>

    <section class="card overflow-hidden" aria-labelledby="transaction-list-title">
      <div class="flex flex-col gap-3 border-b border-border p-3 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between sm:p-5"><h2 id="transaction-list-title" class="text-lg font-extrabold">لیست تراکنش‌ها<app-list-total [total]="loading() || error() ? null : total()" /></h2><div class="flex flex-wrap gap-2"><button type="button" (click)="columnChooserOpen.set(!columnChooserOpen())" class="toolbar"><ui-icon name="sliders" [size]="16"></ui-icon>انتخاب ستون</button>@if(canExport()){<button type="button" (click)="exportRows()" class="toolbar text-success" [disabled]="loading() || !!error() || exporting()"><ui-icon name="download" [size]="16"></ui-icon>Excel</button>}</div></div>
      <p class="px-4 py-2 text-sm text-muted">خلاصه و Excel بر اساس فیلترهای اصلی هستند. تراکنش دستی، عملیات فاکتور، رسید، دانلود، پیامک و ورود به حساب فعلاً در دسترس نیستند.</p>
      @if (columnChooserOpen()) {<div class="border-b border-border bg-background/60 p-3 dark:border-slate-700 dark:bg-slate-900/30"><div class="flex flex-wrap gap-2">@for (column of columns; track column.id) {<label class="column-choice"><input type="checkbox" [checked]="visible(column.id)" [disabled]="onlyVisible(column.id)" (change)="toggleColumn(column.id, $event)" class="accent-primary">{{ column.label }}</label>}<button type="button" (click)="restoreColumns()" class="px-3 py-2 text-xs font-bold text-primary">بازگردانی ستون‌های پیش‌فرض</button></div></div>}
      <div appGridScroll class="max-h-[58vh] max-w-full overflow-auto">
        <table class="w-full table-fixed text-sm" [style.--transactions-width.px]="gridWidth()"><thead class="sticky top-0 z-20 bg-background/95 dark:bg-slate-900/95"><tr>@for (column of visibleColumns(); track column.id) {<th [attr.data-grid-column]="column.id" [attr.title]="column.id==='invoice' ? 'شماره فاکتور رسمی' : column.id==='tracking' ? 'کد پیگیری ثبت‌شده تراکنش' : null" class="px-2 py-3 text-right font-bold text-muted" [style.width]="column.minWidth"><button type="button" (click)="sort(column.id)" class="flex w-full items-center justify-between gap-2"><span>{{ column.label }}</span><span>{{ sortMark(column.id) }}</span></button></th>}<th data-grid-column="__actions" style="width:156px" class="sticky left-0 bg-background/95 px-2 py-3 text-center font-bold text-muted dark:bg-slate-900/95">عملیات</th></tr><tr>@for (column of visibleColumns(); track column.id) {<th class="px-2 pb-2"><input type="search" [value]="columnSearches()[column.id] || ''" (input)="searchColumn(column.id, value($event))" [attr.aria-label]="'جستجو در ستون ' + column.label" class="h-9 w-full min-w-0 rounded-lg border border-border bg-surface px-2 text-xs outline-none focus:border-primary dark:border-slate-600 dark:bg-slate-800"></th>}<th class="sticky left-0 bg-background/95 dark:bg-slate-900/95"></th></tr></thead>
          <tbody class="divide-y divide-border dark:divide-slate-700">@for (row of pageRows(); track row.id) {<tr class="hover:bg-primary/5">@for (column of visibleColumns(); track column.id) {<td class="px-2 py-3" [attr.dir]="column.ltr ? 'ltr' : null" [class.whitespace-nowrap]="column.id==='createdAt' || column.id==='mobile'">@if (column.id === 'debit' || column.id === 'credit') { {{ column.value(row) === null ? '—' : money(cell(column, row)) }} } @else if (column.id === 'status') {<span [class]="statusClass(row)">{{ row.status === 'success' ? 'موفق' : 'ناموفق' }}</span>} @else { {{ column.id === 'invoice' && row.invoiceAmbiguous ? 'نامشخص' : cell(column, row) || '—' }} }</td>}<td class="sticky left-0 bg-surface px-2 py-3 dark:bg-slate-800"><div class="flex justify-center gap-1">@if (row.invoice) {<button class="op text-primary" type="button" disabled title="مشاهده فاکتور رسمی"><ui-icon name="eye" [size]="15"></ui-icon></button>}
            <button class="op text-primary" type="button" title="ارسال پیامک" disabled><ui-icon name="message-circle" [size]="15"></ui-icon></button>
            <button class="op text-warning" type="button" title="ورود به حساب کاربری" disabled><ui-icon name="log-in" [size]="15"></ui-icon></button></div></td></tr>} @if (loading() || error()) {
            <tr><td [attr.colspan]="visibleColumns().length + 1" class="px-4 py-10 text-center">
              @if (loading()) { <app-content-skeleton shape="table" label="در حال دریافت تراکنش‌ها…" /> }
              @else { <span role="alert">{{ error() }}</span> <button type="button" class="toolbar" (click)="retry()">تلاش دوباره</button> }
            </td></tr>
          } @else if (!pageRows().length) {<tr><td [attr.colspan]="visibleColumns().length + 1" class="px-4 py-10 text-center font-semibold text-muted">رکوردی مطابق فیلترها پیدا نشد.</td></tr>}</tbody>
        </table>
      </div>
      <div class="flex items-center justify-between gap-3 border-t border-border p-3 text-sm dark:border-slate-700"><span>صفحه {{ number(page()) }} از {{ number(pageCount()) }}</span><div class="flex gap-2"><button class="secondary" type="button" [disabled]="loading() || page() <= 1" (click)="goTo(page() - 1)">قبلی</button><button class="secondary" type="button" [disabled]="loading() || page() >= pageCount()" (click)="goTo(page() + 1)">بعدی</button></div></div>
    </section>
  </div>
  `,
  styles: [`
    table { min-width: var(--transactions-width); }
    td { overflow-wrap: anywhere; }
    th > button { white-space: nowrap; }
    .card{border:1px solid rgb(var(--color-border));border-radius:1rem;background:rgb(var(--color-surface));color:rgb(var(--color-foreground));box-shadow:0 1px 3px rgb(15 23 42/.08)}.label{display:block;margin-bottom:.375rem;font-size:.8rem;font-weight:700}.input{width:100%;min-height:2.75rem;border:1px solid rgb(var(--color-border));border-radius:.75rem;padding-inline:.75rem;color:rgb(var(--color-foreground));background:rgb(var(--color-background));outline:none}.input:focus{border-color:rgb(var(--color-primary));box-shadow:0 0 0 2px rgb(var(--color-primary)/.15)}.primary,.secondary,.toolbar{display:inline-flex;min-height:2.5rem;align-items:center;justify-content:center;gap:.4rem;border-radius:.75rem;padding-inline:.85rem;font-size:.8rem;font-weight:700}.primary{background:rgb(var(--color-primary));color:white}.secondary,.toolbar{border:1px solid rgb(var(--color-border))}.primary:disabled,.secondary:disabled{opacity:.45}.summary{display:flex;min-height:6.5rem;flex-direction:column;justify-content:center;border:1px solid rgb(var(--color-border));border-radius:1rem;padding:1rem;background:rgb(var(--color-surface));box-shadow:0 1px 3px rgb(15 23 42/.08)}.summary span{font-size:.8rem;font-weight:700}.summary strong{margin-top:.35rem;font-size:1.1rem}.summary small{margin-top:.25rem;color:rgb(var(--color-muted));font-size:.7rem}.column-choice{display:flex;align-items:center;gap:.5rem;border:1px solid rgb(var(--color-border));border-radius:.5rem;padding:.5rem .75rem;font-size:.75rem;font-weight:700;background:rgb(var(--color-surface))}.op{display:inline-flex;height:2rem;width:2rem;align-items:center;justify-content:center;border:1px solid currentColor;border-radius:.5rem}
  `]
})
export class InternalTransactionsComponent {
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
  readonly canExport = computed(() => this.permissions.canExport(null, [1025]));
  private readonly restored = this.preferences.loadFilters(LIST_ID, FILTER_DEFAULTS, validateStoredFilters);
  readonly columns = COLUMNS; readonly defaultColumns = COLUMNS.map(column => column.id);
  readonly selectedColumns = signal<readonly string[]>(this.preferences.load(LIST_ID, this.defaultColumns, this.defaultColumns));
  readonly visibleColumns = computed(() => this.columns.filter(column => this.selectedColumns().includes(column.id)));
  readonly gridWidth = computed(() => 156 + this.visibleColumns().reduce(
    (total, column) => total + Number.parseInt(column.minWidth ?? '0', 10), 0));
  readonly columnSearches = signal<InternalListColumnSearches>({}); readonly tableSort = signal<InternalListSort>({ columnId: null, direction: null });
  readonly columnChooserOpen = signal(false); readonly filterError = signal(''); readonly applied = signal<TransactionFilters>(this.restored);
  draft: TransactionFilters = { ...this.restored }; readonly page = signal(1); readonly pageSize = LIST_PAGE_SIZE;
  readonly employers = signal<EmployerOption[]>([]);
  readonly optionsReady = signal(false);
  readonly loading = signal(true);
  readonly exporting = signal(false);
  readonly error = signal('');
  readonly pageRows = signal<TransactionRow[]>([]);
  readonly total = signal(0);
  readonly summary = signal<Summary | null>(null);
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));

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
      if (value && value !== 'all') params = params.set(key, value);
    }
    return params;
  }

  private load(page = 1, debounce = false): void {
    this.request?.unsubscribe();
    this.exportRequest?.unsubscribe();
    this.error.set('');
    this.page.set(page);
    this.total.set(0);
    this.summary.set(null);
    this.pageRows.set([]);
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
      params = params.set('sort', sort.columnId).set('sortDirection', sort.direction);
    }
    const work = this.http.get<TransactionPage>(API, { params });
    this.request = (debounce ? timer(250).pipe(switchMap(() => work)) : work)
      .pipe(timeout(25000), takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({
        next: result => {
          this.pageRows.set(result.items);
          this.total.set(result.total);
          this.summary.set(result.summary);
        },
        error: failure => {
          const code = failure.error?.error?.code;
          this.error.set(code === 'TABLE_LIMIT' ? 'برای جستجو یا مرتب‌سازی، فیلتر اصلی را محدودتر کنید.'
            : code === 'SORT_UNAVAILABLE' ? 'مرتب‌سازی یا جستجوی ستون‌ها در دسترس نیست.'
            : failure.status === 403 ? 'مجوز مشاهدهٔ تراکنش‌ها را ندارید.'
            : failure.status === 422 ? 'فیلترهای فهرست معتبر نیستند.' : 'دریافت فهرست تراکنش‌ها انجام نشد.');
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
    const normalized = validateStoredFilters(this.draft);
    if (!normalized || (this.draft.fromTimestamp && !normalized.fromTimestamp)
        || (this.draft.toTimestamp && !normalized.toTimestamp)
        || (normalized.fromTimestamp && normalized.toTimestamp && normalized.fromTimestamp > normalized.toTimestamp)
        || (this.draft.amount && !normalized.amount) || (this.draft.exactDebit && !normalized.exactDebit)
        || (this.draft.exactCredit && !normalized.exactCredit)
        || !/^[0-9]{0,11}$/.test(normalizeFish24Digits(this.draft.mobile).trim())) {
      this.filterError.set('مبلغ، موبایل یا بازهٔ تاریخ و ساعت معتبر نیست.');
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
  statusClass(row: TransactionRow): string {
    return this.badge(row.status === 'success' ? 'success' : 'danger');
  }
  cell(column: InternalListColumn<TransactionRow>, row: TransactionRow): string { return String(column.value(row) ?? ''); }
  number(value: number): string { return new Intl.NumberFormat('fa-IR').format(value); }
  badge(tone: 'success' | 'danger'): string { return `inline-flex rounded-full px-2 py-1 text-xs font-bold ${tone === 'success' ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger'}`; }

  money(value: string): string {
    return `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 20 }).format(BigInt(value))} ریال`;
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
          link.download = 'fish24-transactions.xlsx';
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        error: failure => this.toast.show(failure.status === 422
          ? 'برای خروجی Excel، فیلتر اصلی را محدودتر کنید.' : 'دریافت فایل Excel انجام نشد.', 'error')
      });
  }
}
