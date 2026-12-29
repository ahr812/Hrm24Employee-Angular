import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { NgClass } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { timeout } from 'rxjs';
import { accountCsrf } from '../../internal/accounts/account-editor.model';

const FIELDS = {
  mobile: 'mobile', fullName: 'full_name', nationalCode: 'national_code', email: 'email',
  landline: 'phone', province: 'province_id', county: 'county_id', city: 'city_id',
  userType: 'user_type', gender: 'sex', companyName: 'company_name',
  registrationNumber: 'registration_number', nationalId: 'company_national_number',
  economicCode: 'economic_code', registeredAddress: 'company_address',
  financialResponsibleName: 'finance_name', financialResponsiblePhone: 'finance_phone',
  refundIban: 'iban'
} as const;

type EmployerProfileFormModel = Record<keyof typeof FIELDS, string>;
type ProfileValue = string | number | null;
interface Location {
  id: number;
  name: string;
  parent_id: number | null;
  removed: boolean | null;
}
interface Profile {
  fields: Record<(typeof FIELDS)[keyof typeof FIELDS], ProfileValue>;
  editable: boolean;
  approval: number;
  version: string;
  financeAvailable: boolean;
  geography: {provinces: Location[]; counties: Location[]; cities: Location[]};
}
interface FieldOption { value: string; label: string; disabled: boolean; }
const PROFILE_URL = '/api/employer/profile';

type EmployerProfileFieldKey = keyof EmployerProfileFormModel;

interface EmployerProfileField {
  readonly id: string;
  readonly key: EmployerProfileFieldKey;
  readonly label: string;
  readonly control?: 'input' | 'select' | 'textarea';
  readonly inputMode?: 'text' | 'email' | 'tel' | 'numeric';
  readonly direction?: 'ltr';
  readonly fullWidth?: boolean;
  readonly options?: readonly string[];
}

interface EmployerProfileSection {
  readonly id: string;
  readonly title: string;
  readonly icon: string;
  readonly fields: readonly EmployerProfileField[];
}

@Component({
  selector: 'app-employer-profile',
  standalone: true,
  imports: [ContentSkeletonComponent, NgClass, IconComponent],
  template: `
    <div class="max-w-[95%] mx-auto space-y-5 sm:space-y-6 animate-fade-in-up" dir="rtl">
      <header class="flex items-center gap-4">
        <div class="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
          <ui-icon name="user" [size]="30" class="text-primary"></ui-icon>
        </div>
        <div class="min-w-0">
          <h1 class="text-2xl sm:text-3xl font-bold text-primary">پروفایل کارفرما</h1>
          <p class="mt-1 text-sm sm:text-base text-muted">مشاهده اطلاعات حساب کارفرما</p>
        </div>
      </header>

      @if (profile(); as current) {
      <section
        class="rounded-2xl border p-4 sm:p-5"
        [ngClass]="current.approval === 1
          ? 'border-success/30 bg-success/5 dark:bg-success/10'
          : 'border-warning/30 bg-warning/5 dark:bg-warning/10'"
        aria-labelledby="employer-profile-status">
        <div class="flex items-start gap-3 sm:gap-4">
          <div
            class="w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center shrink-0"
            [ngClass]="current.approval === 1 ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning'">
            <ui-icon [name]="current.approval === 1 ? 'check-circle' : 'clock'" [size]="25"></ui-icon>
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 id="employer-profile-status" class="text-base sm:text-lg font-bold text-foreground dark:text-slate-100">وضعیت پروفایل</h2>
              <span
                class="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold"
                [ngClass]="current.approval === 1 ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning'">
                {{ current.approval === 1 ? 'تأیید شده' : current.editable ? 'تأیید نشده' : 'نامشخص' }}
              </span>
            </div>
            @if (current.approval === 1) {
              <p class="mt-2 text-sm leading-6 text-foreground dark:text-slate-200">
                پروفایل شما تأیید شده است و اطلاعات آن قابل ویرایش مستقیم نیست.
              </p>
              <p class="mt-1 flex items-start gap-1.5 text-xs sm:text-sm leading-6 text-muted">
                <ui-icon name="lock" [size]="16" class="mt-1 shrink-0"></ui-icon>
                <span>برای تغییر اطلاعات، با پشتیبانی سامانه تماس بگیرید.</span>
              </p>
            } @else if (current.editable) {
              <p class="mt-2 text-sm leading-6 text-foreground dark:text-slate-200">
                پروفایل شما هنوز توسط پشتیبانی تأیید نشده است.
              </p>
              <p class="mt-1 flex items-start gap-1.5 text-xs sm:text-sm leading-6 text-muted">
                <ui-icon name="info" [size]="16" class="mt-1 shrink-0"></ui-icon>
                <span>می‌توانید اطلاعات را تکمیل یا ویرایش کنید؛ پشتیبانی پیش از تأیید آن را بررسی خواهد کرد.</span>
              </p>
            } @else {
              <p class="mt-2 text-sm text-muted">وضعیت تأیید نامشخص است. ویرایش در دسترس نیست.</p>
            }
          </div>
        </div>
      </section>
      @if (current.editable) {
        <p class="text-sm text-muted">برای تغییر شمارهٔ ورود با پشتیبانی تماس بگیرید.</p>
        @if (!current.financeAvailable) {
          <p class="text-sm text-muted">بخش مالی این حساب ثبت نشده است. برای تکمیل آن با پشتیبانی تماس بگیرید.</p>
        }
      }

      <form class="space-y-4 sm:space-y-5" autocomplete="off" (submit)="saveProfile($event)">
        @for (row of profileSectionRows; track $index) {
          <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5 items-stretch">
            @for (section of row; track section.id) {
              <section class="h-full flex flex-col rounded-2xl border border-border bg-surface p-4 sm:p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800" [attr.aria-labelledby]="section.id + '-title'">
                <div class="mb-3 sm:mb-4 flex items-center gap-3 border-b border-border pb-3 dark:border-slate-700">
                  <div class="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <ui-icon [name]="section.icon" [size]="22"></ui-icon>
                  </div>
                  <h2 [id]="section.id + '-title'" class="text-lg sm:text-xl font-bold text-foreground dark:text-slate-100">{{ section.title }}</h2>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2.5 sm:gap-x-4 sm:gap-y-3">
                  @for (field of section.fields; track field.id) {
                    <div class="min-w-0" [ngClass]="{ 'sm:col-span-2': field.fullWidth }">
                      <label [for]="field.id" class="mb-1.5 block text-xs sm:text-sm font-bold leading-5 text-muted">{{ field.label }}</label>
                      @if (field.control === 'textarea') {
                        <textarea
                          [id]="field.id"
                          [readonly]="locked(field.key)"
                          [attr.aria-readonly]="locked(field.key)"
                          [value]="profileFieldValue(field.key)"
                          (input)="onProfileFieldInput(field.key, $event)"
                          rows="3"
                          autocomplete="off"
                          class="min-h-20 w-full resize-y rounded-xl border border-border bg-background px-3 py-2.5 text-sm leading-6 text-right text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 read-only:cursor-text read-only:resize-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                        </textarea>
                      } @else if (field.control === 'select') {
                        <select
                          [id]="field.id"
                          [disabled]="locked(field.key)"
                          [attr.aria-readonly]="locked(field.key)"
                          [value]="profileFieldValue(field.key)"
                          (change)="onProfileFieldInput(field.key, $event)"
                          class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-right text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:cursor-default disabled:opacity-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:disabled:text-slate-100">
                          <option value="" [selected]="!profileFieldValue(field.key)">انتخاب کنید</option>
                          @for (option of optionsForField(field); track option.value) {
                            <option [value]="option.value" [disabled]="option.disabled"
                              [selected]="profileFieldValue(field.key) === option.value">{{ option.label }}</option>
                          }
                        </select>
                      } @else {
                        <input
                          [id]="field.id"
                          type="text"
                          [attr.inputmode]="field.inputMode ?? null"
                          [attr.dir]="field.direction ?? null"
                          [readonly]="locked(field.key)"
                          [attr.aria-readonly]="locked(field.key)"
                          [value]="profileFieldValue(field.key)"
                          (input)="onProfileFieldInput(field.key, $event)"
                          autocomplete="off"
                          class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-right text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 read-only:cursor-text dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                      }
                    </div>
                  }
                </div>
              </section>
            }
          </div>
        }

        @if (error()) { <p role="alert" class="text-sm text-danger">{{ error() }}</p> }
        @if (current.editable) {
          <div class="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-2xl border border-border bg-surface p-3 sm:px-4 dark:border-slate-700 dark:bg-slate-800">
            <div class="min-h-5">
              @if (saveFeedbackVisible()) {
                <p role="status" class="flex items-center gap-2 text-sm font-bold text-success">
                  <ui-icon name="check-circle" [size]="18"></ui-icon>
                  اطلاعات ذخیره شد.
                </p>
              }
            </div>
            <button
              type="submit" [disabled]="saving() || blocked()"
              class="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-primary/20 transition-colors hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary/30">
              <ui-icon name="save" [size]="19"></ui-icon>
              ذخیره اطلاعات
            </button>
          </div>
        }
      </form>
      } @else if (error()) {
        <p role="alert" class="text-sm text-danger">{{ error() }}</p>
      } @else {
        <app-content-skeleton shape="form" label="در حال دریافت اطلاعات حساب…" />
      }
    </div>
  `
})
export class EmployerProfileComponent {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  readonly profile = signal<Profile | null>(null);
  readonly saving = signal(false);
  readonly blocked = signal(false);
  readonly error = signal('');
  readonly saveFeedbackVisible = signal(false);
  private draftProfile: Partial<EmployerProfileFormModel> = {};

  readonly profileSectionRows: readonly (readonly EmployerProfileSection[])[] = [
    [
      {
        id: 'user-information',
        title: 'مشخصات کاربر',
        icon: 'user',
        fields: [
          { id: 'employer-field-01', key: 'mobile', label: 'موبایل', inputMode: 'tel', direction: 'ltr' },
          { id: 'full-name', key: 'fullName', label: 'نام و نام خانوادگی' },
          { id: 'national-code', key: 'nationalCode', label: 'کد ملی', inputMode: 'numeric', direction: 'ltr' },
          { id: 'employer-field-04', key: 'email', label: 'ایمیل', inputMode: 'email', direction: 'ltr' }
        ]
      },
      {
        id: 'additional-information',
        title: 'اطلاعات تکمیلی',
        icon: 'map-pin',
        fields: [
          { id: 'landline', key: 'landline', label: 'تلفن ثابت', inputMode: 'tel', direction: 'ltr' },
          { id: 'province', key: 'province', label: 'استان', control: 'select' },
          { id: 'county', key: 'county', label: 'شهرستان', control: 'select' },
          { id: 'city', key: 'city', label: 'شهر', control: 'select' },
          { id: 'user-type', key: 'userType', label: 'نوع کاربر', control: 'select', options: ['حقیقی', 'حقوقی'] },
          { id: 'gender', key: 'gender', label: 'جنسیت', control: 'select', options: ['مرد', 'زن'] }
        ]
      }
    ],
    [
      {
        id: 'legal-company-information',
        title: 'مشخصات شرکت حقوقی',
        icon: 'briefcase',
        fields: [
          { id: 'company-name', key: 'companyName', label: 'نام شرکت یا موسسه' },
          { id: 'registration-number', key: 'registrationNumber', label: 'شماره ثبت', inputMode: 'numeric', direction: 'ltr' },
          { id: 'national-id', key: 'nationalId', label: 'شناسه ملی', inputMode: 'numeric', direction: 'ltr' },
          { id: 'economic-code', key: 'economicCode', label: 'کد اقتصادی', inputMode: 'numeric', direction: 'ltr' },
          { id: 'registered-address', key: 'registeredAddress', label: 'آدرس ثبتی شرکت', control: 'textarea', fullWidth: true }
        ]
      },
      {
        id: 'financial-responsible-information',
        title: 'مشخصات مسئول مالی',
        icon: 'banknote',
        fields: [
          { id: 'financial-responsible-name', key: 'financialResponsibleName', label: 'نام و نام خانوادگی مسئول مالی' },
          { id: 'employer-field-17', key: 'financialResponsiblePhone', label: 'تلفن ثابت مسئول مالی', inputMode: 'tel', direction: 'ltr' },
          { id: 'refund-iban', key: 'refundIban', label: 'شماره شبا جهت بازگشت وجه', direction: 'ltr', fullWidth: true }
        ]
      }
    ]
  ];

  constructor() {
    this.http.get<Profile>(PROFILE_URL).pipe(timeout(15000), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: profile => this.accept(profile),
      error: () => this.error.set('دریافت اطلاعات حساب انجام نشد. صفحه را دوباره بارگذاری کنید.')
    });
  }

  private accept(profile: Profile): void {
    this.profile.set(profile);
    this.draftProfile = {};
    this.error.set('');
  }

  locked(key: EmployerProfileFieldKey): boolean {
    const current = this.profile();
    return !current?.editable || this.saving() || this.blocked() || key === 'mobile' ||
      (!current.financeAvailable && ['financialResponsibleName', 'financialResponsiblePhone', 'refundIban'].includes(key));
  }

  profileFieldValue(key: EmployerProfileFieldKey): string {
    return this.draftProfile[key] ?? String(this.profile()?.fields[FIELDS[key]] ?? '');
  }

  updateDraftField(key: EmployerProfileFieldKey, value: string): void {
    if (this.locked(key)) return;
    this.draftProfile[key] = value;
    if (key === 'province') this.draftProfile.county = '';
    if (key === 'province' || key === 'county') this.draftProfile.city = '';
    this.saveFeedbackVisible.set(false);
    this.error.set('');
  }

  optionsForField(field: EmployerProfileField): FieldOption[] {
    const selected = this.profileFieldValue(field.key);
    const geo = this.profile()!.geography;
    const source = field.key === 'province' ? geo.provinces :
      field.key === 'county' ? geo.counties : field.key === 'city' ? geo.cities : null;
    const parent = field.key === 'county' ? this.profileFieldValue('province') :
      field.key === 'city' ? this.profileFieldValue('county') : null;
    const options = source
      ? source.filter(row => (parent === null || String(row.parent_id) === parent) && row.removed === false)
        .map(row => ({value: String(row.id), label: row.name, disabled: false}))
      : (field.options ?? []).map((label, index) => ({value: String(index), label, disabled: false}));
    if (selected && !options.some(option => option.value === selected)) {
      const stored = source?.find(row => String(row.id) === selected);
      options.push({value: selected, label: stored ? stored.name + ' (غیرقابل انتخاب جدید)' : 'نامشخص', disabled: true});
    }
    return options;
  }

  onProfileFieldInput(key: EmployerProfileFieldKey, event: Event): void {
    this.updateDraftField(key, (event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value);
  }

  saveProfile(event: SubmitEvent): void {
    event.preventDefault();
    const current = this.profile();
    if (!current?.editable || this.saving() || this.blocked()) return;
    if (!(['province', 'county', 'city'] as const).every(key => this.profileFieldValue(key))) {
      this.error.set('استان، شهرستان و شهر را انتخاب کنید.');
      return;
    }
    const fields: Record<string, ProfileValue> = {};
    for (const key of Object.keys(this.draftProfile) as EmployerProfileFieldKey[]) {
      const value = this.profileFieldValue(key);
      if (value === String(current.fields[FIELDS[key]] ?? '')) continue;
      const isCode = ['province', 'county', 'city', 'userType', 'gender'].includes(key);
      fields[FIELDS[key]] = value === '' && key !== 'fullName' ? null : isCode ? Number(value) : value;
    }
    if (!Object.keys(fields).length) {
      this.error.set('تغییری برای ذخیره وجود ندارد.');
      return;
    }

    this.saving.set(true);
    this.saveFeedbackVisible.set(false);
    this.error.set('');
    this.http.patch<Profile>(PROFILE_URL, {fields}, {
      headers: {...accountCsrf(), 'If-Match': '"' + current.version + '"'}
    }).pipe(timeout(15000), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.accept(saved);
        this.saving.set(false);
        this.saveFeedbackVisible.set(true);
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        if (error.status === 422) {
          this.error.set(error.error?.error?.code === 'INVALID_GEOGRAPHY'
            ? 'محدودهٔ جغرافیایی معتبر نیست.' : 'اطلاعات واردشده را بررسی کنید.');
          return;
        }
        this.blocked.set(true);
        this.error.set(error.status === 412 || error.status === 409
          ? 'اطلاعات یا وضعیت حساب تغییر کرده است. پیش از تلاش دوباره صفحه را بارگذاری کنید.'
          : 'ذخیره تأیید نشد. پیش از تلاش دوباره اطلاعات حساب را بررسی کنید.');
      }
    });
  }
}
