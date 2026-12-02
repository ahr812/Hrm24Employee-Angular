import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EscToCloseDirective } from '../../../../shared/directives/esc-to-close.directive';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { Fish24RolePreviewService } from '../../../../core/fish24/dev/fish24-role-preview.service';
import { Fish24RoleId } from '../../../../core/fish24/models/fish24-role.model';
import { Fish24PermissionService } from '../../../../core/fish24/permissions/fish24-permission.service';
import { FISH24_PERMISSIONS } from '../../../../core/fish24/permissions/fish24-permissions';
import { BusinessUserPreviewService, BusinessUserRecord, BusinessUserRole, EmployerApprovalState, UserRank } from './business-user-preview.service';
import { InternalListColumn, InternalListColumnSearches, InternalListSort, filterByInternalListColumns, nextInternalListSort, sortInternalListRows } from '../../../../shared/ui/data-list/internal-list.model';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { PlainXlsxService } from '../../../../shared/ui/data-list/plain-xlsx.service';
import { InternalSmsHistoryPreviewService } from '../sms/internal-sms-history-preview.service';
import { employerActionQuery } from './employer-list-navigation';

type UserCapability = Fish24RoleId;
type RoleFilter = 'all' | BusinessUserRole;
type ActiveFilter = 'all' | 'active' | 'inactive';
type Rank = UserRank;
type RankFilter = 'all' | Rank;
type EmployerApprovalFilter = 'all' | EmployerApprovalState;
type DocumentActivityFilter = 'all' | 'sent' | 'not-sent';
type ConfirmationActionType = 'activation' | 'employer-approval' | 'enter-user-account';

interface RoleFilterOption {
  readonly id: RoleFilter;
  readonly label: string;
}

interface PendingConfirmation {
  readonly type: ConfirmationActionType;
  readonly userId: number;
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly targetEmployerApproval?: EmployerApprovalState;
}

interface DeferredAction {
  readonly label: string;
  readonly hiddenForSupport?: boolean;
  readonly employerOnly?: boolean;
}

interface BusinessUserMainFilters {
  readonly name: string;
  readonly mobile: string;
  readonly company: string;
  readonly role: RoleFilter;
  readonly rank: RankFilter;
  readonly active: ActiveFilter;
  readonly employerApproval: EmployerApprovalFilter;
  readonly documentActivity: DocumentActivityFilter;
}

type GroupSmsAudience = 'search-results' | 'all';

const INTERNAL_ROLE_IDS: readonly Fish24RoleId[] = [
  'super-admin',
  'sales-expert',
  'support-expert'
];

const ROLE_LABELS: Readonly<Record<UserCapability, string>> = {
  'super-admin': 'مدیر سامانه',
  'sales-expert': 'کارشناس فروش',
  'support-expert': 'کارشناس پشتیبانی',
  employer: 'کارفرما',
  employee: 'کارمند'
};

const BUSINESS_USER_COLUMNS: readonly InternalListColumn<BusinessUserRecord>[] = [
  { id: 'id', label: 'شناسه', value: user => user.id, exportValue: user => String(user.id), minWidth: '7rem', ltr: true },
  { id: 'joinedAt', label: 'عضویت', value: user => user.joinedAt, minWidth: '9rem', ltr: true },
  { id: 'roles', label: 'نقش', value: user => user.roles.map(role => ROLE_LABELS[role]).join('، '), exportValue: user => user.roles.map(role => ROLE_LABELS[role]).join('، '), minWidth: '10rem' },
  { id: 'fullName', label: 'نام و نام خانوادگی', value: user => user.fullName ?? '', minWidth: '13rem' },
  { id: 'mobile', label: 'موبایل', value: user => user.mobile, exportValue: user => user.mobile, minWidth: '10rem', ltr: true },
  { id: 'companyName', label: 'نام شرکت', value: user => user.companyName, minWidth: '13rem' },
  { id: 'userType', label: 'نوع', value: user => user.userType, minWidth: '7rem' },
  { id: 'rank', label: 'رتبه', value: user => user.rank, exportValue: user => user.rank, minWidth: '6rem' },
  { id: 'hasFreeCredit', label: 'اعتباری', value: user => user.hasFreeCredit ? 'بله' : 'خیر', minWidth: '7rem' },
  { id: 'freeCreditExpiresAt', label: 'انقضای اعتبار', value: user => user.freeCreditExpiresAt ?? '', minWidth: '9rem', ltr: true },
  { id: 'isActive', label: 'وضعیت', value: user => user.isActive ? 'فعال' : 'غیرفعال', minWidth: '7rem' },
  { id: 'employerApproval', label: 'تأیید کارفرما', value: user => user.roles.includes('employer') ? ({ approved: 'تایید شده', rejected: 'تایید نشده', pending: 'در انتظار تایید' }[user.employerApproval ?? 'pending']) : '', exportValue: user => user.roles.includes('employer') ? ({ approved: 'تایید شده', rejected: 'تایید نشده', pending: 'در انتظار تایید' }[user.employerApproval ?? 'pending']) : '', minWidth: '10rem' },
  { id: 'hasSentDocuments', label: 'ارسال سند', value: user => user.hasSentDocuments ? 'ارسال کرده' : 'بدون سند', minWidth: '8rem' },
  { id: 'lastOtpAt', label: 'آخرین OTP', value: user => user.lastOtpAt ?? '', minWidth: '12rem', ltr: true },
  { id: 'otpCount', label: 'تعداد OTP', value: user => user.otpCount, exportValue: user => user.otpCount, minWidth: '7rem' }
];

const BUSINESS_USER_LIST_ID = 'business-users';

const BUSINESS_USER_FILTER_DEFAULTS: BusinessUserMainFilters = {
  name: '',
  mobile: '',
  company: '',
  role: 'all',
  rank: 'all',
  active: 'all',
  employerApproval: 'all',
  documentActivity: 'all'
};

function validateBusinessUserFilters(value: unknown): BusinessUserMainFilters | null {
  if (typeof value !== 'object' || value === null) return null;
  const filters = value as Partial<Record<keyof BusinessUserMainFilters, unknown>>;
  const roleValues: readonly RoleFilter[] = ['all', 'employer', 'employee'];
  const activeValues: readonly ActiveFilter[] = ['all', 'active', 'inactive'];
  const approvalValues: readonly EmployerApprovalFilter[] = ['all', 'approved', 'rejected', 'pending'];
  const documentValues: readonly DocumentActivityFilter[] = ['all', 'sent', 'not-sent'];
  return {
    name: typeof filters.name === 'string' ? filters.name : '',
    mobile: typeof filters.mobile === 'string' ? filters.mobile : '',
    company: typeof filters.company === 'string' ? filters.company : '',
    role: roleValues.includes(filters.role as RoleFilter) ? filters.role as RoleFilter : 'all',
    rank: filters.rank === 'all' || [1, 2, 3, 4, 5].includes(filters.rank as number) ? filters.rank as RankFilter : 'all',
    active: activeValues.includes(filters.active as ActiveFilter) ? filters.active as ActiveFilter : 'all',
    employerApproval: approvalValues.includes(filters.employerApproval as EmployerApprovalFilter) ? filters.employerApproval as EmployerApprovalFilter : 'all',
    documentActivity: documentValues.includes(filters.documentActivity as DocumentActivityFilter) ? filters.documentActivity as DocumentActivityFilter : 'all'
  };
}

const DEFERRED_ACTIONS: readonly DeferredAction[] = [
  { label: 'تخصیص کوپن', hiddenForSupport: true },
  { label: 'لیست کوپن‌ها', hiddenForSupport: true },
  { label: 'ثبت نظر کارفرما', employerOnly: true }
];

@Component({
  selector: 'app-internal-users',
  standalone: true,
  imports: [FormsModule, EscToCloseDirective, IconComponent],
  template: `
    <div class="mx-auto max-w-[95%] space-y-4 animate-fade-in-up sm:space-y-5" dir="rtl">
      @if (hasUserManagementAccess()) {
        <header class="flex min-w-0 items-center gap-3 sm:gap-4">
          <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 sm:h-14 sm:w-14">
            <ui-icon name="users" [size]="29" class="text-primary"></ui-icon>
          </div>
          <div class="min-w-0">
            <h1 class="text-2xl font-bold text-primary sm:text-3xl">فهرست کاربران</h1>
            <p class="mt-0.5 text-sm leading-6 text-muted sm:mt-1 sm:text-base">مشاهده و مدیریت هویت‌های سراسری کاربران فیش۲۴</p>
          </div>
        </header>

        <section class="rounded-2xl border border-border bg-surface p-3 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-5" aria-labelledby="internal-user-filters-title">
          <div class="mb-3 flex items-center gap-3">
            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ui-icon name="sliders" [size]="19"></ui-icon>
            </div>
            <div>
              <h2 id="internal-user-filters-title" class="text-base font-extrabold text-foreground dark:text-slate-100 sm:text-lg">فیلتر کاربران</h2>
              <p class="mt-0.5 text-xs text-muted">فیلتر فهرست بر اساس مشخصات قطعی کاربر</p>
            </div>
          </div>

          <form class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" (submit)="applySearch($event)">
            <div>
              <label for="internal-user-role-filter" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">نقش</label>
              <select
                id="internal-user-role-filter"
                [ngModel]="roleFilter()"
                [ngModelOptions]="{ standalone: true }"
                (ngModelChange)="onRoleFilterChange($event)"
                class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                @for (role of roleOptions; track role.id) {
                  <option [value]="role.id">{{ role.label }}</option>
                }
              </select>
            </div>

            <div>
              <label for="internal-user-rank-filter" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">رتبه</label>
              <select id="internal-user-rank-filter" [ngModel]="rankFilter()" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onRankFilterChange($event)" class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                <option [ngValue]="'all'">لطفا رتبه را انتخاب کنید</option>
                @for (rank of rankOptions; track rank) {<option [ngValue]="rank">{{ formatNumber(rank) }}</option>}
              </select>
            </div>

            <div>
              <label for="internal-user-name-filter" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">نام</label>
              <input id="internal-user-name-filter" type="search" autocomplete="off" [value]="nameDraft()" (input)="onTextFilterInput($event, 'name')" class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100" placeholder="نام">
            </div>

            <div>
              <label for="internal-user-mobile-filter" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">موبایل</label>
              <input id="internal-user-mobile-filter" type="search" inputmode="numeric" autocomplete="off" dir="ltr" [value]="mobileDraft()" (input)="onTextFilterInput($event, 'mobile')" class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100" placeholder="موبایل">
            </div>

            <div>
              <label for="internal-user-company-filter" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">نام شرکت</label>
              <input id="internal-user-company-filter" type="search" autocomplete="off" [value]="companyDraft()" (input)="onTextFilterInput($event, 'company')" class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100" placeholder="نام شرکت">
            </div>

            <div>
              <label for="internal-user-approval-filter" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">تأیید کارفرما</label>
              <select id="internal-user-approval-filter" [ngModel]="employerApprovalFilter()" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onEmployerApprovalFilterChange($event)" class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                <option value="all">مشاهده همه</option>
                <option value="approved">تایید شده</option>
                <option value="rejected">تایید نشده</option>
                <option value="pending">در انتظار تایید</option>
              </select>
            </div>

            <div>
              <label for="internal-user-active-filter" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">وضعیت کاربر</label>
              <select
                id="internal-user-active-filter"
                [ngModel]="activeFilter()"
                [ngModelOptions]="{ standalone: true }"
                (ngModelChange)="onActiveFilterChange($event)"
                class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                <option value="all">مشاهده همه</option>
                <option value="active">فقط کاربران فعال</option>
                <option value="inactive">فقط کاربران غیر فعال</option>
              </select>
            </div>

            <div>
              <label for="internal-user-document-filter" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">وضعیت ارسال سند</label>
              <select id="internal-user-document-filter" [ngModel]="documentActivityFilter()" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onDocumentActivityFilterChange($event)" class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                <option value="all">مشاهده همه</option>
                <option value="sent">فقط سند ارسال کرده ها</option>
                <option value="not-sent">فقط بدون سند ها</option>
              </select>
            </div>

            <div class="grid grid-cols-2 gap-2 sm:col-span-2 xl:col-span-4 xl:justify-self-end">
              <button type="submit" class="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white transition-colors hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary/30">
                <ui-icon name="search" [size]="17"></ui-icon>
                جستجو
              </button>
              <button type="button" (click)="showAll()" class="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-bold text-foreground transition-colors hover:bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                مشاهده همه
              </button>
            </div>
          </form>
        </section>

        <section class="rounded-2xl border border-border bg-surface p-3 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-5" aria-labelledby="internal-user-list-title">
          <div class="flex flex-col gap-3 border-b border-border pb-3 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 id="internal-user-list-title" class="text-base font-extrabold text-foreground dark:text-slate-100 sm:text-lg" aria-live="polite">
                فهرست کاربران ({{ formatNumber(tableUsers().length) }} رکورد)
              </h2>
              <p class="mt-0.5 text-xs leading-5 text-muted">هر موبایل فقط یک هویت سراسری دارد؛ نقش‌های هم‌زمان در همان ردیف نمایش داده می‌شوند.</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <div class="relative">
                <button id="business-users-columns-button" type="button" (click)="columnChooserOpen.set(!columnChooserOpen())" [attr.aria-expanded]="columnChooserOpen()" aria-controls="business-users-columns-panel" class="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-xs font-bold text-foreground hover:bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700">
                  <ui-icon name="sliders" [size]="16"></ui-icon>انتخاب ستون‌ها
                </button>
                @if (columnChooserOpen()) {
                  <div id="business-users-columns-panel" class="absolute left-0 top-full z-30 mt-2 w-64 rounded-xl border border-border bg-surface p-3 shadow-xl dark:border-slate-600 dark:bg-slate-800">
                    <p class="mb-2 text-xs font-extrabold text-foreground dark:text-slate-100">ستون‌های قابل نمایش</p>
                    <div class="max-h-64 space-y-1 overflow-y-auto">
                      @for (column of columns; track column.id) {
                        <label class="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-xs font-semibold text-foreground hover:bg-background dark:text-slate-200 dark:hover:bg-slate-700">
                          <input type="checkbox" [attr.data-column-toggle]="column.id" [checked]="isColumnVisible(column.id)" [disabled]="isOnlyVisibleColumn(column.id)" (change)="toggleColumn(column.id, $event)" class="h-4 w-4 accent-primary">
                          {{ column.label }}
                        </label>
                      }
                    </div>
                    <button type="button" (click)="restoreDefaultColumns()" class="mt-2 min-h-9 w-full rounded-lg border border-primary/30 px-2 text-xs font-bold text-primary hover:bg-primary/10">بازگردانی ستون‌های پیش‌فرض</button>
                  </div>
                }
              </div>
              @if (canExportUsers()) {
                <button id="business-users-excel-export" type="button" (click)="exportFilteredUsers()" class="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-success/35 px-3 text-xs font-bold text-success transition-colors hover:bg-success/10 focus:outline-none focus:ring-2 focus:ring-success/25">
                  <ui-icon name="download" [size]="16"></ui-icon>خروجی Excel
                </button>
              }
              <button type="button" (click)="openCreateUser()" class="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-success px-3 text-xs font-bold text-white transition-colors hover:bg-success/90 focus:outline-none focus:ring-2 focus:ring-success/25">
                <ui-icon name="plus" [size]="16"></ui-icon>کارمند جدید
              </button>
              <button type="button" (click)="openGroupSms()" class="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-bold text-white transition-colors hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary/25">
                <ui-icon name="message-square" [size]="16"></ui-icon>ارسال پیامک گروهی
              </button>
            </div>
          </div>

          @if (filteredUsers().length > 0) {
            <div id="business-users-table-scroll" class="mt-3 max-w-full overflow-x-auto rounded-xl border border-border dark:border-slate-700">
              <table class="w-max min-w-full text-xs">
                <thead class="bg-background/80 dark:bg-slate-900/60">
                  <tr>
                    @for (column of visibleColumns(); track column.id) {
                      <th class="px-2 py-2 text-right align-top font-bold text-muted" [style.min-width]="column.minWidth">
                        <button type="button" (click)="cycleSort(column.id)" [attr.aria-label]="sortAriaLabel(column)" class="flex min-h-7 w-full items-center justify-between gap-2 text-right font-bold hover:text-primary focus:outline-none focus:text-primary">
                          <span>{{ column.label }}</span><span class="text-sm text-primary" aria-hidden="true">{{ sortIndicator(column.id) }}</span>
                        </button>
                        <input type="search" autocomplete="off" [attr.data-column-search]="column.id" [attr.aria-label]="'جستجو در ستون ' + column.label" [value]="columnSearches()[column.id] || ''" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()" (input)="setColumnSearch(column.id, inputValue($event))" class="mt-1.5 h-8 w-full rounded-lg border border-border bg-surface px-2 text-[11px] font-normal text-foreground outline-none placeholder:text-muted focus:border-primary focus:ring-1 focus:ring-primary/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100" placeholder="جستجو">
                      </th>
                    }
                    <th class="sticky left-0 z-10 min-w-20 bg-background/95 px-2 py-2 text-center font-bold text-muted dark:bg-slate-900">عملیات</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border dark:divide-slate-700">
                  @for (user of tableUsers(); track user.id) {
                    <tr class="transition-colors hover:bg-primary/5 dark:hover:bg-primary/10">
                      @for (column of visibleColumns(); track column.id) {
                        <td class="px-2 py-2.5 text-right align-top font-semibold text-foreground dark:text-slate-200" [attr.data-column-cell]="column.id" [style.min-width]="column.minWidth" [attr.dir]="column.ltr ? 'ltr' : null">
                          @switch (column.id) {
                            @case ('roles') { <div class="flex flex-wrap gap-1" dir="rtl">@for (role of user.roles; track role) {<span class="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-bold text-primary">{{ roleLabel(role) }}</span>}</div> }
                            @case ('fullName') { <span class="flex items-start gap-1" dir="rtl">@if (isEmployerApprovalPending(user)) {<span title="در انتظار تأیید کارفرما" aria-label="در انتظار تأیید کارفرما" class="inline-flex shrink-0 text-warning"><ui-icon name="alert-triangle" [size]="14"></ui-icon></span>}<span [class.text-danger]="!user.fullName" class="font-bold">{{ user.fullName || 'کاربر پروفایلش را تکمیل نکرده' }}</span></span> }
                            @case ('isActive') { <span [class]="statusClass(user.isActive)">{{ user.isActive ? 'فعال' : 'غیرفعال' }}</span> }
                            @case ('employerApproval') { @if (hasEmployerCapability(user)) {<span [class]="approvalClass(user.employerApproval)">{{ employerApprovalLabel(user.employerApproval) }}</span>} @else {<span class="text-muted">—</span>} }
                            @default { {{ displayColumnValue(column, user) }} }
                          }
                        </td>
                      }
                      <td class="sticky left-0 z-[1] bg-surface px-2 py-2.5 text-center align-top dark:bg-slate-800">
                        <button type="button" (click)="openOperations(user)" [attr.aria-label]="'عملیات کاربر ' + user.mobile" class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-primary/30 text-primary transition-colors hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary/25">
                          <ui-icon name="sliders" [size]="15"></ui-icon>
                          <span class="sr-only">عملیات</span>
                        </button>
                      </td>
                    </tr>
                  }
                  @if (!tableUsers().length) {
                    <tr><td [attr.colspan]="visibleColumns().length + 1" class="px-4 py-8 text-center text-sm font-semibold text-muted">رکوردی مطابق جستجوی ستون‌ها یافت نشد.</td></tr>
                  }
                </tbody>
              </table>
            </div>

            <div class="hidden">
              @for (user of filteredUsers(); track user.id) {
                <article class="rounded-xl border border-border bg-background/55 p-3 dark:border-slate-700 dark:bg-slate-900/40">
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                      <p class="flex items-start gap-1.5 font-bold text-foreground dark:text-slate-100">
                        @if (isEmployerApprovalPending(user)) {
                          <span title="در انتظار تأیید کارفرما" aria-label="در انتظار تأیید کارفرما" class="mt-0.5 inline-flex shrink-0 text-warning"><ui-icon name="alert-triangle" [size]="16"></ui-icon></span>
                        }
                        <span>{{ user.fullName || 'کاربر پروفایلش را تکمیل نکرده' }}</span>
                      </p>
                      <p class="mt-1 text-sm font-semibold text-muted" dir="ltr">{{ user.mobile }}</p>
                    </div>
                    <span [class]="statusClass(user.isActive)">{{ user.isActive ? 'فعال' : 'غیرفعال' }}</span>
                  </div>

                  <dl class="mt-3 grid grid-cols-2 gap-2 border-y border-border py-2.5 text-xs dark:border-slate-700">
                    <div>
                      <dt class="text-muted">عضویت</dt>
                      <dd class="mt-1 font-bold text-foreground dark:text-slate-200">{{ user.joinedAt }}</dd>
                    </div>
                    <div>
                      <dt class="text-muted">نام شرکت</dt>
                      <dd class="mt-1 min-h-4 font-bold text-foreground dark:text-slate-200">{{ user.companyName }}</dd>
                    </div>
                    <div>
                      <dt class="text-muted">نوع</dt>
                      <dd class="mt-1 font-bold text-foreground dark:text-slate-200">{{ user.userType }}</dd>
                    </div>
                    <div>
                      <dt class="text-muted">رتبه</dt>
                      <dd class="mt-1 font-bold text-foreground dark:text-slate-200">{{ formatNumber(user.rank) }}</dd>
                    </div>
                    <div>
                      <dt class="text-muted">اعتباری</dt>
                      <dd class="mt-1 font-bold" [class.text-success]="user.hasFreeCredit" [class.text-muted]="!user.hasFreeCredit">{{ user.hasFreeCredit ? 'بله' : 'خیر' }}</dd>
                    </div>
                    <div>
                      <dt class="text-muted">وضعیت کارفرما</dt>
                      <dd class="mt-1">
                        @if (hasEmployerCapability(user)) {
                          <span [class]="approvalClass(user.employerApproval)">{{ employerApprovalLabel(user.employerApproval) }}</span>
                        } @else {
                          <span class="font-bold text-muted">—</span>
                        }
                      </dd>
                    </div>
                  </dl>

                  <details class="border-b border-border py-2.5 text-xs dark:border-slate-700">
                    <summary class="cursor-pointer font-bold text-primary">جزئیات عملیاتی</summary>
                    <dl class="mt-2 grid grid-cols-2 gap-2">
                      <div><dt class="text-muted">کد ملی</dt><dd class="mt-1 font-bold text-foreground dark:text-slate-200" dir="ltr">{{ user.nationalId || '—' }}</dd></div>
                      <div><dt class="text-muted">انقضاء اعتبار</dt><dd class="mt-1 min-h-4 font-bold text-foreground dark:text-slate-200">{{ user.freeCreditExpiresAt || '' }}</dd></div>
                      <div><dt class="text-muted">آخرین OTP</dt><dd class="mt-1 min-h-4 font-bold text-foreground dark:text-slate-200">{{ user.lastOtpAt || '' }}</dd></div>
                      <div><dt class="text-muted">تعداد OTP</dt><dd class="mt-1 font-bold text-foreground dark:text-slate-200">{{ formatNumber(user.otpCount) }}</dd></div>
                    </dl>
                  </details>

                  <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap gap-1">@for (role of user.roles; track role) {<span class="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-bold text-primary">{{ roleLabel(role) }}</span>}</div>
                    <button type="button" (click)="openOperations(user)" [attr.aria-label]="'عملیات کاربر ' + user.mobile" class="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-primary/30 px-3 text-xs font-bold text-primary transition-colors hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary/25">
                      <ui-icon name="sliders" [size]="15"></ui-icon>
                      عملیات
                    </button>
                  </div>
                </article>
              }
            </div>
          } @else {
            <div class="mt-3 rounded-xl border border-dashed border-border bg-background/50 p-8 text-center dark:border-slate-600 dark:bg-slate-900/30">
              <ui-icon name="search" [size]="30" class="mx-auto text-muted"></ui-icon>
              <p class="mt-2 text-sm font-bold text-foreground dark:text-slate-200">کاربری مطابق فیلترها پیدا نشد.</p>
            </div>
          }
        </section>

        @if (isCreateUserOpen()) {
          <div appEscToClose (escPressed)="closeCreateUser()" class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-3 pt-5 backdrop-blur-sm sm:items-center sm:pt-3" (click)="closeCreateUser()">
            <section role="dialog" aria-modal="true" aria-labelledby="internal-create-user-title" class="my-auto w-full max-w-3xl rounded-2xl border border-border bg-surface shadow-2xl dark:border-slate-700 dark:bg-slate-800" (click)="$event.stopPropagation()">
              <div class="flex items-center justify-between border-b border-border p-4 dark:border-slate-700">
                <h2 id="internal-create-user-title" class="text-lg font-extrabold text-foreground dark:text-slate-100">ایجاد کاربر</h2>
                <button type="button" (click)="closeCreateUser()" aria-label="بستن ایجاد کاربر" class="rounded-lg p-2 text-muted hover:bg-background focus:outline-none focus:ring-2 focus:ring-primary/25 dark:hover:bg-slate-700"><ui-icon name="x" [size]="19"></ui-icon></button>
              </div>

              <form class="p-4 sm:p-5" (submit)="createEmployee($event)" novalidate>
                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label for="new-employee-full-name" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">نام کامل</label>
                    <input id="new-employee-full-name" type="text" autocomplete="name" [value]="newEmployeeName()" (input)="newEmployeeName.set(inputValue($event))" class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                  </div>
                  <div>
                    <label for="new-employee-mobile" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">موبایل</label>
                    <input id="new-employee-mobile" type="text" inputmode="numeric" maxlength="11" autocomplete="tel" dir="ltr" [value]="newEmployeeMobile()" (input)="onNewEmployeeNumericInput($event, 'mobile')" [attr.aria-invalid]="createUserAttempted() && !isNewEmployeeMobileValid()" class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-bold text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                    @if (createUserAttempted() && !isNewEmployeeMobileValid()) {<p role="alert" class="mt-1.5 text-xs font-semibold text-danger">{{ newEmployeeMobileError() }}</p>}
                  </div>
                  <div>
                    <label for="new-employee-national-id" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">کد ملی</label>
                    <input id="new-employee-national-id" type="text" inputmode="numeric" maxlength="10" autocomplete="off" dir="ltr" [value]="newEmployeeNationalId()" (input)="onNewEmployeeNumericInput($event, 'nationalId')" [attr.aria-invalid]="createUserAttempted() && !isNewEmployeeNationalIdValid()" class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-bold text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                    @if (createUserAttempted() && !isNewEmployeeNationalIdValid()) {<p role="alert" class="mt-1.5 text-xs font-semibold text-danger">کد ملی باید دقیقاً ۱۰ رقم باشد.</p>}
                  </div>
                  <div>
                    <label for="new-employee-email" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">ایمیل</label>
                    <input id="new-employee-email" type="email" autocomplete="email" dir="ltr" [value]="newEmployeeEmail()" (input)="newEmployeeEmail.set(inputValue($event))" [attr.aria-invalid]="createUserAttempted() && !isNewEmployeeEmailValid()" class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                    @if (createUserAttempted() && !isNewEmployeeEmailValid()) {<p role="alert" class="mt-1.5 text-xs font-semibold text-danger">ایمیل واردشده معتبر نیست.</p>}
                  </div>
                  <div>
                    <label for="new-employee-birth-date" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">تاریخ تولد</label>
                    <input id="new-employee-birth-date" type="text" autocomplete="off" dir="ltr" [value]="newEmployeeBirthDate()" (input)="newEmployeeBirthDate.set(inputValue($event))" class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                  </div>
                  <div class="sm:col-span-2">
                    <label for="new-employee-description" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">توضیحات</label>
                    <textarea id="new-employee-description" rows="3" [value]="newEmployeeDescription()" (input)="newEmployeeDescription.set(inputValue($event))" class="w-full resize-y rounded-xl border border-border bg-background px-3 py-2.5 text-sm leading-6 text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"></textarea>
                  </div>
                </div>

                <div class="mt-5 flex border-t border-border pt-4 dark:border-slate-700">
                  <button type="submit" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-success px-5 text-sm font-bold text-white hover:bg-success/90 focus:outline-none focus:ring-2 focus:ring-success/25"><ui-icon name="check" [size]="17"></ui-icon>ثبت کاربر</button>
                </div>
              </form>
            </section>
          </div>
        }

        @if (isGroupSmsOpen()) {
          <div appEscToClose (escPressed)="closeGroupSms()" class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-3 pt-5 backdrop-blur-sm sm:items-center sm:pt-3" (click)="closeGroupSms()">
            <section role="dialog" aria-modal="true" aria-labelledby="internal-group-sms-title" class="my-auto w-full max-w-3xl rounded-2xl border border-border bg-surface shadow-2xl dark:border-slate-700 dark:bg-slate-800" (click)="$event.stopPropagation()">
              <div class="flex items-center justify-between border-b border-border p-4 dark:border-slate-700">
                <h2 id="internal-group-sms-title" class="text-lg font-extrabold text-foreground dark:text-slate-100">ارسال پیامک به کارفرما</h2>
                <button type="button" (click)="closeGroupSms()" aria-label="بستن ارسال پیامک گروهی" class="rounded-lg p-2 text-muted hover:bg-background focus:outline-none focus:ring-2 focus:ring-primary/25 dark:hover:bg-slate-700"><ui-icon name="x" [size]="19"></ui-icon></button>
              </div>

              <form class="p-4 sm:p-5" (submit)="submitGroupSms($event)" novalidate>
                <label for="group-sms-message" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">متن</label>
                <textarea id="group-sms-message" rows="3" [value]="groupSmsMessage()" (input)="groupSmsMessage.set(inputValue($event))" [attr.aria-invalid]="groupSmsAttempted() && !groupSmsMessage().trim()" class="w-full resize-y rounded-xl border border-border bg-background px-3 py-2.5 text-sm leading-6 text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"></textarea>
                @if (groupSmsAttempted() && !groupSmsMessage().trim()) {<p role="alert" class="mt-1.5 text-xs font-semibold text-danger">متن پیامک را وارد کنید.</p>}

                <fieldset class="mt-4 space-y-2 border-b border-border pb-4 dark:border-slate-700">
                  <label class="flex cursor-pointer items-center gap-2 text-sm font-bold text-foreground dark:text-slate-200">
                    <input type="radio" name="group-sms-audience" value="search-results" [checked]="groupSmsAudience() === 'search-results'" (change)="groupSmsAudience.set('search-results')" class="h-4 w-4 accent-primary">
                    ارسال به نتایج جستجو
                  </label>
                  <label class="flex cursor-pointer items-center gap-2 text-sm font-bold text-foreground dark:text-slate-200">
                    <input type="radio" name="group-sms-audience" value="all" [checked]="groupSmsAudience() === 'all'" (change)="groupSmsAudience.set('all')" class="h-4 w-4 accent-primary">
                    ارسال به همه
                  </label>
                </fieldset>

                <div class="mt-4 flex">
                  <button type="submit" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-white hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary/25"><ui-icon name="check" [size]="17"></ui-icon>ارسال</button>
                </div>
              </form>
            </section>
          </div>
        }

        @if (operationsUser(); as user) {
          <div appEscToClose (escPressed)="closeOperations()" class="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm sm:items-center" (click)="closeOperations()">
            <section role="dialog" aria-modal="true" aria-labelledby="internal-user-operations-title" class="my-auto w-full max-w-lg rounded-2xl border border-border bg-surface shadow-2xl dark:border-slate-700 dark:bg-slate-800" (click)="$event.stopPropagation()">
              <div class="flex items-start justify-between gap-3 border-b border-border p-4 dark:border-slate-700">
                <div>
                  <h2 id="internal-user-operations-title" class="text-lg font-extrabold text-foreground dark:text-slate-100">عملیات کاربر</h2>
                  <p class="mt-1 text-sm font-semibold text-muted" dir="ltr">{{ user.mobile }}</p>
                </div>
                <button type="button" (click)="closeOperations()" aria-label="بستن عملیات" class="rounded-lg p-2 text-muted hover:bg-background focus:outline-none focus:ring-2 focus:ring-primary/25 dark:hover:bg-slate-700"><ui-icon name="x" [size]="19"></ui-icon></button>
              </div>

              <div class="p-4">
                <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button type="button" (click)="openEdit(user)" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-primary/30 px-3 text-sm font-bold text-primary hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary/25">
                    <ui-icon name="edit" [size]="17"></ui-icon>
                    ویرایش
                  </button>
                  <button type="button" (click)="requestActivationChange(user)" [class]="user.isActive ? 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-danger/30 px-3 text-sm font-bold text-danger hover:bg-danger/10 focus:outline-none focus:ring-2 focus:ring-danger/25' : 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-success/30 px-3 text-sm font-bold text-success hover:bg-success/10 focus:outline-none focus:ring-2 focus:ring-success/25'">
                    <ui-icon [name]="user.isActive ? 'lock' : 'check-circle'" [size]="17"></ui-icon>
                    {{ user.isActive ? 'غیرفعال کردن' : 'فعال کردن' }}
                  </button>
                  @if (hasEmployerCapability(user)) {
                    <button type="button" (click)="requestEmployerApprovalChange(user)" [class]="user.employerApproval !== 'approved' ? 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-sm font-bold text-white hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary/30 sm:col-span-2' : 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-warning/40 px-3 text-sm font-bold text-warning hover:bg-warning/10 focus:outline-none focus:ring-2 focus:ring-warning/25 sm:col-span-2'">
                      <ui-icon [name]="user.employerApproval !== 'approved' ? 'check-circle' : 'x'" [size]="17"></ui-icon>
                      {{ user.employerApproval !== 'approved' ? 'تأیید کارفرما' : 'عدم تأیید کارفرما' }}
                    </button>
                  }
                  <button type="button" (click)="openDirectSms(user)" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-primary/30 px-3 text-sm font-bold text-primary hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary/25">
                    <ui-icon name="message-square" [size]="17"></ui-icon>
                    ارسال پیامک
                  </button>
                  <button type="button" (click)="requestEnterUserAccount(user)" [disabled]="!canEnterUserAccount()" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-success/30 px-3 text-sm font-bold text-success hover:bg-success/10 focus:outline-none focus:ring-2 focus:ring-success/25 disabled:cursor-not-allowed disabled:opacity-40">
                    <ui-icon name="login" [size]="17"></ui-icon>
                    ورود به حساب کاربری
                  </button>
                  @if (canOpenEmployerLists(user)) {
                    <button type="button" (click)="openEmployerList(user, 'sends')" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-primary/30 px-3 text-sm font-bold text-primary hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary/25">
                      <ui-icon name="send" [size]="17"></ui-icon>
                      لیست ارسال‌ها
                    </button>
                    <button type="button" (click)="openEmployerList(user, 'transactions')" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-primary/30 px-3 text-sm font-bold text-primary hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary/25">
                      <ui-icon name="credit-card" [size]="17"></ui-icon>
                      لیست تراکنش‌ها
                    </button>
                  }
                </div>

                <div class="mt-4 border-t border-border pt-4 dark:border-slate-700">
                  <p class="mb-2 text-xs font-bold text-muted">عملیات مراحل بعد</p>
                  <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    @for (action of visibleDeferredActions(user); track action.label) {
                      <button type="button" disabled aria-disabled="true" [attr.title]="action.label + ' نیازمند تعریف جریان تجاری است'" class="flex min-h-14 cursor-not-allowed flex-col items-center justify-center gap-1 rounded-xl border border-border bg-background/60 px-2 text-xs font-bold text-muted opacity-75 dark:border-slate-700 dark:bg-slate-900/40">
                        <span>{{ action.label }}</span>
                        <span class="text-[9px] text-primary">در مرحله بعد</span>
                      </button>
                    }
                  </div>
                </div>
              </div>
            </section>
          </div>
        }

        @if (directSmsUser(); as user) {
          <div appEscToClose (escPressed)="closeDirectSms()" class="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm" (click)="closeDirectSms()">
            <section role="dialog" aria-modal="true" aria-labelledby="internal-direct-sms-title" class="w-full max-w-lg rounded-2xl border border-border bg-surface shadow-2xl dark:border-slate-700 dark:bg-slate-800" (click)="$event.stopPropagation()">
              <div class="flex items-start justify-between gap-3 border-b border-border p-4 dark:border-slate-700">
                <div>
                  <h2 id="internal-direct-sms-title" class="text-lg font-extrabold text-foreground dark:text-slate-100">ارسال پیامک</h2>
                  <p class="mt-1 text-xs leading-5 text-muted">گیرنده: {{ user.fullName || 'کاربر پروفایلش را تکمیل نکرده' }}</p>
                  <p class="text-sm font-bold text-foreground dark:text-slate-200" dir="ltr">{{ user.mobile }}</p>
                </div>
                <button type="button" (click)="closeDirectSms()" aria-label="بستن ارسال پیامک" class="rounded-lg p-2 text-muted hover:bg-background focus:outline-none focus:ring-2 focus:ring-primary/25 dark:hover:bg-slate-700"><ui-icon name="x" [size]="19"></ui-icon></button>
              </div>
              <form class="p-4" (submit)="submitDirectSms($event)" novalidate>
                <label for="internal-direct-sms-message" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">متن</label>
                <textarea id="internal-direct-sms-message" rows="4" [value]="directSmsMessage()" (input)="directSmsMessage.set(inputValue($event))" [attr.aria-invalid]="directSmsAttempted() && !directSmsMessage().trim()" class="w-full resize-y rounded-xl border border-border bg-background px-3 py-2.5 text-sm leading-6 text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"></textarea>
                @if (directSmsAttempted() && !directSmsMessage().trim()) {<p role="alert" class="mt-1.5 text-xs font-semibold text-danger">متن پیامک را وارد کنید.</p>}
                <div class="mt-4 flex flex-col-reverse gap-2 border-t border-border pt-4 dark:border-slate-700 sm:flex-row sm:justify-end">
                  <button type="button" (click)="closeDirectSms()" class="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-bold text-foreground hover:bg-background dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700">انصراف</button>
                  <button type="submit" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-white hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary/25"><ui-icon name="check" [size]="17"></ui-icon>ارسال</button>
                </div>
              </form>
            </section>
          </div>
        }

        @if (pendingConfirmation(); as confirmation) {
          <div appEscToClose (escPressed)="cancelConfirmation()" class="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm" (click)="cancelConfirmation()">
            <section role="alertdialog" aria-modal="true" aria-labelledby="internal-user-confirm-title" aria-describedby="internal-user-confirm-message" class="w-full max-w-md rounded-2xl border border-border bg-surface p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-800" (click)="$event.stopPropagation()">
              <div class="flex items-start gap-3">
                <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/10 text-warning"><ui-icon name="alert-triangle" [size]="21"></ui-icon></div>
                <div>
                  <h2 id="internal-user-confirm-title" class="text-lg font-extrabold text-foreground dark:text-slate-100">{{ confirmation.title }}</h2>
                  <p id="internal-user-confirm-message" class="mt-2 text-sm leading-7 text-muted">{{ confirmation.message }}</p>
                </div>
              </div>
              <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button type="button" (click)="cancelConfirmation()" class="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-bold text-foreground hover:bg-background dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700">انصراف</button>
                <button type="button" (click)="confirmPendingAction()" class="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-white hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary/30">{{ confirmation.confirmLabel }}</button>
              </div>
            </section>
          </div>
        }
      } @else {
        <section class="mx-auto max-w-xl rounded-2xl border border-border bg-surface p-6 text-center shadow-sm dark:border-slate-700 dark:bg-slate-800" aria-labelledby="user-management-unavailable-title">
          <ui-icon name="shield-alert" [size]="38" class="mx-auto text-muted"></ui-icon>
          <h1 id="user-management-unavailable-title" class="mt-3 text-xl font-extrabold text-foreground dark:text-slate-100">مدیریت کاربران در دسترس نیست</h1>
          <p class="mt-2 text-sm leading-6 text-muted">نقش فعال مجوز مدیریت کاربران را ندارد.</p>
        </section>
      }
    </div>
  `
})
export class InternalUsersComponent {
  private readonly permissionService = inject(Fish24PermissionService);
  private readonly previewRoleService = inject(Fish24RolePreviewService);
  private readonly toastService = inject(ToastService);
  private readonly router = inject(Router);
  private readonly businessUserService = inject(BusinessUserPreviewService);
  private readonly listPreferences = inject(InternalListPreferencesService);
  private readonly xlsxService = inject(PlainXlsxService);
  private readonly smsHistory = inject(InternalSmsHistoryPreviewService);
  private readonly restoredMainFilters = this.listPreferences.loadFilters(
    BUSINESS_USER_LIST_ID,
    BUSINESS_USER_FILTER_DEFAULTS,
    validateBusinessUserFilters
  );

  readonly deferredActions = DEFERRED_ACTIONS;
  readonly rankOptions: readonly Rank[] = [1, 2, 3, 4, 5];
  readonly roleOptions: readonly RoleFilterOption[] = [
    { id: 'all', label: 'لطفا نقش را انتخاب کنید' },
    { id: 'employer', label: 'کارفرما' },
    { id: 'employee', label: 'کارمند' }
  ];

  readonly users = this.businessUserService.users;
  readonly columns = BUSINESS_USER_COLUMNS;
  readonly defaultColumnIds = BUSINESS_USER_COLUMNS.map(column => column.id);
  readonly selectedColumnIds = signal<readonly string[]>(this.listPreferences.load(BUSINESS_USER_LIST_ID, this.defaultColumnIds, this.defaultColumnIds));
  readonly columnSearches = signal<InternalListColumnSearches>({});
  readonly tableSort = signal<InternalListSort>({ columnId: null, direction: null });
  readonly columnChooserOpen = signal(false);
  readonly visibleColumns = computed(() => this.columns.filter(column => this.selectedColumnIds().includes(column.id)));

  readonly nameDraft = signal(this.restoredMainFilters.name);
  readonly mobileDraft = signal(this.restoredMainFilters.mobile);
  readonly companyDraft = signal(this.restoredMainFilters.company);
  readonly nameQuery = signal(this.restoredMainFilters.name);
  readonly mobileQuery = signal(this.restoredMainFilters.mobile);
  readonly companyQuery = signal(this.restoredMainFilters.company);
  readonly roleFilter = signal<RoleFilter>(this.restoredMainFilters.role);
  readonly rankFilter = signal<RankFilter>(this.restoredMainFilters.rank);
  readonly activeFilter = signal<ActiveFilter>(this.restoredMainFilters.active);
  readonly employerApprovalFilter = signal<EmployerApprovalFilter>(this.restoredMainFilters.employerApproval);
  readonly documentActivityFilter = signal<DocumentActivityFilter>(this.restoredMainFilters.documentActivity);
  readonly isCreateUserOpen = signal(false);
  readonly createUserAttempted = signal(false);
  readonly newEmployeeName = signal('');
  readonly newEmployeeMobile = signal('');
  readonly newEmployeeNationalId = signal('');
  readonly newEmployeeEmail = signal('');
  readonly newEmployeeBirthDate = signal('');
  readonly newEmployeeDescription = signal('');
  readonly isGroupSmsOpen = signal(false);
  readonly groupSmsAttempted = signal(false);
  readonly groupSmsMessage = signal('');
  readonly groupSmsAudience = signal<GroupSmsAudience>('search-results');
  readonly directSmsUserId = signal<number | null>(null);
  readonly directSmsMessage = signal('');
  readonly directSmsAttempted = signal(false);
  readonly operationsUserId = signal<number | null>(null);
  readonly pendingConfirmation = signal<PendingConfirmation | null>(null);
  private groupSmsSubmissionKey = '';
  private directSmsSubmissionKey = '';

  readonly activeRoles = computed(() => this.previewRoleService.getPreviewRoles());

  readonly hasUserManagementAccess = computed(() => {
    const roles = this.activeRoles();
    return roles.some(role => INTERNAL_ROLE_IDS.includes(role))
      && this.permissionService.hasPermission(roles, FISH24_PERMISSIONS.userManagement);
  });

  readonly isSuperAdminView = computed(() => this.activeRoles().includes('super-admin'));
  readonly isSupportView = computed(() => !this.isSuperAdminView() && this.activeRoles().includes('support-expert'));
  readonly canExportUsers = computed(() => this.permissionService.canExport(this.activeRoles(), [1009]));
  readonly canEnterUserAccount = computed(() => this.permissionService.hasCode(this.activeRoles(), 1028));

  readonly filteredUsers = computed(() => {
    const name = this.normalizeSearchValue(this.nameQuery().trim());
    const mobile = this.normalizeSearchValue(this.mobileQuery().trim());
    const company = this.normalizeSearchValue(this.companyQuery().trim());
    const role = this.roleFilter();
    const rank = this.rankFilter();
    const active = this.activeFilter();
    const approval = this.employerApprovalFilter();
    const documentActivity = this.documentActivityFilter();

    return this.users().filter(user => {
      const matchesName = !name || this.normalizeSearchValue(user.fullName ?? '').includes(name);
      const matchesMobile = !mobile || this.normalizeSearchValue(user.mobile).includes(mobile);
      const matchesCompany = !company || this.normalizeSearchValue(user.companyName).includes(company);
      const matchesRole = role === 'all' || user.roles.includes(role);
      const matchesRank = rank === 'all' || user.rank === rank;
      const matchesActive = active === 'all'
        || (active === 'active' ? user.isActive : !user.isActive);
      const matchesApproval = approval === 'all' || user.employerApproval === approval;
      const matchesDocumentActivity = documentActivity === 'all'
        || (documentActivity === 'sent' ? user.hasSentDocuments : !user.hasSentDocuments);
      return matchesName && matchesMobile && matchesCompany && matchesRole
        && matchesRank && matchesActive && matchesApproval && matchesDocumentActivity;
    });
  });

  readonly columnFilteredUsers = computed(() => filterByInternalListColumns(
    this.filteredUsers(),
    this.columns,
    this.selectedColumnIds(),
    this.columnSearches()
  ));

  readonly tableUsers = computed(() => sortInternalListRows(
    this.columnFilteredUsers(),
    this.columns,
    this.tableSort()
  ));

  readonly operationsUser = computed(() => this.findUser(this.operationsUserId()));
  readonly directSmsUser = computed(() => this.findUser(this.directSmsUserId()));

  onTextFilterInput(event: Event, field: 'name' | 'mobile' | 'company'): void {
    const value = (event.target as HTMLInputElement).value;
    if (field === 'name') {
      this.nameDraft.set(value);
    } else if (field === 'mobile') {
      this.mobileDraft.set(value);
    } else {
      this.companyDraft.set(value);
    }
  }

  applySearch(event: Event): void {
    event.preventDefault();
    this.nameQuery.set(this.nameDraft().trim());
    this.mobileQuery.set(this.mobileDraft().trim());
    this.companyQuery.set(this.companyDraft().trim());
    this.persistMainFilters();
  }

  onRoleFilterChange(value: RoleFilter): void {
    this.roleFilter.set(value);
    this.persistMainFilters();
  }

  onActiveFilterChange(value: ActiveFilter): void {
    this.activeFilter.set(value);
    this.persistMainFilters();
  }

  onRankFilterChange(value: RankFilter): void {
    this.rankFilter.set(value);
    this.persistMainFilters();
  }

  onEmployerApprovalFilterChange(value: EmployerApprovalFilter): void {
    this.employerApprovalFilter.set(value);
    this.persistMainFilters();
  }

  onDocumentActivityFilterChange(value: DocumentActivityFilter): void {
    this.documentActivityFilter.set(value);
    this.persistMainFilters();
  }

  showAll(): void {
    this.nameDraft.set('');
    this.mobileDraft.set('');
    this.companyDraft.set('');
    this.nameQuery.set('');
    this.mobileQuery.set('');
    this.companyQuery.set('');
    this.roleFilter.set('all');
    this.rankFilter.set('all');
    this.activeFilter.set('all');
    this.employerApprovalFilter.set('all');
    this.documentActivityFilter.set('all');
    this.listPreferences.resetFilters(BUSINESS_USER_LIST_ID);
  }

  exportFilteredUsers(): void {
    if (!this.canExportUsers()) {
      return;
    }

    const exportColumns = this.visibleColumns();
    const headers = exportColumns.map(column => column.label);
    const rows = this.filteredUsers().map(user => exportColumns.map(column =>
      column.exportValue ? column.exportValue(user) : this.toExportCell(column.value(user))
    ));
    this.xlsxService.export('fish24-business-users.xlsx', headers, rows);
    this.toastService.show(`${this.formatNumber(rows.length)} رکورد فیلترشده برای Excel آماده شد.`, 'success');
  }

  setColumnSearch(columnId: string, value: string): void {
    this.columnSearches.update(searches => ({ ...searches, [columnId]: value }));
  }

  cycleSort(columnId: string): void {
    this.tableSort.update(current => nextInternalListSort(current, columnId));
  }

  sortIndicator(columnId: string): string {
    const sort = this.tableSort();
    if (sort.columnId !== columnId) return '↕';
    return sort.direction === 'asc' ? '↑' : '↓';
  }

  sortAriaLabel(column: InternalListColumn<BusinessUserRecord>): string {
    const sort = this.tableSort();
    const state = sort.columnId !== column.id ? 'بدون مرتب‌سازی' : sort.direction === 'asc' ? 'صعودی' : 'نزولی';
    return `${column.label}؛ وضعیت ${state}. تغییر مرتب‌سازی`;
  }

  isColumnVisible(columnId: string): boolean { return this.selectedColumnIds().includes(columnId); }
  isOnlyVisibleColumn(columnId: string): boolean { return this.isColumnVisible(columnId) && this.selectedColumnIds().length === 1; }

  toggleColumn(columnId: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const current = this.selectedColumnIds();
    const next = checked ? [...current, columnId] : current.filter(id => id !== columnId);
    if (!next.length) return;
    this.selectedColumnIds.set(this.listPreferences.save(BUSINESS_USER_LIST_ID, next, this.defaultColumnIds));
    if (!checked) {
      this.columnSearches.update(searches => ({ ...searches, [columnId]: '' }));
      if (this.tableSort().columnId === columnId) this.tableSort.set({ columnId: null, direction: null });
    }
  }

  restoreDefaultColumns(): void {
    this.selectedColumnIds.set(this.listPreferences.reset(BUSINESS_USER_LIST_ID, this.defaultColumnIds, this.defaultColumnIds));
    this.columnSearches.set({});
    this.tableSort.set({ columnId: null, direction: null });
  }

  displayColumnValue(column: InternalListColumn<BusinessUserRecord>, user: BusinessUserRecord): string {
    const value = column.value(user);
    if (value === null || value === undefined || value === '') return '';
    return typeof value === 'number' ? this.formatNumber(value) : String(value);
  }

  inputValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  openCreateUser(): void {
    this.resetNewEmployeeForm();
    this.isCreateUserOpen.set(true);
  }

  closeCreateUser(): void {
    this.isCreateUserOpen.set(false);
    this.createUserAttempted.set(false);
  }

  onNewEmployeeNumericInput(event: Event, field: 'mobile' | 'nationalId'): void {
    const input = event.target as HTMLInputElement;
    const maximumLength = field === 'mobile' ? 11 : 10;
    const value = this.normalizeDigits(input.value).slice(0, maximumLength);
    input.value = value;
    if (field === 'mobile') {
      this.newEmployeeMobile.set(value);
    } else {
      this.newEmployeeNationalId.set(value);
    }
  }

  isNewEmployeeMobileValid(): boolean {
    const mobile = this.newEmployeeMobile();
    return /^09\d{9}$/.test(mobile) && !this.users().some(user => user.mobile === mobile);
  }

  newEmployeeMobileError(): string {
    const mobile = this.newEmployeeMobile();
    if (!/^09\d{9}$/.test(mobile)) {
      return 'موبایل باید ۱۱ رقم و با ۰۹ شروع شود.';
    }
    return 'این موبایل قبلاً به‌عنوان هویت کاربر ثبت شده است.';
  }

  isNewEmployeeNationalIdValid(): boolean {
    const nationalId = this.newEmployeeNationalId();
    return !nationalId || /^\d{10}$/.test(nationalId);
  }

  isNewEmployeeEmailValid(): boolean {
    const email = this.newEmployeeEmail().trim();
    return !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  createEmployee(event: Event): void {
    event.preventDefault();
    this.createUserAttempted.set(true);

    if (!this.isNewEmployeeMobileValid() || !this.isNewEmployeeNationalIdValid() || !this.isNewEmployeeEmailValid()) {
      return;
    }

    const fullName = this.newEmployeeName().trim();
    this.businessUserService.addEmployee({
      mobile: this.newEmployeeMobile(),
      joinedAt: this.currentJalaliDate(),
      fullName: fullName || null,
      nationalId: this.newEmployeeNationalId() || null,
      email: this.newEmployeeEmail().trim(),
      birthDate: this.newEmployeeBirthDate().trim() || undefined,
      description: this.newEmployeeDescription().trim() || undefined
    });
    this.closeCreateUser();
    this.toastService.show('کارمند جدید فقط در پیش‌نمایش فعلی ثبت شد.', 'success');
  }

  openGroupSms(): void {
    this.groupSmsMessage.set('');
    this.groupSmsAudience.set('search-results');
    this.groupSmsAttempted.set(false);
    this.groupSmsSubmissionKey = this.smsHistory.nextSubmissionKey('user-group');
    this.isGroupSmsOpen.set(true);
  }

  closeGroupSms(): void {
    this.isGroupSmsOpen.set(false);
    this.groupSmsAttempted.set(false);
    this.groupSmsSubmissionKey = '';
  }

  submitGroupSms(event: Event): void {
    event.preventDefault();
    this.groupSmsAttempted.set(true);
    const message = this.groupSmsMessage().trim();
    const submissionKey = this.groupSmsSubmissionKey;
    if (!this.isGroupSmsOpen() || !message || !submissionKey) {
      return;
    }

    const recipients = (this.groupSmsAudience() === 'all' ? this.users() : this.filteredUsers())
      .filter(user => user.roles.includes('employer'));
    recipients.forEach(recipient => this.smsHistory.recordCompletedMockSend({
      recipient,
      message,
      senderRole: this.previewRoleService.getPreviewRole(),
      source: 'user-group',
      submissionKey: `${submissionKey}:${recipient.id}`
    }));
    this.closeGroupSms();
    this.toastService.show('ارسال واقعی انجام نشد؛ پیامک فقط در پیش‌نمایش بررسی شد.');
  }

  openOperations(user: BusinessUserRecord): void {
    this.operationsUserId.set(user.id);
  }

  closeOperations(): void {
    this.operationsUserId.set(null);
  }

  openDirectSms(user: BusinessUserRecord): void {
    this.closeOperations();
    this.directSmsUserId.set(user.id);
    this.directSmsMessage.set('');
    this.directSmsAttempted.set(false);
    this.directSmsSubmissionKey = this.smsHistory.nextSubmissionKey('user-direct');
  }

  closeDirectSms(): void {
    this.directSmsUserId.set(null);
    this.directSmsAttempted.set(false);
    this.directSmsSubmissionKey = '';
  }

  submitDirectSms(event: Event): void {
    event.preventDefault();
    this.directSmsAttempted.set(true);
    const message = this.directSmsMessage().trim();
    this.directSmsMessage.set(message);
    const recipient = this.directSmsUser();
    const submissionKey = this.directSmsSubmissionKey;
    if (!recipient || !message || !submissionKey) {
      return;
    }

    this.smsHistory.recordCompletedMockSend({
      recipient,
      message,
      senderRole: this.previewRoleService.getPreviewRole(),
      source: 'user-direct',
      submissionKey
    });
    this.closeDirectSms();
    this.toastService.show('ارسال واقعی انجام نشد؛ پیامک مستقیم فقط در پیش‌نمایش بررسی شد.');
  }

  requestEnterUserAccount(user: BusinessUserRecord): void {
    if (!this.canEnterUserAccount()) return;
    this.closeOperations();
    this.pendingConfirmation.set({
      type: 'enter-user-account',
      userId: user.id,
      title: 'ورود به حساب کاربری',
      message: `ورود بدون رمز به حساب ${user.fullName || user.mobile} به قرارداد امن سمت سرور، ثبت رویداد و امکان بازگشت به حساب مدیریتی نیاز دارد. در این نسخه هیچ نشست یا توکنی تغییر نمی‌کند.`,
      confirmLabel: 'تأیید پیش‌نمایش'
    });
  }

  openEdit(user: BusinessUserRecord): void {
    this.closeOperations();
    void this.router.navigate(['/fish24/internal/users', user.id, 'edit']);
  }

  canOpenEmployerLists(user: BusinessUserRecord): boolean {
    return !this.isSupportView() && this.hasEmployerCapability(user);
  }

  openEmployerList(user: BusinessUserRecord, destination: 'sends' | 'transactions'): void {
    const queryParams = this.canOpenEmployerLists(user) ? employerActionQuery(user) : null;
    if (!queryParams) return;
    this.closeOperations();
    void this.router.navigate([`/fish24/internal/${destination}`], { queryParams });
  }

  requestActivationChange(user: BusinessUserRecord): void {
    this.closeOperations();
    this.pendingConfirmation.set({
      type: 'activation',
      userId: user.id,
      title: user.isActive ? 'تأیید غیرفعال‌سازی کاربر' : 'تأیید فعال‌سازی کاربر',
      message: user.isActive
        ? 'آیا از غیرفعال‌سازی این کاربر در پیش‌نمایش اطمینان دارید؟ وضعیت تأیید کارفرما تغییر نخواهد کرد.'
        : 'آیا از فعال‌سازی این کاربر در پیش‌نمایش اطمینان دارید؟ وضعیت تأیید کارفرما تغییر نخواهد کرد.',
      confirmLabel: user.isActive ? 'غیرفعال‌سازی' : 'فعال‌سازی'
    });
  }

  requestEmployerApprovalChange(user: BusinessUserRecord): void {
    if (!this.hasEmployerCapability(user)) {
      return;
    }

    const targetEmployerApproval: EmployerApprovalState = user.employerApproval === 'approved' ? 'rejected' : 'approved';
    const isApproval = targetEmployerApproval === 'approved';
    this.closeOperations();
    this.pendingConfirmation.set({
      type: 'employer-approval',
      userId: user.id,
      title: isApproval ? 'تأیید کارفرما' : 'عدم تأیید کارفرما',
      message: isApproval
        ? 'آیا از تأیید قابلیت کارفرما برای این کاربر اطمینان دارید؟ وضعیت فعال یا غیرفعال کاربر تغییر نخواهد کرد.'
        : 'آیا از عدم تأیید قابلیت کارفرما برای این کاربر اطمینان دارید؟ وضعیت فعال یا غیرفعال کاربر تغییر نخواهد کرد.',
      confirmLabel: isApproval ? 'تأیید کارفرما' : 'عدم تأیید کارفرما',
      targetEmployerApproval
    });
  }

  cancelConfirmation(): void {
    this.pendingConfirmation.set(null);
  }

  confirmPendingAction(): void {
    const confirmation = this.pendingConfirmation();
    const user = confirmation ? this.findUser(confirmation.userId) : null;
    if (!confirmation || !user) {
      this.cancelConfirmation();
      return;
    }

    if (confirmation.type === 'activation') {
      this.updateUser(user.id, current => ({ ...current, isActive: !current.isActive }));
      this.toastService.show('وضعیت فعالیت کاربر در پیش‌نمایش تغییر کرد.', 'success');
    } else if (confirmation.type === 'employer-approval' && this.hasEmployerCapability(user) && confirmation.targetEmployerApproval) {
      this.updateUser(user.id, current => ({
        ...current,
        employerApproval: confirmation.targetEmployerApproval
      }));
      this.toastService.show('وضعیت تأیید کارفرما در پیش‌نمایش تغییر کرد.', 'success');
    } else if (confirmation.type === 'enter-user-account' && this.canEnterUserAccount()) {
      this.toastService.show('ورود واقعی انجام نشد و نشست مدیریتی بدون تغییر باقی ماند.');
    }

    this.cancelConfirmation();
  }

  hasEmployerCapability(user: BusinessUserRecord): boolean {
    return user.roles.includes('employer');
  }

  isEmployerApprovalPending(user: BusinessUserRecord): boolean {
    return this.hasEmployerCapability(user) && user.employerApproval === 'pending';
  }

  visibleDeferredActions(user: BusinessUserRecord): readonly DeferredAction[] {
    return this.deferredActions.filter(action => {
      const allowedForRole = !action.hiddenForSupport || !this.isSupportView();
      const applicableToUser = !action.employerOnly || this.hasEmployerCapability(user);
      return allowedForRole && applicableToUser;
    });
  }

  roleLabel(role: UserCapability): string {
    return ROLE_LABELS[role];
  }

  employerApprovalLabel(state: EmployerApprovalState | undefined): string {
    if (state === 'approved') return 'تأیید شده';
    if (state === 'rejected') return 'تأیید نشده';
    return 'در انتظار تأیید';
  }

  statusClass(isActive: boolean): string {
    return isActive
      ? 'inline-flex whitespace-nowrap rounded-full bg-success/15 px-2 py-1 text-[10px] font-bold text-success sm:text-xs'
      : 'inline-flex whitespace-nowrap rounded-full bg-danger/15 px-2 py-1 text-[10px] font-bold text-danger sm:text-xs';
  }

  approvalClass(state: EmployerApprovalState | undefined): string {
    if (state === 'approved') {
      return 'inline-flex whitespace-nowrap rounded-full bg-success/15 px-2 py-1 text-[10px] font-bold text-success sm:text-xs';
    }
    return state === 'rejected'
      ? 'inline-flex whitespace-nowrap rounded-full bg-danger/15 px-2 py-1 text-[10px] font-bold text-danger sm:text-xs'
      : 'inline-flex whitespace-nowrap rounded-full bg-warning/15 px-2 py-1 text-[10px] font-bold text-warning sm:text-xs';
  }

  formatNumber(value: number): string {
    return new Intl.NumberFormat('fa-IR').format(value);
  }

  private findUser(userId: number | null): BusinessUserRecord | null {
    if (userId === null) {
      return null;
    }
    return this.businessUserService.findUser(userId);
  }

  private updateUser(userId: number, update: (user: BusinessUserRecord) => BusinessUserRecord): void {
    const user = this.businessUserService.findUser(userId);
    if (user) this.businessUserService.updateUser(userId, update(user));
  }

  private resetNewEmployeeForm(): void {
    this.newEmployeeName.set('');
    this.newEmployeeMobile.set('');
    this.newEmployeeNationalId.set('');
    this.newEmployeeEmail.set('');
    this.newEmployeeBirthDate.set('');
    this.newEmployeeDescription.set('');
    this.createUserAttempted.set(false);
  }

  private currentJalaliDate(): string {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  }

  private normalizeSearchValue(value: string): string {
    return value
      .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
      .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
      .toLocaleLowerCase('fa-IR');
  }

  private normalizeDigits(value: string): string {
    return this.normalizeSearchValue(value).replace(/\D/g, '');
  }

  private persistMainFilters(): void {
    const filters: BusinessUserMainFilters = {
      name: this.nameQuery(),
      mobile: this.mobileQuery(),
      company: this.companyQuery(),
      role: this.roleFilter(),
      rank: this.rankFilter(),
      active: this.activeFilter(),
      employerApproval: this.employerApprovalFilter(),
      documentActivity: this.documentActivityFilter()
    };
    const isDefault = Object.entries(filters).every(([key, value]) =>
      value === BUSINESS_USER_FILTER_DEFAULTS[key as keyof BusinessUserMainFilters]
    );
    if (isDefault) {
      this.listPreferences.resetFilters(BUSINESS_USER_LIST_ID);
    } else {
      this.listPreferences.saveFilters(BUSINESS_USER_LIST_ID, filters);
    }
  }

  private toExportCell(value: string | number | boolean | null | undefined): string | number | null {
    if (value === null || value === undefined) return null;
    return typeof value === 'number' ? value : String(value);
  }
}
