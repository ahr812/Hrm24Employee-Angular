import { Component, ElementRef, inject, viewChild } from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';

@Component({
  selector: 'app-logout-confirmation',
  standalone: true,
  template: `
    <dialog #dialog dir="rtl" aria-label="تأیید خروج از حساب کاربری"
      class="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-surface p-6 text-foreground shadow-xl backdrop:bg-black/50 dark:bg-slate-800 dark:text-slate-100"
      (cancel)="auth.busy() && $event.preventDefault()">
      <h2 class="text-lg font-bold">خروج از حساب کاربری</h2>
      <p class="mt-3 text-sm">آیا از خروج از حساب کاربری مطمئن هستید؟</p>
      @if (auth.error()) { <p role="alert" class="mt-3 text-sm text-danger">{{ auth.error() }}</p> }
      <div class="mt-6 flex flex-wrap justify-end gap-3" [attr.aria-busy]="auth.busy()">
        <button type="button" autofocus class="rounded-xl border border-border px-4 py-2 text-sm font-bold"
          [disabled]="auth.busy()" (click)="dialog.close()">انصراف</button>
        <button type="button" class="rounded-xl bg-red-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
          [disabled]="auth.busy()" (click)="confirm()">تأیید خروج</button>
      </div>
    </dialog>
  `
})
export class LogoutConfirmationComponent {
  protected readonly auth = inject(AuthService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(): void {
    const element = this.dialog().nativeElement;
    if (!element.open && !this.auth.busy()) {
      this.auth.error.set('');
      element.showModal();
    }
  }

  async confirm(): Promise<void> {
    const element = this.dialog().nativeElement;
    if (!element.open || this.auth.busy()) return;
    await this.auth.logout();
    if (!this.auth.error()) element.close();
  }
}
