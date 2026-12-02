import { Component, inject } from '@angular/core';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-current-account', standalone: true,
  template: `
    <section dir="rtl" class="max-w-2xl mx-auto rounded-xl border border-border bg-surface p-5 sm:p-8 dark:bg-slate-800">
      <h1 class="text-xl font-bold mb-6">اطلاعات حساب من</h1>
      <dl class="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
        <div><dt class="text-muted mb-1">نام و نام خانوادگی</dt><dd class="break-words">{{ auth.serverSession()?.profile?.full_name || '—' }}</dd></div>
        <div><dt class="text-muted mb-1">نقش</dt><dd class="break-words">{{ auth.currentUser()?.role || '—' }}</dd></div>
        <div><dt class="text-muted mb-1">موبایل</dt><dd dir="ltr" class="text-right">{{ auth.currentUser()?.mobile || '—' }}</dd></div>
        <div><dt class="text-muted mb-1">ایمیل</dt><dd dir="ltr" class="text-right break-all">{{ auth.currentUser()?.email || '—' }}</dd></div>
        <div><dt class="text-muted mb-1">شناسه حساب</dt><dd>{{ auth.currentUser()?.id }}</dd></div>
      </dl>
      <p class="text-xs text-muted mt-8">این اطلاعات از حساب جاری خوانده شده است. ویرایش مشخصات در این مرحله فعال نیست.</p>
    </section>`
})
export class CurrentAccountComponent { readonly auth = inject(AuthService); }
