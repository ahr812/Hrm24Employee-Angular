import { ListTotalComponent } from '../../../../shared/ui/data-list/list-total.component';
import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { GridScrollDirective } from '../../../../shared/ui/data-list/grid-scroll.directive';
import { ListPagination, ListPaginationComponent } from '../../../../shared/ui/data-list/list-pagination';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, finalize, timeout } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { VatSettingDraft, normalizeFish24Digits, normalizeJalaliDate, validateVatPercent } from '../../../../core/fish24/financial/fish24-financial-preview.service';
import { EscToCloseDirective } from '../../../../shared/directives/esc-to-close.directive';
import { accountCsrf } from '../accounts/account-editor.model';
import { InternalListColumn, InternalListColumnSearches, InternalListSort, filterByInternalListColumns, nextInternalListSort, sortInternalListRows } from '../../../../shared/ui/data-list/internal-list.model';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { Fish24PermissionService } from '../../../../core/fish24/permissions/fish24-permission.service';

interface VatResult {
  readonly id: number;
  readonly version: string;
  readonly isActive: boolean;
}

interface VatRow extends VatResult {
  readonly description: string | null;
  readonly title: string;
  readonly createdAt: string | null;
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly taxPercent: number;
  readonly dutyPercent: number;
  readonly totalPercent: number;
}

interface VatMainFilters { readonly title: string; readonly inactiveOnly: boolean; }

const API = '/api/internal/vat-settings';
const LIST_ID = 'internal-vat-settings';
const FILTER_DEFAULTS: VatMainFilters = { title: '', inactiveOnly: false };
const COLUMNS: readonly InternalListColumn<VatRow>[] = [
  { id: 'id', label: 'شناسه', value: row => row.id, minWidth: '90px', ltr: true },
  { id: 'createdAt', label: 'تاریخ ایجاد', value: row => row.createdAt, minWidth: '120px', ltr: true },
  { id: 'title', label: 'عنوان', value: row => row.title, minWidth: '210px' },
  { id: 'startDate', label: 'تاریخ شروع', value: row => row.startDate, minWidth: '120px', ltr: true },
  { id: 'endDate', label: 'تاریخ پایان', value: row => row.endDate, minWidth: '120px', ltr: true },
  { id: 'taxPercent', label: 'درصد مالیات', value: row => row.taxPercent, exportValue: row => row.taxPercent, minWidth: '120px' },
  { id: 'dutyPercent', label: 'درصد عوارض', value: row => row.dutyPercent, exportValue: row => row.dutyPercent, minWidth: '120px' },
  { id: 'totalPercent', label: 'جمع ارزش افزوده', value: row => row.totalPercent, exportValue: row => row.totalPercent, minWidth: '154px' },
  { id: 'isActive', label: 'وضعیت', value: row => row.isActive ? 'فعال' : 'غیرفعال', minWidth: '98px' }
];

function validateFilters(value: unknown): VatMainFilters | null {
  if (typeof value !== 'object' || value === null) return null;
  const candidate = value as Partial<VatMainFilters>;
  return {
    title: typeof candidate.title === 'string' ? candidate.title : '',
    inactiveOnly: typeof candidate.inactiveOnly === 'boolean' ? candidate.inactiveOnly : false
  };
}

@Component({
  selector: 'app-internal-vat-settings',
  standalone: true,
  imports: [ListTotalComponent, ContentSkeletonComponent, GridScrollDirective, ListPaginationComponent, FormsModule, EscToCloseDirective, IconComponent],
  template: `
    <div class="mx-auto max-w-[95%] space-y-4 animate-fade-in-up sm:space-y-5" dir="rtl">
      <header class="flex min-w-0 items-center gap-3 sm:gap-4">
        <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 sm:h-14 sm:w-14"><ui-icon name="calculator" [size]="28" class="text-primary"></ui-icon></div>
        <div class="min-w-0"><h1 class="text-2xl font-bold text-primary sm:text-3xl">مدیریت تنظیمات ارزش افزوده</h1><p class="mt-0.5 text-sm text-muted">مدیریت بازه‌های مالیات و عوارض فاکتورها</p></div>
      </header>

      <section class="rounded-2xl border border-border bg-surface p-3 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-5" aria-labelledby="vat-filter-title">
        <div class="mb-3 flex items-center gap-3"><div class="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary"><ui-icon name="sliders" [size]="19"></ui-icon></div><h2 id="vat-filter-title" class="text-base font-extrabold text-foreground dark:text-slate-100 sm:text-lg">جستجو</h2></div>
        <form class="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(18rem,1fr)_auto_auto]" (submit)="applyFilters($event)">
          <div><label for="vat-title-filter" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">عنوان</label><input id="vat-title-filter" type="search" autocomplete="off" [value]="titleDraft()" (input)="titleDraft.set(inputValue($event))" class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"></div>
          <label class="flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 text-sm font-bold text-foreground dark:border-slate-600 dark:text-slate-200"><input type="checkbox" [checked]="inactiveDraft()" (change)="inactiveDraft.set(checkboxValue($event))" class="h-4 w-4 accent-primary">غیرفعال</label>
          <div class="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-1"><button type="submit" class="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white"><ui-icon name="search" [size]="17"></ui-icon>جستجو</button><button type="button" (click)="showAll()" class="h-11 rounded-xl border border-border px-4 text-sm font-bold text-foreground dark:border-slate-600 dark:text-slate-200">مشاهده همه</button></div>
        </form>
      </section>

      <section class="rounded-2xl border border-border bg-surface shadow-sm dark:border-slate-700 dark:bg-slate-800" aria-labelledby="vat-list-title">
        <div class="flex flex-col gap-3 border-b border-border p-3 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div><h2 id="vat-list-title" class="text-lg font-extrabold text-foreground dark:text-slate-100">تنظیمات ارزش افزوده<app-list-total [total]="loading() || error() ? null : tableRows().length" /></h2><p class="mt-1 text-xs text-muted">مبلغ و ارزش افزوده هر فاکتور هنگام صدور ثبت می‌شود و تغییر تنظیمات، فاکتورهای صادرشده را تغییر نمی‌دهد.</p>
            <p class="mt-1 text-xs text-muted">تنظیم جدید غیرفعال ثبت می‌شود. فعال‌سازی، ویرایش نرخ فعال و حذف فعلاً ممکن نیست. ویرایش بازه‌های دارای فاکتور یا تاریخ صدور نامعلوم مسدود است.</p>
          </div>
          <div class="flex flex-wrap gap-2"><button type="button" (click)="openCreate()" [disabled]="!canManage()" class="inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white"><ui-icon name="plus" [size]="17"></ui-icon>جدید</button><button type="button" (click)="columnChooserOpen.set(!columnChooserOpen())" class="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm font-bold text-foreground dark:border-slate-600 dark:text-slate-200"><ui-icon name="sliders" [size]="16"></ui-icon>انتخاب ستون</button>@if(canExport()){<button type="button" (click)="exportRows()" [disabled]="loading() || !!error() || exporting()" class="inline-flex min-h-10 items-center gap-2 rounded-xl border border-success/30 px-3 text-sm font-bold text-success"><ui-icon name="download" [size]="16"></ui-icon>Excel</button>}</div>
        </div>

        @if (columnChooserOpen()) {
          <div class="border-b border-border bg-background/60 p-3 dark:border-slate-700 dark:bg-slate-900/30"><div class="flex flex-wrap gap-2">@for (column of columns; track column.id) {<label class="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-bold text-foreground dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"><input type="checkbox" [checked]="isColumnVisible(column.id)" [disabled]="isOnlyVisibleColumn(column.id)" (change)="toggleColumn(column.id, $event)" class="accent-primary">{{ column.label }}</label>}<button type="button" (click)="restoreColumns()" class="rounded-lg px-3 py-2 text-xs font-bold text-primary">بازگردانی ستون‌های پیش‌فرض</button></div></div>
        }

        <div appGridScroll class="max-w-full overflow-x-auto">
          <table class="w-full table-fixed text-sm" [style.min-width.px]="gridWidth()">
            <thead class="bg-background/80 dark:bg-slate-900/60"><tr>@for (column of visibleColumns(); track column.id) {<th [attr.data-grid-column]="column.id" class="px-2 py-3 text-right font-bold text-muted" [style.width]="column.minWidth"><button type="button" (click)="cycleSort(column.id)" [attr.aria-label]="sortAriaLabel(column)" class="flex w-full items-center justify-between gap-2 text-right"><span>{{ column.label }}</span><span aria-hidden="true">{{ sortIndicator(column.id) }}</span></button></th>}<th data-grid-column="__actions" class="sticky left-0 w-[132px] bg-background/95 px-2 py-3 text-center font-bold text-muted dark:bg-slate-900">عملیات</th></tr><tr>@for (column of visibleColumns(); track column.id) {<th class="px-2 pb-2"><input type="search" [attr.aria-label]="'جستجو در ستون ' + column.label" [value]="columnSearches()[column.id] || ''" (input)="setColumnSearch(column.id, inputValue($event))" class="h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs text-foreground outline-none focus:border-primary dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"></th>}<th class="sticky left-0 bg-background/95 dark:bg-slate-900"></th></tr></thead>
            <tbody class="divide-y divide-border dark:divide-slate-700">@for (row of pagination.items(); track row.id) {<tr class="hover:bg-primary/5 dark:hover:bg-primary/10">@for (column of visibleColumns(); track column.id) {<td class="px-2 py-3 text-foreground dark:text-slate-200" [style.min-width]="column.minWidth" [attr.dir]="column.ltr ? 'ltr' : null">@if (column.id === 'isActive') {<span [class]="statusClass(row.isActive)">{{ row.isActive ? 'فعال' : 'غیرفعال' }}</span>} @else if (isPercentColumn(column.id)) { {{ formatPercent(numberValue(column, row)) }} } @else { {{ displayValue(column, row) }} }</td>}<td class="sticky left-0 bg-surface px-2 py-3 text-center dark:bg-slate-800"><div class="flex justify-center gap-2"><button type="button" (click)="openEdit(row)" [disabled]="!canManage() || row.isActive" [attr.title]="row.isActive ? 'ویرایش تنظیم فعال تا هماهنگی سامانه قدیمی ممکن نیست.' : null" [attr.aria-label]="'ویرایش ' + row.title" class="rounded-lg border border-primary/30 p-2 text-primary hover:bg-primary/10"><ui-icon name="edit" [size]="16"></ui-icon></button><button type="button" (click)="requestToggle(row)" [disabled]="!canManage() || !row.isActive" [attr.title]="row.isActive ? null : 'فعال‌سازی تا هماهنگی سامانه قدیمی ممکن نیست.'" [attr.aria-label]="(row.isActive ? 'غیرفعال‌سازی ' : 'فعال‌سازی ') + row.title" [class]="row.isActive ? 'rounded-lg border border-danger/30 p-2 text-danger hover:bg-danger/10' : 'rounded-lg border border-success/30 p-2 text-success hover:bg-success/10'"><ui-icon [name]="row.isActive ? 'lock' : 'check-circle'" [size]="16"></ui-icon></button><button type="button" disabled title="حذف مستقل از غیرفعال‌سازی به مرحله دیگری موکول شده است." [attr.aria-label]="'حذف ' + row.title" class="rounded-lg border border-danger/30 p-2 text-danger hover:bg-danger/10"><ui-icon name="trash-2" [size]="16"></ui-icon></button></div></td></tr>} @if (!tableRows().length) {<tr><td [attr.colspan]="visibleColumns().length + 1" class="px-4 py-10 text-center font-semibold text-muted">@if (loading()) { <app-content-skeleton shape="table" label="در حال دریافت تنظیمات…" /> }
              @else if (error()) { <span role="alert">{{ error() }}</span> <button type="button" (click)="load()">تلاش دوباره</button> }
              @else { رکوردی مطابق فیلترها پیدا نشد. }</td></tr>}</tbody>
          </table>
        </div>
        <app-list-pagination [pagination]="pagination" />
      </section>
      @if (formOpen()) {
        <div appEscToClose (escPressed)="closeForm()" class="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm sm:items-center" (click)="closeForm()">
          <section role="dialog" aria-modal="true" aria-labelledby="vat-form-title" class="my-auto max-h-[calc(100vh-1.5rem)] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-surface shadow-2xl dark:border-slate-700 dark:bg-slate-800" (click)="$event.stopPropagation()">
            <div class="flex items-center justify-between border-b border-border p-4 dark:border-slate-700"><h2 id="vat-form-title" class="text-lg font-extrabold text-foreground dark:text-slate-100">{{ editingId() === null ? 'ایجاد تنظیمات ارزش افزوده' : 'ویرایش تنظیمات ارزش افزوده' }}</h2><button type="button" (click)="closeForm()" [disabled]="saving()" class="rounded-lg p-2 text-muted" aria-label="بستن"><ui-icon name="x" [size]="19"></ui-icon></button></div>
            <form class="p-4" (submit)="save($event)">
              <p class="mb-3 text-sm text-muted">این تنظیم غیرفعال است. روز شروع و پایان هر دو در بازه‌اند. درصدها حداکثر چهار رقم اعشار دارند.</p>
              <fieldset [disabled]="saving()" class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div class="sm:col-span-2"><label class="field-label" for="vat-title">عنوان</label><input id="vat-title" [value]="draft().title" (input)="updateDraft('title', inputValue($event))" class="field-input">@if (fieldError('title')) {<p class="field-error">{{ fieldError('title') }}</p>}</div>
                <div><label class="field-label" for="vat-start">تاریخ شروع</label><input id="vat-start" inputmode="numeric" dir="ltr" placeholder="1405/01/01" [value]="draft().startDate" (input)="updateDate('startDate', $event)" class="field-input text-left">@if (fieldError('startDate')) {<p class="field-error">{{ fieldError('startDate') }}</p>}</div>
                <div><label class="field-label" for="vat-end">تاریخ پایان</label><input id="vat-end" inputmode="numeric" dir="ltr" placeholder="1405/12/29" [value]="draft().endDate" (input)="updateDate('endDate', $event)" class="field-input text-left">@if (fieldError('endDate')) {<p class="field-error">{{ fieldError('endDate') }}</p>}</div>
                <div><label class="field-label" for="vat-tax">درصد مالیات</label><input id="vat-tax" inputmode="decimal" dir="ltr" [value]="draft().taxPercent" (input)="updatePercent('taxPercent', $event)" class="field-input text-left">@if (fieldError('taxPercent')) {<p class="field-error">{{ fieldError('taxPercent') }}</p>}</div>
                <div><label class="field-label" for="vat-duty">درصد عوارض</label><input id="vat-duty" inputmode="decimal" dir="ltr" [value]="draft().dutyPercent" (input)="updatePercent('dutyPercent', $event)" class="field-input text-left">@if (fieldError('dutyPercent')) {<p class="field-error">{{ fieldError('dutyPercent') }}</p>}</div>
                <div class="sm:col-span-2 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm font-bold text-primary">جمع ارزش افزوده: {{ combinedPreview() }}</div>
                @if (fieldError('totalPercent')) {<p class="field-error sm:col-span-2">{{ fieldError('totalPercent') }}</p>}
                <div class="sm:col-span-2"><label class="field-label" for="vat-description">توضیحات</label><textarea id="vat-description" rows="3" [value]="draft().description" (input)="updateDraft('description', inputValue($event))" class="field-input h-auto py-3"></textarea></div>
              </fieldset>
              @if (conflictError()) {<div role="alert" class="mt-4 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm font-bold leading-6 text-danger">{{ conflictError() }}</div>}
              @if (needsRefresh()) {
                <button type="button" class="mt-2 text-sm font-bold text-primary" [disabled]="loading()" (click)="load()">بازخوانی فهرست بدون حذف پیش‌نویس</button>
              }
              <div class="mt-5 flex flex-col-reverse gap-2 border-t border-border pt-4 dark:border-slate-700 sm:flex-row sm:justify-end"><button type="button" (click)="closeForm()" [disabled]="saving()" class="min-h-11 rounded-xl border border-border px-4 text-sm font-bold text-foreground dark:border-slate-600 dark:text-slate-200">انصراف</button><button type="submit" [disabled]="saving() || blocked() || !canManage()" class="min-h-11 rounded-xl bg-primary px-5 text-sm font-bold text-white">{{ saving() ? 'در حال ثبت…' : editingId() === null ? 'ثبت غیرفعال' : 'ویرایش' }}</button></div>
            </form>
          </section>
        </div>
      }

      @if (toggleTarget(); as row) {
        <div appEscToClose (escPressed)="cancelToggle()" class="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm" (click)="cancelToggle()"><section role="alertdialog" aria-modal="true" aria-labelledby="vat-toggle-title" class="w-full max-w-md rounded-2xl border border-border bg-surface p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-800" (click)="$event.stopPropagation()"><h2 id="vat-toggle-title" class="text-lg font-extrabold text-foreground dark:text-slate-100">تأیید غیرفعال‌سازی</h2><p class="mt-2 text-sm leading-7 text-muted">تنظیم «{{ row.title }}» غیرفعال می‌شود. فاکتورهای صادرشده تغییر نمی‌کنند. آیا ادامه می‌دهید؟</p>@if (conflictError()) {<p role="alert" class="mt-3 rounded-xl bg-danger/10 p-3 text-sm font-bold text-danger">{{ conflictError() }}</p>}@if (needsRefresh()) {
                <button type="button" class="mt-2 text-sm font-bold text-primary" [disabled]="loading()" (click)="load()">بازخوانی فهرست بدون حذف پیش‌نویس</button>
              }
              <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" (click)="cancelToggle()" [disabled]="saving()" class="min-h-11 rounded-xl border border-border px-4 text-sm font-bold text-foreground dark:border-slate-600 dark:text-slate-200">انصراف</button><button type="button" (click)="confirmToggle()" [disabled]="saving() || blocked() || !canManage()" class="min-h-11 rounded-xl bg-primary px-5 text-sm font-bold text-white">تأیید</button></div></section></div>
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
export class InternalVatSettingsComponent {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private exportRequest?: Subscription;
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly blocked = signal(false);
  readonly needsRefresh = signal(false);
  readonly canManage = computed(() => this.permissions.hasCode(null, 1005));
  readonly formOpen = signal(false);
  readonly editing = signal<VatRow | null>(null);
  readonly editingId = computed(() => this.editing()?.id ?? null);
  readonly toggleTarget = signal<VatRow | null>(null);
  readonly draft = signal<VatSettingDraft>(this.emptyDraft());
  readonly fieldErrors = signal<Readonly<Record<string, string>>>({});
  readonly conflictError = signal('');
  readonly combinedPreview = computed(() => {
    const tax = validateVatPercent(this.draft().taxPercent);
    const duty = validateVatPercent(this.draft().dutyPercent);
    return tax === null || duty === null ? '—' : this.formatPercent(tax + duty);
  });
  readonly exporting = signal(false);
  readonly error = signal('');
  private readonly preferences = inject(InternalListPreferencesService);
  private readonly toast = inject(ToastService);
  private readonly permissions = inject(Fish24PermissionService);
  readonly canExport = computed(() => this.permissions.canExport(null, [1005]));
  private readonly restored = this.preferences.loadFilters(LIST_ID, FILTER_DEFAULTS, validateFilters);

  readonly columns = COLUMNS;
  readonly defaultColumnIds = COLUMNS.map(column => column.id);
  readonly selectedColumnIds = signal<readonly string[]>(this.preferences.load(LIST_ID, this.defaultColumnIds, this.defaultColumnIds));
  readonly visibleColumns = computed(() => this.columns.filter(column => this.selectedColumnIds().includes(column.id)));
  readonly gridWidth = computed(() => 132 + this.visibleColumns().reduce(
    (width, column) => width + parseInt(column.minWidth ?? '120', 10), 0
  ));
  readonly columnSearches = signal<InternalListColumnSearches>({});
  readonly tableSort = signal<InternalListSort>({ columnId: null, direction: null });
  readonly columnChooserOpen = signal(false);
  readonly titleDraft = signal(this.restored.title);
  readonly inactiveDraft = signal(this.restored.inactiveOnly);
  readonly titleFilter = signal(this.restored.title);
  readonly inactiveOnly = signal(this.restored.inactiveOnly);
  readonly filteredRows = signal<readonly VatRow[]>([]);
  readonly columnFilteredRows = computed(() => filterByInternalListColumns(this.filteredRows(), this.columns, this.selectedColumnIds(), this.columnSearches()));
  readonly tableRows = computed(() => sortInternalListRows(this.columnFilteredRows(), this.columns, this.tableSort()));
  readonly pagination = new ListPagination(this.tableRows);
  constructor() {
    this.load();
  }

  private filters(): HttpParams {
    let params = new HttpParams();
    const title = this.titleFilter().trim();
    if (title) params = params.set('title', title);
    if (this.inactiveOnly()) params = params.set('inactiveOnly', true);
    return params;
  }

  load(): void {
    if (this.saving()) return;
    this.request?.unsubscribe();
    this.exportRequest?.unsubscribe();
    this.error.set('');
    this.loading.set(true);
    this.filteredRows.set([]);
    this.request = this.http.get<{ items: VatRow[] }>(API, { params: this.filters() })
      .pipe(timeout(15000), takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({
        next: result => {
          if (Array.isArray(result?.items)) this.filteredRows.set(result.items);
          else this.error.set('پاسخ فهرست معتبر نیست.');
        },
        error: failure => this.error.set(failure.status === 403
          ? 'مجوز مشاهده تنظیمات ارزش افزوده را ندارید.'
          : 'دریافت تنظیمات ارزش افزوده انجام نشد.')
      });
  }

  applyFilters(event: Event): void {
    event.preventDefault();
    this.titleFilter.set(this.titleDraft().trim());
    this.inactiveOnly.set(this.inactiveDraft());
    this.persistFilters();
    this.load();
  }

  showAll(): void {
    this.titleDraft.set('');
    this.inactiveDraft.set(false);
    this.titleFilter.set('');
    this.inactiveOnly.set(false);
    this.preferences.resetFilters(LIST_ID);
    this.load();
  }

  inputValue(event: Event): string { return (event.target as HTMLInputElement | HTMLTextAreaElement).value; }
  checkboxValue(event: Event): boolean { return (event.target as HTMLInputElement).checked; }
  setColumnSearch(id: string, value: string): void { this.columnSearches.update(searches => ({ ...searches, [id]: value })); }
  cycleSort(id: string): void { this.tableSort.update(sort => nextInternalListSort(sort, id)); }
  sortIndicator(id: string): string { const sort = this.tableSort(); return sort.columnId !== id ? '↕' : sort.direction === 'asc' ? '↑' : '↓'; }
  sortAriaLabel(column: InternalListColumn<VatRow>): string { return `مرتب‌سازی ستون ${column.label}`; }
  isColumnVisible(id: string): boolean { return this.selectedColumnIds().includes(id); }
  isOnlyVisibleColumn(id: string): boolean { return this.isColumnVisible(id) && this.selectedColumnIds().length === 1; }
  toggleColumn(id: string, event: Event): void { const next = this.checkboxValue(event) ? [...this.selectedColumnIds(), id] : this.selectedColumnIds().filter(item => item !== id); if (!next.length) return; this.selectedColumnIds.set(this.preferences.save(LIST_ID, next, this.defaultColumnIds)); if (!this.checkboxValue(event)) { this.setColumnSearch(id, ''); if (this.tableSort().columnId === id) this.tableSort.set({ columnId: null, direction: null }); } }
  restoreColumns(): void { this.selectedColumnIds.set(this.preferences.reset(LIST_ID, this.defaultColumnIds, this.defaultColumnIds)); this.columnSearches.set({}); this.tableSort.set({ columnId: null, direction: null }); }
  displayValue(column: InternalListColumn<VatRow>, row: VatRow): string { return String(column.value(row) ?? '—'); }
  numberValue(column: InternalListColumn<VatRow>, row: VatRow): number { return Number(column.value(row)); }
  isPercentColumn(id: string): boolean { return id === 'taxPercent' || id === 'dutyPercent' || id === 'totalPercent'; }
  formatNumber(value: number): string { return new Intl.NumberFormat('fa-IR').format(value); }
  formatPercent(value: number): string { return `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 20 }).format(value)}٪`; }
  statusClass(active: boolean): string { return active ? 'inline-flex rounded-full bg-success/15 px-2 py-1 text-xs font-bold text-success' : 'inline-flex rounded-full bg-danger/15 px-2 py-1 text-xs font-bold text-danger'; }
  exportRows(): void {
    if (!this.canExport() || this.saving() || this.loading() || this.error() || this.exporting()) return;
    const columns = this.visibleColumns().map(column => column.id).join(',');
    if (!columns) return;
    this.exporting.set(true);
    this.exportRequest = this.http.get(API + '/export', {
      params: this.filters().set('columns', columns), responseType: 'blob'
    }).pipe(timeout(20000), takeUntilDestroyed(this.destroyRef), finalize(() => this.exporting.set(false)))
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
          link.download = 'fish24-vat-settings.xlsx';
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        error: failure => this.toast.show(failure.status === 403
          ? 'مجوز خروجی Excel را ندارید.' : 'دریافت فایل Excel انجام نشد.', 'error')
      });
  }

  private emptyDraft(): VatSettingDraft {
    return { title: '', startDate: '', endDate: '', taxPercent: '', dutyPercent: '', description: '', isActive: false };
  }

  private clearFeedback(): void {
    this.fieldErrors.set({});
    this.conflictError.set('');
    this.needsRefresh.set(false);
    this.blocked.set(false);
  }

  openCreate(): void {
    if (!this.canManage() || this.saving() || this.loading() || this.error()) return;
    this.clearFeedback();
    this.editing.set(null);
    this.draft.set(this.emptyDraft());
    this.formOpen.set(true);
  }

  openEdit(row: VatRow): void {
    if (!this.canManage() || this.saving() || row.isActive || !this.filteredRows().includes(row)) return;
    this.clearFeedback();
    this.editing.set(row);
    this.draft.set({
      title: row.title, description: row.description ?? '', startDate: row.startDate ?? '',
      endDate: row.endDate ?? '', taxPercent: String(row.taxPercent), dutyPercent: String(row.dutyPercent),
      isActive: false
    });
    this.formOpen.set(true);
    if (!row.startDate || !row.endDate) {
      this.conflictError.set('بازهٔ فعلی نامشخص است. ویرایش این تنظیم ممکن نیست.');
      this.blocked.set(true);
    }
  }

  closeForm(): void {
    if (this.saving()) return;
    this.formOpen.set(false);
    this.clearFeedback();
  }

  requestToggle(row: VatRow): void {
    if (!this.canManage() || this.saving() || !row.isActive || !this.filteredRows().includes(row)) return;
    this.clearFeedback();
    this.toggleTarget.set(row);
  }

  cancelToggle(): void {
    if (this.saving()) return;
    this.toggleTarget.set(null);
    this.clearFeedback();
  }

  updateDraft(field: keyof VatSettingDraft, value: string): void {
    if (this.saving() || field === 'isActive') return;
    this.draft.update(current => ({ ...current, [field]: value }));
    this.fieldErrors.update(errors => {
      const next = { ...errors };
      delete next[field];
      delete next['totalPercent'];
      return next;
    });
    if (!this.blocked()) this.conflictError.set('');
  }

  updateDate(field: 'startDate' | 'endDate', event: Event): void {
    const value = normalizeFish24Digits(this.inputValue(event));
    const digits = value.replace(/\D/g, '');
    const formatted = /^(?:\d{8}|\d{4}\/\d{4}|\d{4}\/\d{2}\/\d{2})$/.test(value) && digits.length === 8
      ? digits.slice(0, 4) + '/' + digits.slice(4, 6) + '/' + digits.slice(6)
      : value;
    (event.target as HTMLInputElement).value = formatted;
    this.updateDraft(field, formatted);
  }

  updatePercent(field: 'taxPercent' | 'dutyPercent', event: Event): void {
    const normalized = normalizeFish24Digits(this.inputValue(event)).replace(/٫|,/g, '.');
    this.updateDraft(field, normalized);
  }

  fieldError(field: string): string { return this.fieldErrors()[field] ?? ''; }

  private validate(): VatSettingDraft | null {
    const draft = this.draft();
    const errors: Record<string, string> = {};
    const startDate = normalizeJalaliDate(draft.startDate);
    const endDate = normalizeJalaliDate(draft.endDate);
    if (!draft.title.trim() || draft.title.length > 500) errors['title'] = 'عنوان الزامی و حداکثر ۵۰۰ نویسه است.';
    if (!startDate) errors['startDate'] = 'تاریخ شروع معتبر نیست.';
    if (!endDate) errors['endDate'] = 'تاریخ پایان معتبر نیست.';
    if (startDate && endDate && startDate > endDate) errors['endDate'] = 'تاریخ پایان نمی‌تواند قبل از شروع باشد.';
    for (const key of ['taxPercent', 'dutyPercent'] as const) {
      const value = normalizeFish24Digits(draft[key]).trim().replace(/٫|,/g, '.');
      if (validateVatPercent(value) === null || /\.[0-9]{4}[0-9]*[1-9]/.test(value)) {
        errors[key] = 'درصد باید بین صفر و ۱۰۰ و با حداکثر چهار رقم اعشار باشد.';
      }
    }
    const tax = validateVatPercent(draft.taxPercent);
    const duty = validateVatPercent(draft.dutyPercent);
    if (tax !== null && duty !== null && Math.round(tax * 10000) + Math.round(duty * 10000) > 1000000) {
      errors['totalPercent'] = 'جمع مالیات و عوارض نمی‌تواند بیشتر از ۱۰۰ درصد باشد.';
    }
    this.fieldErrors.set(errors);
    if (Object.keys(errors).length || !startDate || !endDate) return null;
    return { ...draft, startDate, endDate, isActive: false };
  }

  save(event: Event): void {
    event.preventDefault();
    const row = this.editing();
    if (!this.formOpen() || row?.isActive || !this.canManage() || this.saving() || this.blocked()) return;
    const body = this.validate();
    if (body) this.send(row ? 'PUT' : 'POST', row, body);
  }

  confirmToggle(): void {
    const row = this.toggleTarget();
    if (!row?.isActive || !this.canManage() || this.saving() || this.blocked()) return;
    this.send('PATCH', row, { isActive: false });
  }

  private send(method: 'POST' | 'PUT' | 'PATCH', row: VatRow | null, body: VatSettingDraft | { isActive: false }): void {
    if (row && !/^[a-f0-9]{64}$/.test(row.version)) {
      this.commandFailure(428, '');
      return;
    }
    const url = row ? API + '/' + row.id + (method === 'PATCH' ? '/status' : '') : API;
    const headers = row ? { ...accountCsrf(), 'If-Match': '"' + row.version + '"' } : accountCsrf();
    this.exportRequest?.unsubscribe();
    this.saving.set(true);
    this.conflictError.set('');
    this.http.request<VatResult>(method, url, { body, headers, observe: 'response' })
      .pipe(timeout(15000), takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false)))
      .subscribe({
        next: response => {
          const result = response.body;
          if (response.status !== (method === 'POST' ? 201 : 200) || !result ||
              !Number.isSafeInteger(result.id) || result.id <= 0 || (row && row.id !== result.id) ||
              result.isActive !== false || !/^[a-f0-9]{64}$/.test(result.version)) {
            this.commandFailure(0, '');
            return;
          }
          this.saving.set(false);
          this.closeForm();
          this.cancelToggle();
          this.toast.show(method === 'PATCH' ? 'تنظیم غیرفعال شد.' : 'تنظیم غیرفعال ذخیره شد.', 'success');
          this.load();
        },
        error: failure => this.commandFailure(failure.status, failure.error?.error?.code)
      });
  }

  private commandFailure(status: number, code: string): void {
    const messages: Record<string, string> = {
      VAT_INVOICE_PROTECTED: 'در بازهٔ فعلی فاکتور صادر شده است. ویرایش این تنظیم ممکن نیست.',
      VAT_ISSUE_DATE_UNKNOWN: 'تاریخ صدور یک فاکتور قدیمی مشخص نیست. تا تأیید تاریخ، ویرایش این بازه مسدود است.',
      VAT_PERIOD_UNKNOWN: 'بازهٔ فعلی قابل تأیید نیست. ویرایش متوقف شد.',
      VAT_ACTIVATION_BLOCKED: 'فعال‌سازی تا هماهنگی با سامانهٔ قدیمی ممکن نیست.',
      VAT_ACTIVE_EDIT_BLOCKED: 'ویرایش تنظیم فعال امکان‌پذیر نیست.'
    };
    const refresh = !status || status >= 500 || [404, 412, 428].includes(status);
    this.needsRefresh.set(refresh);
    this.blocked.set(refresh || status === 409 || status === 403);
    this.conflictError.set(messages[code] ?? (status === 412 || status === 428
      ? 'نسخهٔ تنظیم به‌روز نیست. فهرست را بازخوانی و پیش از ذخیره، نسخهٔ جدید را بررسی کنید.'
      : status === 403 ? 'مجوز انجام این عملیات را ندارید یا نشست معتبر نیست.'
      : status === 422 ? 'عنوان، تاریخ‌ها و درصدها را بررسی کنید.'
      : status === 404 ? 'این تنظیم دیگر در دسترس نیست.'
      : 'نتیجهٔ ثبت تأیید نشد. پیش از تلاش دوباره، فهرست را بازخوانی کنید.'));
  }

  private persistFilters(): void { const filters = { title: this.titleFilter(), inactiveOnly: this.inactiveOnly() }; if (!filters.title && !filters.inactiveOnly) this.preferences.resetFilters(LIST_ID); else this.preferences.saveFilters(LIST_ID, filters); }
}
