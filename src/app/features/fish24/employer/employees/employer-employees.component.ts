import { GridScrollDirective } from '../../../../shared/ui/data-list/grid-scroll.directive';
import { ListTotalComponent } from '../../../../shared/ui/data-list/list-total.component';
import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { ListPagination, ListPaginationComponent } from '../../../../shared/ui/data-list/list-pagination';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { timeout } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { EscToCloseDirective } from '../../../../shared/directives/esc-to-close.directive';
import { accountCsrf } from '../../internal/accounts/account-editor.model';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';

interface EmployerCompanyOption {
  readonly id: number;
  readonly name: string;
}

interface CoveredEmployeeRecord {
  readonly id: string;
  readonly companyWorkshopId: number;
  readonly companyWorkshopName: string;
  readonly mobile: string;
  readonly name?: string | null;
  readonly isBlocked: boolean | null;
  readonly hasTicketAccess: boolean | null;
  readonly currentDocument: boolean;
  readonly ambiguous: boolean;
  readonly identityConfirmed: boolean;
}

type CompanyFilter = 'all' | `${number}`;
type BlockedFilter = 'all' | 'active' | 'blocked';
type TicketFilter = 'all' | 'allowed' | 'denied';
type GroupAction = '' | 'block' | 'unblock' | 'ticket-deny' | 'ticket-allow';
type MutableEmployeeField = 'isBlocked' | 'hasTicketAccess';

interface PendingStateAction {
  readonly recordIds: readonly string[];
  readonly field: MutableEmployeeField;
  readonly value: boolean;
  readonly title: string;
  readonly actionLabel: string;
  readonly description: string;
  readonly isGroup: boolean;
}

interface Coverage {
  version: string;
  items: CoveredEmployeeRecord[];
  workshops: EmployerCompanyOption[];
}

@Component({
  selector: 'app-employer-employees',
  standalone: true,
  imports: [GridScrollDirective, ListTotalComponent, ContentSkeletonComponent, ListPaginationComponent, FormsModule, EscToCloseDirective, IconComponent],
  template: `
    <div class="mx-auto max-w-[95%] space-y-5 animate-fade-in-up sm:space-y-6" dir="rtl">
      <header class="flex min-w-0 items-center gap-4">
        <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 sm:h-14 sm:w-14">
          <ui-icon name="users" [size]="30" class="text-primary"></ui-icon>
        </div>
        <div class="min-w-0">
          <h1 class="text-2xl font-bold text-primary sm:text-3xl">کارکنان تحت پوشش</h1>
          <p class="mt-1 text-sm text-muted sm:text-base">مدیریت وضعیت دسترسی کارکنان تحت پوشش</p>
        </div>
      </header>

      @if (loading()) {
        <app-content-skeleton shape="cards" label="در حال دریافت فهرست کارکنان…" />
      } @else if (error()) {
        <p role="alert" class="text-sm text-danger">{{ error() }}</p>
        <button type="button" class="text-sm text-primary" (click)="load()">تلاش دوباره</button>
      } @else {
      <p class="text-sm text-muted">تغییر دسترسی برای همهٔ کارگاه‌های شما با همین شماره اعمال می‌شود. فقط ردیف‌های دارای سند معتبر فعلی و هویت مشخص قابل تغییرند. اطلاع‌رسانی فعلاً در دسترس نیست.</p>
      <section class="rounded-2xl border border-border bg-surface p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-5" aria-labelledby="covered-employee-filters-title">
        <div class="mb-4 flex items-center gap-3">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ui-icon name="sliders" [size]="20"></ui-icon>
          </div>
          <div>
            <h2 id="covered-employee-filters-title" class="text-lg font-bold text-foreground dark:text-slate-100">فیلتر کارکنان</h2>
            <p class="mt-0.5 text-xs text-muted">فیلترها به‌صورت هم‌زمان روی فهرست اعمال می‌شوند.</p>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div>
            <label for="covered-company-filter" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">شرکت / کارگاه</label>
            <select
              id="covered-company-filter"
              name="coveredCompanyFilter"
              [ngModel]="companyFilter()"
              (ngModelChange)="onCompanyFilterChange($event)"
              class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
              <option value="all">همه شرکت‌ها و کارگاه‌ها</option>
              @for (company of companyOptions(); track company.id) {
                <option [value]="company.id">{{ company.name }}</option>
              }
            </select>
          </div>

          <div>
            <label for="covered-blocked-filter" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">وضعیت فعالیت</label>
            <select
              id="covered-blocked-filter"
              name="coveredBlockedFilter"
              [ngModel]="blockedFilter()"
              (ngModelChange)="onBlockedFilterChange($event)"
              class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
              <option value="all">همه</option>
              <option value="active">فعال</option>
              <option value="blocked">مسدود</option>
            </select>
          </div>

          <div>
            <label for="covered-ticket-filter" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">دسترسی تیکت</label>
            <select
              id="covered-ticket-filter"
              name="coveredTicketFilter"
              [ngModel]="ticketFilter()"
              (ngModelChange)="onTicketFilterChange($event)"
              class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
              <option value="all">همه</option>
              <option value="allowed">تیکت مجاز</option>
              <option value="denied">تیکت غیرمجاز</option>
            </select>
          </div>
        </div>

        <div class="mt-4 flex justify-end">
          <button
            type="button"
            (click)="showAllRecords()"
            class="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-bold text-foreground transition-colors hover:bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:w-auto">
            <ui-icon name="list-check" [size]="18"></ui-icon>
            مشاهده همه
          </button>
        </div>
      </section>

      <section id="covered-employee-results" class="rounded-2xl border border-border bg-surface p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-5" aria-labelledby="covered-employee-list-title">
        <div class="flex flex-col gap-4 border-b border-border pb-4 dark:border-slate-700 lg:flex-row lg:items-center lg:justify-between">
          <div class="flex min-w-0 items-center gap-3">
            <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ui-icon name="users" [size]="21"></ui-icon>
            </div>
            <div class="min-w-0">
              <h2 id="covered-employee-list-title" aria-live="polite" class="text-lg font-bold text-foreground dark:text-slate-100 sm:text-xl">
                لیست کارکنان<app-list-total [total]="loading() || error() ? null : filteredRecords().length" />
              </h2>
              <p class="mt-0.5 text-xs text-muted">نتایج مطابق فیلترهای فعلی نمایش داده می‌شوند.</p>
            </div>
          </div>

          <div class="w-full lg:max-w-sm">
            <label for="covered-employee-search" class="sr-only">جستجوی کارکنان</label>
            <div class="relative">
              <ui-icon name="search" [size]="18" class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"></ui-icon>
              <input
                id="covered-employee-search"
                name="coveredEmployeeSearch"
                type="search"
                [ngModel]="searchQuery()"
                (ngModelChange)="onSearchChange($event)"
                aria-controls="covered-employee-results"
                autocomplete="off"
                class="h-11 w-full rounded-xl border border-border bg-background pr-10 pl-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                placeholder="جستجو...">
            </div>
          </div>
        </div>

        <div class="my-4 flex flex-col gap-3 rounded-xl border border-border bg-background/60 p-3 dark:border-slate-700 dark:bg-slate-900/40 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p class="text-sm font-bold text-foreground dark:text-slate-200">عملیات گروهی</p>
            <p class="mt-0.5 text-xs text-muted" aria-live="polite">{{ formatNumber(selectedCount()) }} رکورد انتخاب شده</p>
          </div>
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(12rem,1fr)_auto]">
            <div>
              <label for="covered-group-action" class="sr-only">انتخاب عملیات گروهی</label>
              <select
                id="covered-group-action"
                name="coveredGroupAction"
                [ngModel]="selectedGroupAction()"
                (ngModelChange)="selectedGroupAction.set($event)"
                [disabled]="!selectedCount() || saving() || blocked()"
                class="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm font-semibold text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100">
                <option value="" disabled>انتخاب عملیات گروهی</option>
                <option value="block">مسدود کردن</option>
                <option value="unblock">بازگشت از انسداد</option>
                <option value="ticket-deny">تیکت غیرمجاز</option>
                <option value="ticket-allow">تیکت مجاز</option>
              </select>
            </div>
            <button
              type="button"
              (click)="requestGroupAction()"
              [disabled]="selectedCount() === 0 || !selectedGroupAction() || saving() || blocked()"
              class="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-white transition-colors hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-45">
              اعمال
            </button>
          </div>
        </div>

        @if (filteredRecords().length > 0) {
          <div appGridScroll class="hidden overflow-x-auto rounded-xl border border-border dark:border-slate-700 lg:block">
            <table class="w-full table-fixed text-sm">
              <thead class="bg-background/80 dark:bg-slate-900/60">
                <tr>
                  <th class="w-12 px-3 py-3 text-center">
                    <input
                      type="checkbox"
                      [disabled]="!selectableRows().length"
                      [checked]="allVisibleSelected()"
                      [indeterminate]="someVisibleSelected()"
                      (change)="toggleSelectAll($any($event.target).checked)"
                      aria-label="انتخاب همه کارکنان قابل مشاهده"
                      class="h-4 w-4 rounded border-border text-primary focus:ring-primary/30">
                  </th>
                  <th class="w-16 px-3 py-3 text-right text-xs font-bold text-muted">شناسه</th>
                  <th class="w-[28%] px-3 py-3 text-right text-xs font-bold text-muted">نام شرکت یا کارگاه</th>
                  <th class="w-32 px-3 py-3 text-right text-xs font-bold text-muted">موبایل پرسنل</th>
                  <th class="w-[32%] px-3 py-3 text-right text-xs font-bold text-muted">نام پرسنل</th>
                  <th class="w-44 px-3 py-3 text-right text-xs font-bold text-muted">وضعیت</th>
                  <th class="w-40 px-3 py-3 text-center text-xs font-bold text-muted">عملیات</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border dark:divide-slate-700">
                @for (record of pagination.items(); track record.id) {
                  <tr class="transition-colors hover:bg-primary/5 dark:hover:bg-primary/10">
                    <td class="px-3 py-3 text-center">
                      <input
                        type="checkbox"
                        [disabled]="!canChange(record)"
                        [checked]="isSelected(record.id)"
                        (change)="toggleRecordSelection(record.id, $any($event.target).checked)"
                        [attr.aria-label]="'انتخاب رکورد ' + record.id"
                        class="h-4 w-4 rounded border-border text-primary focus:ring-primary/30">
                    </td>
                    <td class="px-3 py-3 font-bold text-foreground dark:text-slate-200"><span dir="ltr">{{ record.id }}</span></td>
                    <td class="px-3 py-3 font-bold leading-6 text-foreground dark:text-slate-100">{{ record.companyWorkshopName }}@if (!record.currentDocument) { <span class="block text-xs text-muted">بدون سند معتبر فعلی</span> }</td>
                    <td class="px-3 py-3 font-semibold text-foreground dark:text-slate-200"><span class="inline-block" dir="ltr">{{ record.mobile }}</span></td>
                    <td class="px-3 py-3">
                      @if (record.name) {
                        <span class="font-bold text-foreground dark:text-slate-100">{{ record.name }}</span>
                      } @else {
                        <span class="text-xs font-bold leading-5 text-danger">{{ record.ambiguous ? 'هویت نامشخص' : record.identityConfirmed ? 'کارمند پروفایلش را تکمیل نکرده' : 'پروفایل قابل احراز نیست' }}</span>
                      }
                    </td>
                    <td class="px-3 py-3">
                      <div class="flex flex-wrap gap-1.5">
                        <span [class]="record.isBlocked
                          ? 'inline-flex rounded-full bg-danger/15 px-2.5 py-1 text-xs font-bold text-danger'
                          : 'inline-flex rounded-full bg-success/15 px-2.5 py-1 text-xs font-bold text-success'">
                          {{ record.isBlocked === null ? 'نامشخص' : record.isBlocked ? 'مسدود' : 'فعال' }}
                        </span>
                        <span [class]="record.hasTicketAccess
                          ? 'inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary'
                          : 'inline-flex rounded-full bg-warning/15 px-2.5 py-1 text-xs font-bold text-warning'">
                          {{ record.hasTicketAccess === null ? 'دسترسی نامشخص' : record.hasTicketAccess ? 'تیکت مجاز' : 'تیکت غیرمجاز' }}
                        </span>
                      </div>
                    </td>
                    <td class="px-3 py-3">
                      <div class="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          [disabled]="!canChange(record)"
                          (click)="requestBlockedChange(record)"
                          [attr.aria-label]="blockedActionLabel(record) + ' ' + employeeReference(record)"
                          [title]="blockedActionLabel(record)"
                          [class]="record.isBlocked
                            ? actionButtonClass('success')
                            : actionButtonClass('danger')">
                          <ui-icon [name]="record.isBlocked ? 'check-circle' : 'lock'" [size]="17"></ui-icon>
                        </button>
                        <button
                          type="button"
                          [disabled]="!canChange(record)"
                          (click)="requestTicketChange(record)"
                          [attr.aria-label]="ticketActionLabel(record) + ' ' + employeeReference(record)"
                          [title]="ticketActionLabel(record)"
                          [class]="record.hasTicketAccess
                            ? actionButtonClass('warning')
                            : actionButtonClass('primary')">
                          <ui-icon name="ticket" [size]="17"></ui-icon>
                        </button>
                        @if (record.name?.trim()) {
                          <button
                            type="button"
                            disabled
                            [attr.aria-label]="'ارسال اطلاع رسانی به کارمند ' + employeeReference(record)"
                            title="اطلاع‌رسانی فعلاً در دسترس نیست"
                            [class]="actionButtonClass('primary')">
                            <ui-icon name="bell" [size]="17"></ui-icon>
                          </button>
                        }
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <div class="space-y-3 lg:hidden">
            @for (record of pagination.items(); track record.id) {
              <article class="rounded-xl border border-border bg-background/70 p-4 dark:border-slate-700 dark:bg-slate-900/50">
                <div class="flex items-start gap-3">
                  <input
                    type="checkbox"
                    [disabled]="!canChange(record)"
                  [checked]="isSelected(record.id)"
                    (change)="toggleRecordSelection(record.id, $any($event.target).checked)"
                    [attr.aria-label]="'انتخاب رکورد ' + record.id"
                    class="mt-1 h-5 w-5 shrink-0 rounded border-border text-primary focus:ring-primary/30">
                  <div class="min-w-0 flex-1">
                    @if (record.name) {
                      <h3 class="break-words text-base font-extrabold leading-6 text-foreground dark:text-slate-100">{{ record.name }}</h3>

                    } @else {
                      <h3 class="text-sm font-extrabold leading-6 text-danger">{{ record.ambiguous ? 'هویت نامشخص' : record.identityConfirmed ? 'کارمند پروفایلش را تکمیل نکرده' : 'پروفایل قابل احراز نیست' }}</h3>
                    }
                    <p class="mt-1 break-words text-sm font-semibold text-muted">{{ record.companyWorkshopName }}@if (!record.currentDocument) { <span class="block text-xs text-muted">بدون سند معتبر فعلی</span> }</p>
                  </div>
                  <span class="shrink-0 text-xs font-bold text-muted" dir="ltr">#{{ record.id }}</span>
                </div>

                <dl class="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface p-3 dark:border-slate-700 dark:bg-slate-800 sm:grid-cols-2">
                  <div>
                    <dt class="text-[11px] text-muted">موبایل پرسنل</dt>
                    <dd class="mt-1 text-sm font-bold text-foreground dark:text-slate-200" dir="ltr">{{ record.mobile }}</dd>
                  </div>
                  <div>
                    <dt class="text-[11px] text-muted">وضعیت</dt>
                    <dd class="mt-1 flex flex-wrap gap-1.5">
                      <span [class]="record.isBlocked
                        ? 'inline-flex rounded-full bg-danger/15 px-2.5 py-1 text-xs font-bold text-danger'
                        : 'inline-flex rounded-full bg-success/15 px-2.5 py-1 text-xs font-bold text-success'">
                        {{ record.isBlocked === null ? 'نامشخص' : record.isBlocked ? 'مسدود' : 'فعال' }}
                      </span>
                      <span [class]="record.hasTicketAccess
                        ? 'inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary'
                        : 'inline-flex rounded-full bg-warning/15 px-2.5 py-1 text-xs font-bold text-warning'">
                        {{ record.hasTicketAccess === null ? 'دسترسی نامشخص' : record.hasTicketAccess ? 'تیکت مجاز' : 'تیکت غیرمجاز' }}
                      </span>
                    </dd>
                  </div>
                </dl>

                <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    [disabled]="!canChange(record)"
                    (click)="requestBlockedChange(record)"
                    [class]="mobileActionButtonClass(record.isBlocked ? 'success' : 'danger')">
                    <ui-icon [name]="record.isBlocked ? 'check-circle' : 'lock'" [size]="17"></ui-icon>
                    {{ blockedActionLabel(record) }}
                  </button>
                  <button
                    type="button"
                    [disabled]="!canChange(record)"
                    (click)="requestTicketChange(record)"
                    [class]="mobileActionButtonClass(record.hasTicketAccess ? 'warning' : 'primary')">
                    <ui-icon name="ticket" [size]="17"></ui-icon>
                    {{ ticketActionLabel(record) }}
                  </button>
                  @if (record.name?.trim()) {
                    <button
                      type="button"
                      disabled
                      [attr.aria-label]="'ارسال اطلاع رسانی به کارمند ' + employeeReference(record)"
                      [class]="mobileActionButtonClass('primary')">
                      <ui-icon name="bell" [size]="17"></ui-icon>
                      اطلاع‌رسانی
                    </button>
                  }
                </div>
              </article>
            }
          </div>
          <app-list-pagination [pagination]="pagination" />
        } @else {
          <div class="rounded-xl border border-dashed border-border bg-background/60 px-4 py-10 text-center dark:border-slate-600 dark:bg-slate-900/40">
            <ui-icon name="inbox" [size]="34" class="mx-auto text-muted opacity-70"></ui-icon>
            <p class="mt-3 text-sm font-bold text-foreground dark:text-slate-200">کارمندی مطابق فیلترهای انتخاب‌شده پیدا نشد.</p>
          </div>
        }
      </section>

      @if (pendingAction(); as action) {
        <div
          appEscToClose
          (escPressed)="closeStateConfirmation()"
          (click)="closeStateConfirmation()"
          class="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm animate-fade-in"
          role="presentation">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="covered-state-confirm-title"
            aria-describedby="covered-state-confirm-description"
            (click)="$event.stopPropagation()"
            class="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl animate-scale-in dark:border-slate-700 dark:bg-slate-800">
            <div class="p-5 text-center">
              <div [class]="isDangerousAction(action)
                ? 'mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-danger/10 text-danger'
                : 'mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-success/10 text-success'">
                <ui-icon [name]="action.field === 'isBlocked' ? 'lock' : 'ticket'" [size]="25"></ui-icon>
              </div>
              <h2 id="covered-state-confirm-title" class="mt-3 text-lg font-bold text-foreground dark:text-slate-100">{{ action.title }}</h2>
              <p id="covered-state-confirm-description" class="mt-2 text-sm leading-6 text-muted">{{ action.description }}</p>
              <p class="mt-2 text-sm leading-6 text-muted">تغییر برای این شماره‌ها در همهٔ کارگاه‌های همین کارفرما اعمال می‌شود، حتی اگر در فهرست فعلی دیده نشوند.</p>
              @if (saveError()) { <p role="alert" class="mt-2 text-sm text-danger">{{ saveError() }}</p> }
            </div>
            <div class="flex flex-col-reverse gap-2 border-t border-border p-4 dark:border-slate-700 sm:flex-row sm:justify-end">
              <button
                type="button"
                (click)="closeStateConfirmation()"
                class="inline-flex w-full items-center justify-center rounded-xl border border-border px-4 py-2.5 text-sm font-bold text-foreground transition-colors hover:bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700 sm:w-auto">
                انصراف
              </button>
              <button
                type="button"
                (click)="confirmStateAction()" [disabled]="saving() || blocked()"
                [class]="isDangerousAction(action)
                  ? 'inline-flex w-full items-center justify-center gap-2 rounded-xl bg-danger px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-danger/25 sm:w-auto'
                  : 'inline-flex w-full items-center justify-center gap-2 rounded-xl bg-success px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-success/25 sm:w-auto'">
                {{ action.actionLabel }}
              </button>
            </div>
          </section>
        </div>
      }

      }
    </div>
  `
})
export class EmployerEmployeesComponent {
  private readonly http = inject(HttpClient);
  private readonly toastService = inject(ToastService);
  private version = '';
  readonly pendingAction = signal<PendingStateAction | null>(null);
  readonly selectedGroupAction = signal<GroupAction>('');
  readonly saving = signal(false);
  readonly blocked = signal(false);
  readonly saveError = signal('');
  private readonly destroyRef = inject(DestroyRef);
  private readonly numberFormatter = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 });
  readonly companyOptions = signal<readonly EmployerCompanyOption[]>([]);
  readonly records = signal<readonly CoveredEmployeeRecord[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');

  constructor() {
    this.load();
  }

  load(): void {
    if (this.loading() || this.saving()) return;
    this.loading.set(true);
    this.error.set('');
    this.clearSelection();
    this.http.get<Coverage>('/api/employer/employees')
      .pipe(timeout(15000), takeUntilDestroyed(this.destroyRef)).subscribe({
        next: result => {
          this.version = result.version;
          this.blocked.set(false);
          this.records.set(result.items);
          this.companyOptions.set(result.workshops);
          this.loading.set(false);
        },
        error: failure => {
          this.records.set([]);
          this.companyOptions.set([]);
          this.loading.set(false);
          this.error.set(failure.status === 413
            ? 'تعداد رکوردها بیشتر از حد نمایش کامل است.'
            : 'دریافت فهرست کارکنان انجام نشد.');
        }
      });
  }

  readonly companyFilter = signal<CompanyFilter>('all');
  readonly blockedFilter = signal<BlockedFilter>('all');
  readonly ticketFilter = signal<TicketFilter>('all');
  readonly searchQuery = signal('');
  readonly selectedIds = signal<ReadonlySet<string>>(new Set<string>());
  readonly filteredRecords = computed(() => {
    const company = this.companyFilter();
    const blocked = this.blockedFilter();
    const ticket = this.ticketFilter();
    const query = this.searchQuery().trim().toLocaleLowerCase('fa-IR');

    return this.records().filter((record) => {
      const matchesCompany = company === 'all' || record.companyWorkshopId === Number(company);
      const matchesBlocked = blocked === 'all'
        || (blocked === 'active' && record.isBlocked === false)
        || (blocked === 'blocked' && record.isBlocked);
      const matchesTicket = ticket === 'all'
        || (ticket === 'allowed' && record.hasTicketAccess)
        || (ticket === 'denied' && record.hasTicketAccess === false);
      const searchableText = `${record.id} ${record.name ?? ''} ${record.mobile} ${record.companyWorkshopName}`.toLocaleLowerCase('fa-IR');
      const matchesQuery = query.length === 0 || searchableText.includes(query);

      return matchesCompany && matchesBlocked && matchesTicket && matchesQuery;
    });
  });
  readonly pagination = new ListPagination(this.filteredRecords);

  canChange(record: CoveredEmployeeRecord): boolean {
    return !this.saving() && !this.blocked() && record.currentDocument && record.identityConfirmed &&
      !record.ambiguous && record.isBlocked !== null && record.hasTicketAccess !== null;
  }

  readonly selectableRows = computed(() => this.pagination.items().filter(row => this.canChange(row)));
  readonly selectedCount = computed(() => this.selectedIds().size);
  readonly allVisibleSelected = computed(() => {
    const visible = this.selectableRows();
    return visible.length > 0 && visible.every((record) => this.selectedIds().has(record.id));
  });
  readonly someVisibleSelected = computed(() => {
    const visible = this.selectableRows();
    const selectedVisibleCount = visible.filter((record) => this.selectedIds().has(record.id)).length;
    return selectedVisibleCount > 0 && selectedVisibleCount < visible.length;
  });

  onCompanyFilterChange(value: CompanyFilter): void {
    this.companyFilter.set(value);
    this.clearSelection();
  }

  onBlockedFilterChange(value: BlockedFilter): void {
    this.blockedFilter.set(value);
    this.clearSelection();
  }

  onTicketFilterChange(value: TicketFilter): void {
    this.ticketFilter.set(value);
    this.clearSelection();
  }

  onSearchChange(value: string): void {
    this.searchQuery.set(value);
    this.clearSelection();
  }

  showAllRecords(): void {
    this.companyFilter.set('all');
    this.blockedFilter.set('all');
    this.ticketFilter.set('all');
    this.searchQuery.set('');
    this.clearSelection();
  }

  isSelected(recordId: string): boolean {
    return this.selectedIds().has(recordId);
  }

  toggleRecordSelection(recordId: string, checked: boolean): void {
    if (!this.selectableRows().some(row => row.id === recordId)) return;
    const nextSelection = new Set(this.selectedIds());
    checked ? nextSelection.add(recordId) : nextSelection.delete(recordId);
    this.selectedIds.set(nextSelection);
  }

  toggleSelectAll(checked: boolean): void {
    const selected = new Set(this.selectedIds());
    for (const row of this.selectableRows()) {
      if (checked) selected.add(row.id);
      else selected.delete(row.id);
    }
    this.selectedIds.set(selected);
  }

  requestBlockedChange(record: CoveredEmployeeRecord): void {
    if (!this.canChange(record)) return;
    this.saveError.set('');
    const shouldBlock = !record.isBlocked;
    const label = shouldBlock ? 'مسدود کردن' : 'بازگشت از انسداد';
    this.pendingAction.set({
      recordIds: [record.id],
      field: 'isBlocked',
      value: shouldBlock,
      title: 'تغییر وضعیت کارمند',
      actionLabel: label,
      description: `آیا از ${label} ${this.employeeReference(record)} اطمینان دارید؟`,
      isGroup: false
    });
  }

  requestTicketChange(record: CoveredEmployeeRecord): void {
    if (!this.canChange(record)) return;
    this.saveError.set('');
    const shouldAllow = !record.hasTicketAccess;
    const label = shouldAllow ? 'تیکت مجاز' : 'تیکت غیرمجاز';
    this.pendingAction.set({
      recordIds: [record.id],
      field: 'hasTicketAccess',
      value: shouldAllow,
      title: 'تغییر دسترسی تیکت',
      actionLabel: label,
      description: `آیا از تغییر دسترسی ${this.employeeReference(record)} به «${label}» اطمینان دارید؟`,
      isGroup: false
    });
  }

  requestGroupAction(): void {
    this.saveError.set('');
    const action = this.selectedGroupAction();
    const recordIds = Array.from(this.selectedIds());

    if (!action || recordIds.length === 0) {
      return;
    }

    const definitions: Record<Exclude<GroupAction, ''>, Pick<PendingStateAction, 'field' | 'value' | 'actionLabel'>> = {
      block: { field: 'isBlocked', value: true, actionLabel: 'مسدود کردن' },
      unblock: { field: 'isBlocked', value: false, actionLabel: 'بازگشت از انسداد' },
      'ticket-deny': { field: 'hasTicketAccess', value: false, actionLabel: 'تیکت غیرمجاز' },
      'ticket-allow': { field: 'hasTicketAccess', value: true, actionLabel: 'تیکت مجاز' }
    };
    const definition = definitions[action];
    const formattedCount = this.formatNumber(recordIds.length);

    this.pendingAction.set({
      recordIds,
      field: definition.field,
      value: definition.value,
      title: 'تأیید عملیات گروهی',
      actionLabel: definition.actionLabel,
      description: `عملیات «${definition.actionLabel}» برای ${formattedCount} رکورد انتخاب‌شده اعمال شود؟`,
      isGroup: true
    });
  }

  closeStateConfirmation(): void {
    if (this.saving()) return;
    this.pendingAction.set(null);
    if (this.blocked()) this.load();
  }

  confirmStateAction(): void {
    const action = this.pendingAction();
    if (!action || this.saving() || this.blocked()) return;
    this.saving.set(true);
    this.saveError.set('');
    const body = {recordIds: action.recordIds, field: action.field, value: action.value};
    this.http.patch<Coverage>('/api/employer/employees/access', body, {
      headers: {...accountCsrf(), 'If-Match': '"' + this.version + '"'}
    }).pipe(timeout(15000), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.records.set(result.items);
        this.companyOptions.set(result.workshops);
        this.version = result.version;
        this.saving.set(false);
        this.pendingAction.set(null);
        this.clearSelection();
        this.toastService.show('عملیات «' + action.actionLabel + '» ثبت شد.', 'success');
      },
      error: failure => {
        this.saving.set(false);
        this.blocked.set(true);
        this.saveError.set(failure.status === 412
          ? 'اطلاعات تغییر کرده است. برای دریافت فهرست تازه پنجره را ببندید.'
          : failure.status === 409
            ? 'رابطهٔ انتخابی قابل تغییر نیست. پنجره را ببندید و فهرست تازه را بررسی کنید.'
            : 'عملیات تأیید نشد. پنجره را ببندید و پیش از اقدام دوباره وضعیت را بررسی کنید.');
      }
    });
  }

  isDangerousAction(action: PendingStateAction): boolean {
    return (action.field === 'isBlocked' && action.value)
      || (action.field === 'hasTicketAccess' && !action.value);
  }

  blockedActionLabel(record: CoveredEmployeeRecord): string {
    return record.isBlocked === null ? 'وضعیت نامشخص' : record.isBlocked ? 'بازگشت از انسداد' : 'مسدود کردن';
  }

  ticketActionLabel(record: CoveredEmployeeRecord): string {
    return record.hasTicketAccess === null ? 'دسترسی نامشخص' : record.hasTicketAccess ? 'تیکت غیرمجاز' : 'تیکت مجاز';
  }

  employeeReference(record: CoveredEmployeeRecord): string {
    return record.name?.trim() || record.mobile;
  }

  actionButtonClass(tone: 'primary' | 'success' | 'warning' | 'danger'): string {
    const toneClasses = {
      primary: 'border-primary/30 text-primary hover:bg-primary/10 focus:ring-primary/25',
      success: 'border-success/30 text-success hover:bg-success/10 focus:ring-success/25',
      warning: 'border-warning/30 text-warning hover:bg-warning/10 focus:ring-warning/25',
      danger: 'border-danger/30 text-danger hover:bg-danger/10 focus:ring-danger/25'
    };
    return `inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors focus:outline-none focus:ring-2 ${toneClasses[tone]}`;
  }

  mobileActionButtonClass(tone: 'primary' | 'success' | 'warning' | 'danger'): string {
    const toneClasses = {
      primary: 'border-primary/30 text-primary hover:bg-primary/10 focus:ring-primary/25',
      success: 'border-success/30 text-success hover:bg-success/10 focus:ring-success/25',
      warning: 'border-warning/30 text-warning hover:bg-warning/10 focus:ring-warning/25',
      danger: 'border-danger/30 text-danger hover:bg-danger/10 focus:ring-danger/25'
    };
    return `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-colors focus:outline-none focus:ring-2 ${toneClasses[tone]}`;
  }

  formatNumber(value: number): string {
    return this.numberFormatter.format(value);
  }

  private clearSelection(): void {
    this.selectedIds.set(new Set<string>());
    this.selectedGroupAction.set('');
  }
}
