import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';

@Component({
  selector: 'app-login', standalone: true, imports: [FormsModule],
  template: `
  <main dir="rtl" class="min-h-screen flex items-center justify-center p-4 bg-background dark:bg-slate-900">
    <section class="w-full max-w-md rounded-2xl border border-border bg-surface p-6 sm:p-8 dark:bg-slate-800 dark:text-slate-100">
      <h1 class="mb-5">
        <img src="assets/fish24/brand/Fish24FullLogo-light.svg" alt="فیش ۲۴" class="mx-auto w-28 h-auto dark:hidden" />
        <img src="assets/fish24/brand/Fish24FullLogo.svg" alt="فیش ۲۴" class="mx-auto w-28 h-auto hidden dark:block" />
      </h1>
      <h2 class="text-lg text-center mb-6">ورود به حساب کاربری</h2>
      <form (ngSubmit)="submit()" class="space-y-5">
        <div><label for="mobile" class="block mb-2">شماره موبایل</label>
          <input id="mobile" name="mobile" type="tel" autocomplete="username" dir="ltr" required maxlength="32" [(ngModel)]="mobile"
            class="w-full rounded-xl border border-border p-3 bg-background dark:bg-slate-900" /></div>
        <div><label for="password" class="block mb-2">رمز عبور</label>
          <input id="password" name="password" type="password" autocomplete="current-password" required maxlength="1024" [(ngModel)]="password"
            class="w-full rounded-xl border border-border p-3 bg-background dark:bg-slate-900" /></div>
        @if (auth.error()) { <p role="alert" class="text-sm text-danger">{{ auth.error() }}</p> }
        <button type="submit" [disabled]="auth.busy() || !mobile || !password" class="w-full rounded-xl bg-primary p-3 text-white disabled:opacity-50">
          {{ auth.busy() ? 'در حال ورود…' : 'ورود' }}
        </button>
      </form>
    </section>
  </main>`
})
export class LoginComponent {
  readonly auth = inject(AuthService); private readonly router = inject(Router);
  mobile = ''; password = '';
  async submit(): Promise<void> {
    const result = await this.auth.login(this.mobile, this.password);
    this.password = '';
    if (result.success) await this.router.navigateByUrl(this.auth.home());
  }
}
