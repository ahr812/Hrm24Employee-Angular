import { ListTotalComponent } from '../../../../shared/ui/data-list/list-total.component';
import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { GridScrollDirective } from '../../../../shared/ui/data-list/grid-scroll.directive';
import { LIST_PAGE_SIZE } from '../../../../shared/ui/data-list/list-pagination';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { finalize, Subscription, timeout, timer, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { normalizeFish24Digits, normalizeJalaliDate } from '../../../../core/fish24/financial/fish24-financial-preview.service';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { InternalListColumn, InternalListColumnSearches, InternalListSort, nextInternalListSort } from '../../../../shared/ui/data-list/internal-list.model';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { Fish24PermissionService } from '../../../../core/fish24/permissions/fish24-permission.service';


const API = '/api/internal/invoices';

interface InvoiceRow {
  sourceIdentity: string;
  number: string;
  date: string | null;
  mobile: string | null;
  name: string | null;
  company: string | null;
  type: string | null;
  title: string | null;
  amount: string;
  numberAmbiguous: boolean;
}

interface InvoicePage {
  items: InvoiceRow[];
  total: number;
  page: number;
  pageSize: number;
  summary: { amount: string };
}

function normalizedFormalNumber(value: string): string | null {
  const digits = normalizeFish24Digits(value).trim();
  return /^\d{1,32}$/.test(digits) && BigInt(digits) > 0n && BigInt(digits) <= 2147483647n ? digits : null;
}

type UserTypeFilter = 'all' | 'حقیقی' | 'حقوقی';
interface InvoiceFilters { readonly mobile: string; readonly fromDate: string; readonly toDate: string; readonly fromNumber: string; readonly toNumber: string; readonly userType: UserTypeFilter; }

const LIST_ID = 'internal-formal-invoices';
const FILTER_DEFAULTS: InvoiceFilters = { mobile: '', fromDate: '', toDate: '', fromNumber: '', toNumber: '', userType: 'all' };
const COLUMNS: readonly InternalListColumn<InvoiceRow>[] = [
  { id: 'number', label: 'ملخی', value: row => row.number, minWidth: '100px', ltr: true },
  { id: 'date', label: 'تاریخ', value: row => row.date, minWidth: '120px', ltr: true },
  { id: 'mobile', label: 'موبایل', value: row => row.mobile, minWidth: '132px', ltr: true },
  { id: 'name', label: 'نام', value: row => row.name, minWidth: '150px' },
  { id: 'company', label: 'نام شرکت', value: row => row.company, minWidth: '170px' },
  { id: 'type', label: 'نوع', value: row => row.type, minWidth: '94px' },
  { id: 'title', label: 'عنوان', value: row => row.title, minWidth: '224px' },
  { id: 'amount', label: 'مبلغ', value: row => row.amount, exportValue: row => row.amount, minWidth: '230px' }
];

function validateStoredFilters(value: unknown): InvoiceFilters | null {
  if (typeof value !== 'object' || value === null) return null;
  const item = value as Partial<InvoiceFilters>;
  const date = (candidate: unknown) => typeof candidate === 'string' && candidate ? normalizeJalaliDate(candidate) ?? '' : '';
  const number = (candidate: unknown) => typeof candidate === 'string' && candidate ? normalizedFormalNumber(candidate) ?? '' : '';
  return {
    mobile: typeof item.mobile === 'string' ? normalizeFish24Digits(item.mobile).replace(/\D/g, '').slice(0, 11) : '',
    fromDate: date(item.fromDate), toDate: date(item.toDate), fromNumber: number(item.fromNumber), toNumber: number(item.toNumber),
    userType: item.userType === 'حقیقی' || item.userType === 'حقوقی' ? item.userType : 'all'
  };
}

@Component({
  selector: 'app-internal-invoices', standalone: true, imports: [ListTotalComponent, ContentSkeletonComponent, GridScrollDirective, FormsModule, IconComponent],
  template: `
  <div class="mx-auto max-w-[95%] space-y-4 animate-fade-in-up sm:space-y-5" dir="rtl">
    <header class="flex min-w-0 items-center gap-3"><div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10"><ui-icon name="file-text" [size]="25" class="text-primary"></ui-icon></div><div><h1 class="text-2xl font-bold text-primary sm:text-3xl">لیست فاکتورها</h1><p class="text-sm text-muted">فهرست فاکتورهای رسمی شماره‌دار، شامل سوابق سازگار قدیمی</p></div></header>

    <section class="card p-3 sm:p-5" aria-labelledby="invoice-filter-title">
      <div class="mb-3 flex items-center gap-2"><ui-icon name="search" [size]="19" class="text-primary"></ui-icon><h2 id="invoice-filter-title" class="text-lg font-extrabold">جستجو</h2></div>
      <form class="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6" (submit)="applyFilters($event)">
        <div><label class="label">موبایل</label><input [(ngModel)]="draft.mobile" name="mobile" inputmode="numeric" dir="ltr" class="input text-left"></div>
        <div><label class="label" for="invoice-fromDate">از تاریخ</label><input id="invoice-fromDate" [value]="draft.fromDate" (input)="onDateInput('fromDate', $event)" inputmode="numeric" name="fromDate" dir="ltr" placeholder="1405/01/01" class="input text-left"></div>
        <div><label class="label" for="invoice-toDate">تا تاریخ</label><input id="invoice-toDate" [value]="draft.toDate" (input)="onDateInput('toDate', $event)" inputmode="numeric" name="toDate" dir="ltr" placeholder="1405/12/29" class="input text-left"></div>
        <div><label class="label">از شماره ملخی</label><input [(ngModel)]="draft.fromNumber" name="fromNumber" inputmode="numeric" dir="ltr" class="input text-left"></div>
        <div><label class="label">تا شماره ملخی</label><input [(ngModel)]="draft.toNumber" name="toNumber" inputmode="numeric" dir="ltr" class="input text-left"></div>
        <div><label class="label">نوع کاربر</label><select [(ngModel)]="draft.userType" name="userType" class="input"><option value="all">حقیقی و حقوقی</option><option value="حقیقی">حقیقی</option><option value="حقوقی">حقوقی</option></select></div>
        <div class="grid grid-cols-2 gap-2 sm:col-span-2 xl:col-span-3 2xl:col-span-6 2xl:justify-self-end"><button type="submit" class="primary"><ui-icon name="search" [size]="16"></ui-icon>جستجو</button><button type="button" (click)="showAll()" class="secondary">مشاهده همه</button></div>
      </form>
      @if (filterError()) {<p role="alert" class="mt-3 rounded-xl bg-danger/10 p-3 text-sm font-bold text-danger">{{ filterError() }}</p>}
    </section>

    <section aria-label="خلاصه مبلغ فاکتورها">
      <div class="summary text-success"><span>جمع مبلغ فاکتورهای نتایج اصلی</span><strong>{{ summary() ? money(summary()!.amount) : '—' }}</strong></div>
    </section>

    <section class="card overflow-hidden" aria-labelledby="invoice-list-title">
      <div class="flex flex-col gap-3 border-b border-border p-3 dark:border-slate-700 sm:p-5"><div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><h2 id="invoice-list-title" class="text-lg font-extrabold">لیست فاکتورها<app-list-total [total]="loading() || error() ? null : total()" /></h2><div class="flex flex-wrap gap-2"><button type="button" (click)="columnChooserOpen.set(!columnChooserOpen())" class="toolbar"><ui-icon name="sliders" [size]="16"></ui-icon>انتخاب ستون</button>@if(canExport()){<button type="button" (click)="exportRows()" [disabled]="loading() || !!error() || exporting()" class="toolbar text-success"><ui-icon name="download" [size]="16"></ui-icon>Excel</button>}</div></div>@if(canExport()){<div class="flex flex-wrap gap-2" aria-label="خروجی‌های تخصصی فاکتورها"><button type="button" (click)="downloadWorkbook('invoices')" [disabled]="loading() || !!error() || exporting()" class="toolbar text-success"><ui-icon name="download" [size]="16"></ui-icon>خروجی فاکتور</button><button type="button" (click)="downloadWorkbook('vouchers')" [disabled]="loading() || !!error() || exporting()" class="toolbar text-success"><ui-icon name="download" [size]="16"></ui-icon>خروجی سند حسابداری</button><button type="button" (click)="exportCustomers()" [disabled]="loading() || !!error() || exporting()" class="toolbar text-success"><ui-icon name="download" [size]="16"></ui-icon>خروجی تفصیلی مشتریان</button></div>}</div>
      <p class="px-4 pb-2 text-sm text-muted">فاکتور بدون تاریخ صدور در فیلتر تاریخ لحاظ نمی‌شود. اگر نتایج اصلی چنین فاکتوری داشته باشند، فایل فاکتور و سند حسابداری ساخته نمی‌شود. چاپ فقط برای فاکتورهای دارای تاریخ صدور در دسترس است. حذف و پیامک فعلاً در دسترس نیستند.</p>
      @if (columnChooserOpen()) {<div class="border-b border-border bg-background/60 p-3 dark:border-slate-700 dark:bg-slate-900/30"><div class="flex flex-wrap gap-2">@for (column of columns; track column.id) {<label class="column-choice"><input type="checkbox" [checked]="visible(column.id)" [disabled]="onlyVisible(column.id)" (change)="toggleColumn(column.id, $event)" class="accent-primary">{{ column.label }}</label>}<button type="button" (click)="restoreColumns()" class="px-3 py-2 text-xs font-bold text-primary">بازگردانی ستون‌های پیش‌فرض</button></div></div>}
      <div appGridScroll class="max-h-[58vh] max-w-full overflow-auto"><table class="w-full table-fixed text-sm" [style.--invoice-width.px]="gridWidth()"><thead class="sticky top-0 z-20 bg-background/95 dark:bg-slate-900/95"><tr>@for (column of visibleColumns(); track column.id) {<th [attr.data-grid-column]="column.id" class="px-2 py-3 text-right font-bold text-muted" [style.width]="column.minWidth"><button type="button" (click)="sort(column.id)" class="flex w-full items-center justify-between gap-2"><span>{{ column.label }}</span><span>{{ sortMark(column.id) }}</span></button></th>}<th data-grid-column="__actions" style="width:132px" class="sticky left-0 bg-background/95 px-2 py-3 text-center font-bold text-muted dark:bg-slate-900/95">عملیات</th></tr><tr>@for (column of visibleColumns(); track column.id) {<th class="px-2 pb-2"><input type="search" [value]="columnSearches()[column.id] || ''" (input)="searchColumn(column.id, value($event))" [attr.aria-label]="'جستجو در ستون ' + column.label" class="h-9 w-full min-w-0 rounded-lg border border-border bg-surface px-2 text-xs outline-none focus:border-primary dark:border-slate-600 dark:bg-slate-800"></th>}<th class="sticky left-0 bg-background/95 dark:bg-slate-900/95"></th></tr></thead>
        <tbody class="divide-y divide-border dark:divide-slate-700">@for (row of pageRows(); track row.sourceIdentity) {<tr class="hover:bg-primary/5">@for (column of visibleColumns(); track column.id) {<td class="px-2 py-3" [attr.dir]="column.ltr ? 'ltr' : null" [class.whitespace-nowrap]="column.ltr">@if (column.id === 'amount') { {{ money(row.amount) }} } @else { {{ cell(column, row) }} }</td>}<td class="sticky left-0 bg-surface px-2 py-3 dark:bg-slate-800"><div class="flex justify-center gap-1"><button class="op text-primary" type="button" [title]="canPrint(row) ? 'مشاهده و چاپ فاکتور' : 'تاریخ صدور فاکتور در دسترس نیست'" [disabled]="!canPrint(row)" (click)="openPrint(row)"><ui-icon name="eye" [size]="15"></ui-icon></button><button class="op text-primary" type="button" title="ارسال پیامک" disabled><ui-icon name="message-circle" [size]="15"></ui-icon></button></div></td></tr>} @if (loading() || error()) {
          <tr><td [attr.colspan]="visibleColumns().length + 1" class="px-4 py-10 text-center">
            @if (loading()) { <app-content-skeleton shape="table" label="در حال دریافت فاکتورها…" /> }
            @else { <span role="alert">{{ error() }}</span> <button type="button" class="toolbar" (click)="load(page())">تلاش دوباره</button> }
          </td></tr>
        } @else if (!pageRows().length) {<tr><td [attr.colspan]="visibleColumns().length + 1" class="px-4 py-10 text-center font-semibold text-muted">رکوردی مطابق فیلترها پیدا نشد.</td></tr>}</tbody></table></div>
      <div class="flex items-center justify-between gap-3 border-t border-border p-3 text-sm dark:border-slate-700"><span>صفحه {{ number(page()) }} از {{ number(pageCount()) }}</span><div class="flex gap-2"><button class="secondary" type="button" [disabled]="loading() || page() <= 1" (click)="goTo(page() - 1)">قبلی</button><button class="secondary" type="button" [disabled]="loading() || page() >= pageCount()" (click)="goTo(page() + 1)">بعدی</button></div></div>
    </section>
  </div>`,
  styles: [`
    table { min-width: var(--invoice-width); }
    td { overflow-wrap: anywhere; }
    th > button { white-space: nowrap; }
    .card{border:1px solid rgb(var(--color-border));border-radius:1rem;background:rgb(var(--color-surface));color:rgb(var(--color-foreground));box-shadow:0 1px 3px rgb(15 23 42/.08)}.label{display:block;margin-bottom:.375rem;font-size:.8rem;font-weight:700}.input{width:100%;min-height:2.75rem;border:1px solid rgb(var(--color-border));border-radius:.75rem;padding-inline:.75rem;color:rgb(var(--color-foreground));background:rgb(var(--color-background));outline:none}.input:focus{border-color:rgb(var(--color-primary));box-shadow:0 0 0 2px rgb(var(--color-primary)/.15)}.primary,.secondary,.danger,.toolbar{display:inline-flex;min-height:2.5rem;align-items:center;justify-content:center;gap:.4rem;border-radius:.75rem;padding-inline:.85rem;font-size:.8rem;font-weight:700}.primary{background:rgb(var(--color-primary));color:white}.danger{background:rgb(var(--color-danger));color:white}.secondary,.toolbar{border:1px solid rgb(var(--color-border))}.secondary:disabled{opacity:.45}.summary{display:flex;min-height:6.5rem;flex-direction:column;justify-content:center;border:1px solid rgb(var(--color-border));border-radius:1rem;padding:1rem;background:rgb(var(--color-surface));box-shadow:0 1px 3px rgb(15 23 42/.08)}.summary span{font-size:.8rem;font-weight:700}.summary strong{margin-top:.35rem;font-size:1.1rem}.summary small{margin-top:.25rem;color:rgb(var(--color-muted));font-size:.7rem}.column-choice{display:flex;align-items:center;gap:.5rem;border:1px solid rgb(var(--color-border));border-radius:.5rem;padding:.5rem .75rem;font-size:.75rem;font-weight:700;background:rgb(var(--color-surface))}.op{display:inline-flex;height:2rem;width:2rem;align-items:center;justify-content:center;border:1px solid currentColor;border-radius:.5rem}
  `]
})
export class InternalInvoicesComponent {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private exportRequest?: Subscription;

  private readonly preferences = inject(InternalListPreferencesService);
  private readonly toast = inject(ToastService);
  private readonly permissions = inject(Fish24PermissionService);
  readonly canExport = computed(() => this.permissions.canExport(null, [1029]));
  private readonly restored = this.preferences.loadFilters(LIST_ID, FILTER_DEFAULTS, validateStoredFilters);
  readonly columns = COLUMNS; readonly defaultColumns = COLUMNS.map(column => column.id);
  readonly selectedColumns = signal<readonly string[]>(this.preferences.load(LIST_ID, this.defaultColumns, this.defaultColumns));
  readonly visibleColumns = computed(() => this.columns.filter(column => this.selectedColumns().includes(column.id)));
  readonly gridWidth = computed(() => 132 + this.visibleColumns().reduce(
    (total, column) => total + Number.parseInt(column.minWidth ?? '0', 10), 0));
  readonly columnSearches = signal<InternalListColumnSearches>({}); readonly tableSort = signal<InternalListSort>({ columnId: null, direction: null }); readonly columnChooserOpen = signal(false);
  draft: InvoiceFilters = { ...this.restored }; readonly applied = signal<InvoiceFilters>(this.restored); readonly filterError = signal(''); readonly page = signal(1); readonly pageSize = LIST_PAGE_SIZE;
  readonly loading = signal(true);
  readonly exporting = signal(false);
  readonly error = signal('');
  readonly pageRows = signal<InvoiceRow[]>([]);
  readonly total = signal(0);
  readonly summary = signal<{ amount: string } | null>(null);

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));


  constructor() {
    this.load();
  }

  private mainParams(): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(this.applied())) {
      if (value && value !== 'all') params = params.set(key, value);
    }
    return params;
  }

  load(page = 1, debounce = false): void {
    this.request?.unsubscribe();
    this.exportRequest?.unsubscribe();
    this.error.set('');
    this.page.set(page);
    this.total.set(0);
    this.summary.set(null);
    this.pageRows.set([]);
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
    const work = this.http.get<InvoicePage>(API, { params });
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
          this.error.set(code === 'INVOICE_LIMIT' ? 'برای جستجو یا مرتب‌سازی، فیلتر اصلی را محدودتر کنید.'
            : code === 'SORT_UNAVAILABLE' ? 'مرتب‌سازی یا جستجوی ستون‌ها در دسترس نیست.'
            : failure.status === 403 ? 'مجوز مشاهدهٔ فاکتورها را ندارید.'
            : failure.status === 422 ? 'فیلترهای فهرست معتبر نیستند.' : 'دریافت فهرست فاکتورها انجام نشد.');
        }
      });
  }

  goTo(page: number): void {
    if (page >= 1 && page <= this.pageCount() && page !== this.page()) this.load(page);
  }


  onDateInput(field: 'fromDate' | 'toDate', event: Event): void {
    const input = event.target as HTMLInputElement;
    const raw = normalizeFish24Digits(input.value);
    const caret = input.selectionStart ?? raw.length;
    const deleting = (event as InputEvent).inputType?.startsWith('delete');
    const format = (text: string): string => {
      if (deleting) {
        // Keep the remaining separators while deleting, including a backspace over a slash.
        return text.replace(/[^\d/]/g, '').replace(/^\/+/, '').replace(/\/{2,}/g, '/');
      }
      const digits = text.replace(/\D/g, '').slice(0, 8);
      return digits.replace(/^(\d{4})(\d{2})?/, (_, year, month) => year + '/' + (month ? month + '/' : ''));
    };
    const value = format(raw);
    const position = Math.min(format(raw.slice(0, caret)).length, value.length);
    input.value = value;
    input.setSelectionRange(position, position);
    this.draft = { ...this.draft, [field]: value };
  }

  applyFilters(event: Event): void {
    event.preventDefault();
    const value = validateStoredFilters(this.draft);
    if (!value || (this.draft.fromDate && !value.fromDate) || (this.draft.toDate && !value.toDate)
        || (this.draft.fromNumber && !value.fromNumber) || (this.draft.toNumber && !value.toNumber)
        || !/^\d{0,11}$/.test(normalizeFish24Digits(this.draft.mobile))
        || (value.fromDate && value.toDate && value.fromDate > value.toDate)
        || (value.fromNumber && value.toNumber && BigInt(value.fromNumber) > BigInt(value.toNumber))) {
      this.filterError.set('موبایل، تاریخ یا بازهٔ شماره ملخی معتبر نیست.');
      return;
    }
    this.filterError.set('');
    this.draft = { ...value };
    this.applied.set(value);
    this.preferences.saveFilters(LIST_ID, value);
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
  cell(column: InternalListColumn<InvoiceRow>, row: InvoiceRow): string { const value = column.value(row); return value === null || value === undefined || value === '' ? 'ناموجود' : String(value); }

  money(value: string): string {
    const [whole, fraction] = value.split('.');
    const integer = new Intl.NumberFormat('fa-IR').format(BigInt(whole));
    const decimal = fraction?.replace(/0+$/, '') ?? '';
    const digits = decimal.replace(/[0-9]/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);
    return integer + (digits ? '٫' + digits : '') + ' ریال';
  }

  number(value: number): string {
    return new Intl.NumberFormat('fa-IR').format(value);
  }

  canPrint(row: InvoiceRow): boolean {
    return !!row.date && /^issued-[1-9][0-9]{0,9}$/.test(row.sourceIdentity);
  }

  openPrint(row: InvoiceRow): void {
    if (this.canPrint(row)) {
      window.open('/fish24/internal/invoices/' + row.sourceIdentity + '/print', '_blank', 'noopener,noreferrer');
    }
  }

  exportRows(): void {
    const columns = this.visibleColumns().map(column => column.id).join(',');
    if (!columns) return;
    this.downloadWorkbook('ordinary', columns);
  }

  exportCustomers(): void {
    this.downloadWorkbook('customers');
  }

  downloadWorkbook(template: 'ordinary' | 'customers' | 'invoices' | 'vouchers', columns?: string): void {
    if (!this.canExport() || this.loading() || this.error() || this.exporting()) return;
    const main = this.mainParams();
    const params = columns ? main.set('columns', columns) : main;
    this.exporting.set(true);
    const files = {
      ordinary: 'fish24-formal-invoices.xlsx', customers: 'fish24-customer-details.xlsx',
      invoices: 'fish24-invoice-export.xlsx', vouchers: 'fish24-accounting-vouchers.xlsx'
    };
    const path = template === 'ordinary' ? '/export' : '/export/' + template;
    this.exportRequest = this.http.get(API + path, {
      params, responseType: 'blob'
    }).pipe(timeout(30000), takeUntilDestroyed(this.destroyRef), finalize(() => this.exporting.set(false)))
      .subscribe({
        next: blob => {
          if (!this.canExport() || main.toString() !== this.mainParams().toString()) return;
          if (columns && columns !== this.visibleColumns().map(column => column.id).join(',')) return;
          if (!blob.size || blob.type !== 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
            this.toast.show('فایل Excel معتبر نیست.', 'error');
            return;
          }
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = files[template];
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        error: failure => {
          if (failure.status !== 422) {
            this.toast.show('دریافت فایل Excel انجام نشد.', 'error');
          } else if (template === 'ordinary') {
            this.toast.show('برای خروجی Excel، فیلتر اصلی را محدودتر کنید.', 'error');
          } else if (template === 'customers') {
            this.toast.show('مشخصات مشتری ناقص یا تکراری است یا تعداد فاکتورها بیش از حد مجاز است. فیلتر اصلی را محدود کنید.', 'error');
          } else {
            void this.accountingError(failure.error);
          }
        }
      });
  }

  private async accountingError(body: unknown): Promise<void> {
    const messages: Record<string, string> = {
      ISSUE_DATE_REQUIRED: 'تاریخ صدور حداقل یک فاکتور مشخص نیست. کل فایل متوقف شد. بازهٔ تاریخ صدور را مشخص کنید.',
      ACCOUNTING_SETTINGS: 'تنظیمات حسابداری ناقص، تکراری یا با قالب خروجی ناسازگار است.',
      ACCOUNTING_TRACE: 'شماره پیگیری یکی از فاکتورها برای ستون عددی معتبر نیست.',
      ACCOUNTING_AMOUNT: 'مبلغ یکی از فاکتورها معتبر نیست یا با دقت لازم در Excel ثبت نمی‌شود.',
      CUSTOMER_PROFILE_REQUIRED: 'مشخصات مشتری برای خروجی حسابداری کامل نیست.',
      INVOICE_LIMIT: 'برای خروجی Excel، فیلتر اصلی را محدودتر کنید.'
    };
    let message = 'فایل حسابداری ساخته نشد. فیلترها و اطلاعات فاکتور را بررسی کنید.';
    if (body instanceof Blob && body.size <= 4096) {
      try {
        const code = JSON.parse(await body.text()).error?.code;
        if (typeof code === 'string' && Object.hasOwn(messages, code)) message = messages[code];
      } catch {
        // Keep the generic message for malformed responses.
      }
    }
    this.toast.show(message, 'error');
  }
}
