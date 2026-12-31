import { ListTotalComponent } from '../../../../shared/ui/data-list/list-total.component';
import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { GridScrollDirective } from '../../../../shared/ui/data-list/grid-scroll.directive';
import { ListPagination, ListPaginationComponent } from '../../../../shared/ui/data-list/list-pagination';
import { accountCsrf } from '../accounts/account-editor.model';
import { EscToCloseDirective } from '../../../../shared/directives/esc-to-close.directive';
import { normalizeFish24Digits, normalizeJalaliDate } from '../../../../core/fish24/financial/fish24-financial-preview.service';
import { validateRialPrice, type DocumentPricingDraft, type DocumentPricingPriceField } from '../../../../core/fish24/financial/fish24-document-pricing-preview.service';
import { HttpClient } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Subscription, timeout } from 'rxjs';
import {
  InternalListColumn,
  InternalListColumnSearches,
  InternalListSort,
  filterByInternalListColumns,
  nextInternalListSort,
  sortInternalListRows
} from '../../../../shared/ui/data-list/internal-list.model';
import { Fish24PermissionService } from '../../../../core/fish24/permissions/fish24-permission.service';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { ToastService } from '../../../../shared/ui/toast/toast.service';

interface PricingInput {
  readonly key: DocumentPricingPriceField;
  readonly label: string;
}

type PricingDetail = {
  id: number;
  version: string;
  isActive: boolean;
  startDate: string;
  endDate: string;
} & Record<DocumentPricingPriceField, number | null>;

interface PricingRow {
  id: number;
  startDate: string | null;
  endDate: string | null;
  page1: number | null;
  page3: number | null;
  page6: number | null;
  page12: number | null;
  sms: number;
  postal: number;
  isActive: boolean;
  isUsed: boolean;
}

const API = '/api/internal/pricing';
const LIST_ID = 'internal-pricing-settings';
const COLUMNS: readonly InternalListColumn<PricingRow>[] = [
  { id: 'id', label: 'شناسه', value: row => row.id, minWidth: '90px', ltr: true },
  { id: 'startDate', label: 'تاریخ شروع', value: row => row.startDate, minWidth: '120px', ltr: true },
  { id: 'endDate', label: 'تاریخ پایان', value: row => row.endDate, minWidth: '120px', ltr: true },
  { id: 'page1', label: 'صفحه ۱ماهه', value: row => row.page1, minWidth: '135px' },
  { id: 'page3', label: 'صفحه ۳ماهه', value: row => row.page3, minWidth: '135px' },
  { id: 'page6', label: 'صفحه ۶ماهه', value: row => row.page6, minWidth: '135px' },
  { id: 'page12', label: 'صفحه ۱ساله', value: row => row.page12, minWidth: '135px' },
  { id: 'sms', label: 'هزینه پیامک', value: row => row.sms, minWidth: '132px' },
  { id: 'postal', label: 'هزینه پست', value: row => row.postal, minWidth: '132px' },
  { id: 'isActive', label: 'وضعیت', value: row => row.isActive ? 'فعال' : 'غیرفعال', minWidth: '98px' }
];

@Component({
  selector: 'app-internal-pricing',
  standalone: true,
  imports: [ListTotalComponent, ContentSkeletonComponent, GridScrollDirective, ListPaginationComponent, EscToCloseDirective, IconComponent],
  template: `
    <div class="mx-auto max-w-[95%] space-y-4 animate-fade-in-up sm:space-y-5" dir="rtl">
      <header class="flex min-w-0 items-center gap-3 sm:gap-4">
        <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 sm:h-14 sm:w-14"><ui-icon name="tag" [size]="28" class="text-primary"></ui-icon></div>
        <div class="min-w-0"><h1 class="text-2xl font-bold text-primary sm:text-3xl">مدیریت قیمت‌گذاری</h1><p class="mt-0.5 text-sm text-muted">تعرفه‌های ریالی خدمات فیش ۲۴</p></div>
      </header>

      <section class="rounded-2xl border border-border bg-surface shadow-sm dark:border-slate-700 dark:bg-slate-800" aria-labelledby="pricing-list-title">
        <div class="flex flex-col gap-3 border-b border-border p-3 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div><h2 id="pricing-list-title" class="text-lg font-extrabold text-foreground dark:text-slate-100">لیست قیمت‌گذاری<app-list-total [total]="loading() || error() ? null : tableRows().length" /></h2><p class="mt-1 text-xs text-muted">مبالغ به ریال هستند؛ مبلغ رسید پس از صدور ثابت می‌ماند.</p></div>
          <div class="flex flex-wrap gap-2"><button type="button" [disabled]="!canManage()" (click)="openCreate()" class="inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white"><ui-icon name="plus" [size]="17"></ui-icon>جدید</button><button type="button" (click)="columnChooserOpen.set(!columnChooserOpen())" class="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm font-bold text-foreground dark:border-slate-600 dark:text-slate-200"><ui-icon name="sliders" [size]="16"></ui-icon>انتخاب ستون</button>@if(canExport()){<button type="button" (click)="exportRows()" [disabled]="loading() || !!error() || exporting()" class="inline-flex min-h-10 items-center gap-2 rounded-xl border border-success/30 px-3 text-sm font-bold text-success"><ui-icon name="download" [size]="16"></ui-icon>Excel</button>}</div>
        </div>

        <p class="px-4 py-2 text-sm text-muted">@if (!commandsEnabled()) { ثبت، ویرایش و تغییر وضعیت تا هماهنگی سامانهٔ قبلی غیرفعال است. } حذف مستقل تعرفه فعلاً در دسترس نیست.</p>
        @if (columnChooserOpen()) {
          <div class="border-b border-border bg-background/60 p-3 dark:border-slate-700 dark:bg-slate-900/30"><div class="flex flex-wrap gap-2">@for (column of columns; track column.id) {<label class="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-bold text-foreground dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"><input type="checkbox" [checked]="isColumnVisible(column.id)" [disabled]="isOnlyVisibleColumn(column.id)" (change)="toggleColumn(column.id, $event)" class="accent-primary">{{ column.label }}</label>}<button type="button" (click)="restoreColumns()" class="rounded-lg px-3 py-2 text-xs font-bold text-primary">بازگردانی ستون‌های پیش‌فرض</button></div></div>
        }

        <div appGridScroll class="max-w-full overflow-x-auto">
          <table class="w-full table-fixed text-sm" [style.min-width.px]="gridWidth()">
            <thead class="bg-background/80 dark:bg-slate-900/60"><tr>@for (column of visibleColumns(); track column.id) {<th [attr.data-grid-column]="column.id" class="px-2 py-3 text-right font-bold text-muted" [style.width]="column.minWidth"><button type="button" (click)="cycleSort(column.id)" class="flex w-full items-center justify-between gap-2 text-right" [attr.aria-label]="'مرتب‌سازی ستون ' + column.label"><span>{{ column.label }}</span><span aria-hidden="true">{{ sortIndicator(column.id) }}</span></button></th>}<th data-grid-column="__actions" class="sticky left-0 w-[132px] bg-background/95 px-2 py-3 text-center font-bold text-muted dark:bg-slate-900">عملیات</th></tr><tr>@for (column of visibleColumns(); track column.id) {<th class="px-2 pb-2"><input type="search" [attr.aria-label]="'جستجو در ستون ' + column.label" [value]="columnSearches()[column.id] || ''" (input)="setColumnSearch(column.id, inputValue($event))" class="h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs text-foreground outline-none focus:border-primary dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"></th>}<th class="sticky left-0 bg-background/95 dark:bg-slate-900"></th></tr></thead>
            <tbody class="divide-y divide-border dark:divide-slate-700">@for (row of pagination.items(); track row.id) {<tr class="hover:bg-primary/5 dark:hover:bg-primary/10">@for (column of visibleColumns(); track column.id) {<td class="px-2 py-3 text-foreground dark:text-slate-200" [style.min-width]="column.minWidth" [attr.dir]="column.ltr ? 'ltr' : null">@if (column.id === 'isActive') {<span [class]="statusClass(row.isActive)">{{ row.isActive ? 'فعال' : 'غیرفعال' }}</span>} @else if (isPriceColumn(column.id)) { {{ formatRial(column, row) }} } @else { {{ displayValue(column, row) }} }</td>}<td class="sticky left-0 bg-surface px-2 py-3 text-center dark:bg-slate-800"><div class="flex justify-center gap-2" [title]="row.isUsed ? 'این تعرفه در رسید استفاده شده است.' : null"><button type="button" [disabled]="busy()" (click)="openEdit(row)" [attr.aria-label]="(canManage() && !row.isUsed ? 'ویرایش تعرفه ' : 'مشاهده تعرفه ') + row.id" class="rounded-lg border border-primary/30 p-2 text-primary hover:bg-primary/10"><ui-icon [name]="canManage() && !row.isUsed ? 'edit' : 'eye'" [size]="16"></ui-icon></button><button type="button" [disabled]="!canManage()" (click)="requestToggle(row)" [attr.aria-label]="(row.isActive ? 'غیرفعال‌سازی ' : 'فعال‌سازی ') + row.id" [class]="row.isActive ? 'rounded-lg border border-warning/30 p-2 text-warning hover:bg-warning/10' : 'rounded-lg border border-success/30 p-2 text-success hover:bg-success/10'"><ui-icon [name]="row.isActive ? 'lock' : 'check-circle'" [size]="16"></ui-icon></button><button type="button" disabled [attr.aria-label]="'حذف تعرفه ' + row.id" class="rounded-lg border border-danger/30 p-2 text-danger hover:bg-danger/10"><ui-icon name="trash-2" [size]="16"></ui-icon></button></div></td></tr>} @if (loading() || error()) {
              <tr><td [attr.colspan]="visibleColumns().length + 1" class="px-4 py-10 text-center">
                @if (loading()) { <app-content-skeleton shape="table" label="در حال دریافت تعرفه‌ها…" /> }
                @else { <span role="alert">{{ error() }}</span> <button type="button" (click)="load()">تلاش دوباره</button> }
              </td></tr>
            } @else if (!tableRows().length) {<tr><td [attr.colspan]="visibleColumns().length + 1" class="px-4 py-10 text-center font-semibold text-muted">{{ allRows().length ? 'رکوردی مطابق فیلترها پیدا نشد.' : 'تعرفه‌ای ثبت نشده است.' }}</td></tr>}</tbody>
          </table>
        </div>
        <app-list-pagination [pagination]="pagination" />
      </section>

      @if (formOpen()) {
        <div appEscToClose (escPressed)="closeForm()" class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm" (click)="closeForm()">
          <section role="dialog" aria-modal="true" aria-labelledby="pricing-form-title" class="my-auto max-h-[calc(100vh-1.5rem)] w-full max-w-4xl overflow-y-auto rounded-2xl border border-border bg-surface shadow-2xl dark:border-slate-700 dark:bg-slate-800" (click)="$event.stopPropagation()">
            <div class="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-surface p-4 dark:border-slate-700 dark:bg-slate-800"><h2 id="pricing-form-title" class="text-lg font-extrabold text-foreground dark:text-slate-100">{{ editingId() === null ? 'ایجاد قیمت‌گذاری' : editable() ? 'ویرایش قیمت‌گذاری' : 'مشاهده قیمت‌گذاری' }}</h2><button type="button" (click)="closeForm()" class="rounded-lg p-2 text-muted" aria-label="بستن"><ui-icon name="x" [size]="19"></ui-icon></button></div>
            <form class="p-4 sm:p-5" (submit)="save($event)">
              @if (!editable()) {
                <p class="mb-4 text-sm text-muted">{{ selected()?.isUsed ? 'این تعرفه در رسید استفاده شده است و قابل ویرایش نیست.' : 'فقط مشاهده؛ ثبت تغییرات تا هماهنگی سامانهٔ قبلی غیرفعال است.' }}</p>
              }
              <fieldset [disabled]="!editable() || saving()">
              <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div><label class="field-label" for="pricing-start">تاریخ شروع</label><input id="pricing-start" inputmode="numeric" dir="ltr" placeholder="1405/01/01" [value]="draft().startDate" (input)="updateDate('startDate', $event)" class="field-input text-left">@if (fieldError('startDate')) {<p class="field-error">{{ fieldError('startDate') }}</p>}</div>
                <div><label class="field-label" for="pricing-end">تاریخ پایان</label><input id="pricing-end" inputmode="numeric" dir="ltr" placeholder="1405/12/29" [value]="draft().endDate" (input)="updateDate('endDate', $event)" class="field-input text-left">@if (fieldError('endDate')) {<p class="field-error">{{ fieldError('endDate') }}</p>}</div>
              </div>
              @for (group of inputGroups; track group.title) {
                <fieldset class="mt-5 rounded-xl border border-border p-3 dark:border-slate-700 sm:p-4"><legend class="px-2 text-sm font-extrabold text-primary">{{ group.title }}</legend><div class="grid grid-cols-1 gap-4 sm:grid-cols-2">@for (input of group.inputs; track input.key) {<div><label class="field-label" [for]="'pricing-' + input.key">{{ input.label }}</label><input [id]="'pricing-' + input.key" inputmode="numeric" dir="ltr" placeholder="—" [value]="draft()[input.key]" (input)="updatePrice(input.key, $event)" class="field-input text-left">@if (fieldError(input.key)) {<p class="field-error">{{ fieldError(input.key) }}</p>}</div>}</div></fieldset>
              }
              <label class="mt-5 flex cursor-pointer items-center gap-2 rounded-xl border border-border p-3 text-sm font-bold text-foreground dark:border-slate-700 dark:text-slate-200"><input type="checkbox" [checked]="draft().isActive" (change)="updateActive($event)" class="h-4 w-4 accent-primary">این بازه فعال باشد</label>
              </fieldset>
              @if (mutationError()) {<div role="alert" class="mt-4 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm font-bold leading-6 text-danger">{{ mutationError() }}</div>}
              <div class="mt-5 flex flex-col-reverse gap-2 border-t border-border pt-4 dark:border-slate-700 sm:flex-row sm:justify-end"><button type="button" (click)="closeForm()" class="min-h-11 rounded-xl border border-border px-4 text-sm font-bold text-foreground dark:border-slate-600 dark:text-slate-200">انصراف</button><button type="submit" [hidden]="!editable()" [disabled]="!editable() || saving() || blocked()" class="min-h-11 rounded-xl bg-primary px-5 text-sm font-bold text-white">{{ editingId() === null ? 'ثبت' : 'ویرایش' }}</button></div>
            </form>
          </section>
        </div>
      }

      @if (toggleTarget(); as row) {
        <div appEscToClose (escPressed)="cancelToggle()" class="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm" (click)="cancelToggle()"><section role="alertdialog" aria-modal="true" aria-labelledby="pricing-toggle-title" class="w-full max-w-md rounded-2xl border border-border bg-surface p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-800" (click)="$event.stopPropagation()"><h2 id="pricing-toggle-title" class="text-lg font-extrabold text-foreground dark:text-slate-100">تأیید {{ row.isActive ? 'غیرفعال‌سازی' : 'فعال‌سازی' }}</h2><p class="mt-2 text-sm leading-7 text-muted">این تغییر فقط بر صدور رسیدهای جدید اثر دارد. مبالغ و جزئیات رسیدهای صادرشده ثابت می‌مانند.</p>@if (mutationError()) {<p role="alert" class="mt-3 rounded-xl bg-danger/10 p-3 text-sm font-bold text-danger">{{ mutationError() }}</p>}<div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" (click)="cancelToggle()" class="min-h-11 rounded-xl border border-border px-4 text-sm font-bold text-foreground dark:border-slate-600 dark:text-slate-200">انصراف</button><button type="button" (click)="confirmToggle()" [disabled]="saving() || blocked() || !canManage()" class="min-h-11 rounded-xl bg-primary px-5 text-sm font-bold text-white">تأیید</button></div></section></div>
      }
    </div>
  `,
  styles: [`
    th > button, td[dir="ltr"] { white-space: nowrap; }
    td { overflow-wrap: anywhere; }
    th input { min-width: 0; }
    .field-label { display: block; margin-bottom: .375rem; font-size: .875rem; font-weight: 700; color: rgb(var(--color-foreground)); }
    .field-input { width: 100%; min-height: 2.75rem; border: 1px solid rgb(var(--color-border)); border-radius: .75rem; padding-inline: .75rem; color: rgb(var(--color-foreground)); background: rgb(var(--color-background)); outline: none; }
    .field-input:focus { border-color: rgb(var(--color-primary)); box-shadow: 0 0 0 2px rgb(var(--color-primary) / .15); }
    .field-error { margin-top: .375rem; font-size: .75rem; font-weight: 700; color: rgb(var(--color-danger)); }
  `]
})
export class InternalPricingComponent {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly preferences = inject(InternalListPreferencesService);
  private readonly toast = inject(ToastService);
  private readonly permissions = inject(Fish24PermissionService);
  private request?: Subscription;
  private exportRequest?: Subscription;
  readonly canExport = computed(() => this.permissions.canExport(null, [1014]));
  readonly loading = signal(false);
  readonly exporting = signal(false);
  readonly error = signal('');
  readonly allRows = signal<readonly PricingRow[]>([]);
  readonly commandsEnabled = signal(false);
  readonly saving = signal(false);
  readonly detailLoading = signal(false);
  readonly blocked = signal(false);
  readonly busy = computed(() => this.loading() || this.detailLoading() || this.saving() || !!this.error());
  readonly canManage = computed(() => this.commandsEnabled() && this.permissions.hasCode(null, 1014) && !this.busy());
  readonly selected = signal<PricingRow | null>(null);
  readonly editingId = computed(() => this.selected()?.id ?? null);
  readonly formOpen = signal(false);
  readonly toggleTarget = signal<PricingRow | null>(null);
  readonly editable = computed(() => this.canManage() && !this.selected()?.isUsed);
  readonly mutationError = signal('');
  readonly fieldErrors = signal<Readonly<Record<string, string>>>({});
  readonly draft = signal<DocumentPricingDraft>(this.emptyDraft());
  private original?: DocumentPricingDraft;
  private etag = '';
  readonly columns = COLUMNS;
  readonly inputGroups: readonly { title: string; inputs: readonly PricingInput[] }[] = [
    { title: 'هزینه‌های عمومی', inputs: [{ key: 'smsUnitPriceRial', label: 'هزینه ارسال هر SMS' }, { key: 'postalUnitPriceRial', label: 'هزینه ارسال پستی' }] },
    { title: 'قیمت هر صفحه (ریال)', inputs: this.durationInputs('page') },
    { title: 'قیمت هر فایل (ریال)', inputs: this.durationInputs('file') },
    { title: 'قیمت هر پرسنل (ریال)', inputs: this.durationInputs('personnel') }
  ];

  readonly defaultColumnIds = COLUMNS.map(column => column.id);
  readonly selectedColumnIds = signal<readonly string[]>(this.preferences.load(LIST_ID, this.defaultColumnIds, this.defaultColumnIds));
  readonly visibleColumns = computed(() => this.columns.filter(column => this.selectedColumnIds().includes(column.id)));
  readonly gridWidth = computed(() => 132 + this.visibleColumns().reduce(
    (width, column) => width + parseInt(column.minWidth ?? '120', 10), 0
  ));
  readonly columnSearches = signal<InternalListColumnSearches>({});
  readonly tableSort = signal<InternalListSort>({ columnId: null, direction: null });
  readonly columnChooserOpen = signal(false);
  readonly columnFilteredRows = computed(() => filterByInternalListColumns(this.allRows(), this.columns, this.selectedColumnIds(), this.columnSearches()));
  readonly tableRows = computed(() => sortInternalListRows(this.columnFilteredRows(), this.columns, this.tableSort()));
  readonly pagination = new ListPagination(this.tableRows);

  constructor() {
    this.load();
  }

  load(): void {
    this.request?.unsubscribe();
    this.exportRequest?.unsubscribe();
    this.commandsEnabled.set(false);
    this.allRows.set([]);
    this.error.set('');
    this.loading.set(true);
    this.request = this.http.get<{ items: PricingRow[]; commandsEnabled: boolean }>(API)
      .pipe(timeout(15000), takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({
        next: result => {
          this.allRows.set(result.items);
          this.commandsEnabled.set(result.commandsEnabled === true);
        },
        error: failure => this.error.set(failure.status === 403
          ? 'مجوز مشاهدهٔ تعرفه‌ها را ندارید.' : 'دریافت تعرفه‌ها انجام نشد.')
      });
  }

  inputValue(event: Event): string { return (event.target as HTMLInputElement).value; }
  checkboxValue(event: Event): boolean { return (event.target as HTMLInputElement).checked; }
  setColumnSearch(id: string, value: string): void { this.columnSearches.update(searches => ({ ...searches, [id]: value })); }
  cycleSort(id: string): void { this.tableSort.update(sort => nextInternalListSort(sort, id)); }
  sortIndicator(id: string): string { const sort = this.tableSort(); return sort.columnId !== id ? '↕' : sort.direction === 'asc' ? '↑' : '↓'; }
  isColumnVisible(id: string): boolean { return this.selectedColumnIds().includes(id); }
  isOnlyVisibleColumn(id: string): boolean { return this.isColumnVisible(id) && this.selectedColumnIds().length === 1; }
  toggleColumn(id: string, event: Event): void { const checked = this.checkboxValue(event); const next = checked ? [...this.selectedColumnIds(), id] : this.selectedColumnIds().filter(item => item !== id); if (!next.length) return; this.selectedColumnIds.set(this.preferences.save(LIST_ID, next, this.defaultColumnIds)); if (!checked) { this.setColumnSearch(id, ''); if (this.tableSort().columnId === id) this.tableSort.set({ columnId: null, direction: null }); } }
  restoreColumns(): void { this.selectedColumnIds.set(this.preferences.reset(LIST_ID, this.defaultColumnIds, this.defaultColumnIds)); this.columnSearches.set({}); this.tableSort.set({ columnId: null, direction: null }); }
  displayValue(column: InternalListColumn<PricingRow>, row: PricingRow): string { return String(column.value(row) ?? ''); }
  isPriceColumn(id: string): boolean { return ['page1', 'page3', 'page6', 'page12', 'sms', 'postal'].includes(id); }
  formatNumber(value: number): string { return new Intl.NumberFormat('fa-IR').format(value); }

  formatRial(column: InternalListColumn<PricingRow>, row: PricingRow): string {
    const value = column.value(row);
    if (typeof value !== 'number') return '—';
    return `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 20 }).format(value)} ریال`;
  }

  statusClass(active: boolean): string { return active ? 'inline-flex rounded-full bg-success/15 px-2 py-1 text-xs font-bold text-success' : 'inline-flex rounded-full bg-danger/15 px-2 py-1 text-xs font-bold text-danger'; }

  exportRows(): void {
    if (!this.canExport() || this.loading() || this.error() || this.exporting()) return;
    const columns = this.visibleColumns().map(column => column.id).join(',');
    if (!columns) return;
    this.exporting.set(true);
    this.exportRequest = this.http.get(API + '/export', { params: { columns }, responseType: 'blob' })
      .pipe(timeout(20000), takeUntilDestroyed(this.destroyRef), finalize(() => this.exporting.set(false)))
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
          link.download = 'fish24-pricing-settings.xlsx';
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        error: failure => this.toast.show(failure.status === 403
          ? 'مجوز خروجی Excel را ندارید.' : 'دریافت فایل Excel انجام نشد.', 'error')
      });
  }

  openCreate(): void {
    if (!this.canManage()) return;
    this.resetDialog();
    this.formOpen.set(true);
  }

  openEdit(row: PricingRow): void {
    this.openExisting(row, false);
  }

  requestToggle(row: PricingRow): void {
    if (this.canManage()) this.openExisting(row, true);
  }

  private openExisting(row: PricingRow, toggle: boolean): void {
    if (this.busy() || !this.allRows().includes(row)) return;
    this.resetDialog();
    this.detailLoading.set(true);
    this.http.get<PricingDetail>(API + '/' + row.id, { observe: 'response' })
      .pipe(timeout(15000), takeUntilDestroyed(this.destroyRef), finalize(() => this.detailLoading.set(false)))
      .subscribe({
        next: result => {
          const detail = result.body;
          const etag = result.headers.get('ETag');
          if (!detail || detail.id !== row.id || detail.isActive !== row.isActive ||
              !/^[0-9a-f]{64}$/.test(detail.version) || etag !== '"' + detail.version + '"') {
            this.toast.show('اطلاعات تعرفه تغییر کرده است. فهرست را دوباره بارگذاری کنید.', 'error');
            return;
          }
          this.etag = etag;
          this.selected.set(row);
          const draft = { ...this.emptyDraft(), startDate: detail.startDate ?? '',
            endDate: detail.endDate ?? '', isActive: detail.isActive };
          for (const { key } of this.inputGroups.flatMap(group => group.inputs)) {
            draft[key] = detail[key] === null ? '' : String(detail[key]);
          }
          this.original = draft;
          this.draft.set(draft);
          if (toggle) this.toggleTarget.set(row);
          else this.formOpen.set(true);
        },
        error: () => this.toast.show('دریافت جزئیات تعرفه انجام نشد.', 'error')
      });
  }

  private resetDialog(): void {
    this.formOpen.set(false);
    this.toggleTarget.set(null);
    this.selected.set(null);
    this.original = undefined;
    this.etag = '';
    this.blocked.set(false);
    this.mutationError.set('');
    this.fieldErrors.set({});
    this.draft.set(this.emptyDraft());
  }

  closeForm(): void {
    if (!this.saving()) this.resetDialog();
  }

  cancelToggle(): void {
    if (!this.saving()) this.resetDialog();
  }
  updateDate(field: 'startDate' | 'endDate', event: Event): void { const input = event.target as HTMLInputElement; const digits = normalizeFish24Digits(input.value).replace(/\D/g, '').slice(0, 8); const value = digits.length <= 4 ? digits : digits.length <= 6 ? `${digits.slice(0, 4)}/${digits.slice(4)}` : `${digits.slice(0, 4)}/${digits.slice(4, 6)}/${digits.slice(6)}`; input.value = value; this.updateDraft(field, value); }
  updatePrice(field: DocumentPricingPriceField, event: Event): void { const input = event.target as HTMLInputElement; const value = normalizeFish24Digits(input.value); input.value = value; this.updateDraft(field, value); }
  updateActive(event: Event): void { this.draft.update(current => ({ ...current, isActive: this.checkboxValue(event) })); this.mutationError.set(''); }
  fieldError(field: string): string { return this.fieldErrors()[field] ?? ''; }

  private updateDraft(key: keyof DocumentPricingDraft, value: string): void {
    this.draft.update(current => ({ ...current, [key]: value }));
    this.mutationError.set('');
  }

  save(event: Event): void {
    event.preventDefault();
    if (!this.formOpen() || !this.editable() || this.blocked()) return;
    const draft = this.draft();
    const errors: Record<string, string> = {};
    const payload: Record<string, string | number | boolean> = {};
    const start = normalizeJalaliDate(draft.startDate);
    const end = normalizeJalaliDate(draft.endDate);
    if (!start) errors['startDate'] = 'تاریخ شروع معتبر وارد کنید.';
    if (!end || (start && end < start)) errors['endDate'] = 'تاریخ پایان معتبر وارد کنید.';
    if (start && start !== this.original?.startDate) payload['startDate'] = start;
    if (end && end !== this.original?.endDate) payload['endDate'] = end;
    if (draft.isActive !== this.original?.isActive) payload['isActive'] = draft.isActive;
    for (const { key } of this.inputGroups.flatMap(group => group.inputs)) {
      if (draft[key] === this.original?.[key]) continue;
      const amount = validateRialPrice(draft[key]);
      if (amount === null) errors[key] = 'مبلغ صحیح و غیرمنفی به ریال وارد کنید.';
      else payload[key] = amount;
    }
    this.fieldErrors.set(errors);
    if (Object.keys(errors).length) return;
    if (!Object.keys(payload).length) {
      this.mutationError.set('تغییری برای ثبت وجود ندارد.');
      return;
    }
    this.submit(payload, false);
  }

  confirmToggle(): void {
    const row = this.toggleTarget();
    if (!row || !this.canManage() || this.blocked()) return;
    this.submit({ isActive: !row.isActive }, true);
  }

  private submit(body: Record<string, string | number | boolean>, status: boolean): void {
    const id = this.editingId();
    if (id !== null && !this.etag) return;
    const url = id === null ? API : API + '/' + id + (status ? '/status' : '');
    const headers = id === null ? accountCsrf() : { ...accountCsrf(), 'If-Match': this.etag };
    this.saving.set(true);
    this.mutationError.set('');
    this.http.request<{ id: number; isActive: boolean; version: string }>(id === null ? 'POST' : 'PATCH',
      url, { body, headers, observe: 'response' })
      .pipe(timeout(15000), takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false)))
      .subscribe({
        next: result => {
          const saved = result.body;
          if (result.status !== (id === null ? 201 : 200) || !saved ||
              !Number.isSafeInteger(saved.id) || saved.id < 1 || (id !== null && saved.id !== id) ||
              saved.isActive !== (body['isActive'] ?? this.selected()?.isActive) ||
              !/^[0-9a-f]{64}$/.test(saved.version) || result.headers.get('ETag') !== '"' + saved.version + '"') {
            this.failCommand(0, '');
            return;
          }
          this.resetDialog();
          this.toast.show('عملیات ثبت شد.', 'success');
          this.load();
        },
        error: failure => this.failCommand(failure.status, failure.error?.error?.code)
      });
  }

  private failCommand(status: number, code: string): void {
    if (code === 'ACTIVE_OVERLAP') {
      this.mutationError.set('بازه با تعرفهٔ فعال دیگری هم‌پوشانی دارد.');
      return;
    }
    if (status === 422) {
      this.mutationError.set('تاریخ یا مبلغ تعرفه معتبر نیست.');
      return;
    }
    this.blocked.set(true);
    if (code === 'PRICING_COORDINATION_REQUIRED') this.commandsEnabled.set(false);
    const message = code === 'PRICING_USED' ? 'تعرفه در رسید، حتی پرداخت‌نشده، استفاده شده و قابل ویرایش نیست.'
      : status === 412 || status === 428 ? 'تعرفه تغییر کرده است. پیش از ثبت، جزئیات را دوباره دریافت کنید.'
      : code === 'PRICING_COORDINATION_REQUIRED' ? 'ثبت تغییرات تا هماهنگی سامانهٔ قبلی غیرفعال است.'
      : status === 403 ? 'مجوز این عملیات را ندارید.'
      : 'نتیجهٔ عملیات تأیید نشد. پیش از تلاش دوباره، فهرست را بررسی کنید.';
    this.mutationError.set(message);
  }

  private durationInputs(prefix: 'page' | 'file' | 'personnel'): readonly PricingInput[] { const labels = { page: 'صفحه', file: 'فایل', personnel: 'پرسنل' }; return ([1, 3, 6, 12] as const).map(months => ({ key: `${prefix}${months}Rial` as DocumentPricingPriceField, label: `قیمت هر ${labels[prefix]} با میزبانی ${months === 12 ? 'یک‌ساله' : `${months} ماهه`}` })); }
  private emptyDraft(): DocumentPricingDraft { return { startDate: '', endDate: '', smsUnitPriceRial: '', postalUnitPriceRial: '', page1Rial: '', page3Rial: '', page6Rial: '', page12Rial: '', file1Rial: '', file3Rial: '', file6Rial: '', file12Rial: '', personnel1Rial: '', personnel3Rial: '', personnel6Rial: '', personnel12Rial: '', isActive: true }; }
}
