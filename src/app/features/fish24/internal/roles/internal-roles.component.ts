import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Fish24PermissionCode, Fish24RoleDefinition, Fish24RoleId } from '../../../../core/fish24/models/fish24-role.model';
import { FISH24_PERMISSION_CATALOG } from '../../../../core/fish24/permissions/fish24-permission-catalog';
import { Fish24RoleMutationError, Fish24RoleStore } from '../../../../core/fish24/roles/fish24-role.store';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { Fish24RolePreviewService } from '../../../../core/fish24/dev/fish24-role-preview.service';

@Component({
  selector: 'app-internal-roles',
  standalone: true,
  imports: [FormsModule],
  template: `
    <main class="mx-auto max-w-[95%] space-y-5" dir="rtl">
      <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 class="text-2xl font-extrabold text-primary sm:text-3xl">مدیریت نقش‌ها و مجوزها</h1>
          <p class="mt-1 text-sm leading-7 text-muted">هر کارمند داخلی دقیقاً یک نقش دارد. مجوزها فقط از کاتالوگ ۲۹ کدی Legacy انتخاب می‌شوند.</p>
        </div>
        <button id="create-role-button" type="button" (click)="openCreate()" class="min-h-11 rounded-xl bg-primary px-5 text-sm font-bold text-white">ایجاد نقش داخلی</button>
      </header>

      <section class="rounded-2xl border border-amber-300/60 bg-amber-50 p-4 text-sm leading-7 text-amber-950 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-100">
        این صفحه پیش‌نمایش frontend است. ذخیره پایدار، تخصیص شناسه سازگار با Legacy و کنترل امنیتی نهایی باید در backend انجام شود. غیرفعال‌سازی و حذف نرم در ساختار فعلی هر دو به <b>Roles.IsRemoved</b> وابسته‌اند.
      </section>

      <section class="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="فهرست نقش‌ها">
        @for (role of roles(); track role.id) {
          <article class="rounded-2xl border border-border bg-surface p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800" [attr.data-role-id]="role.id">
            <div class="flex items-start justify-between gap-3">
              <div>
                <h2 class="font-extrabold text-foreground dark:text-slate-100">{{ role.label }}</h2>
                <p class="mt-1 text-xs text-muted">شناسه Legacy: {{ role.legacyRoleId ?? 'توسط backend' }}</p>
              </div>
              <span [class]="role.isActive ? 'rounded-full bg-success/15 px-2 py-1 text-xs font-bold text-success' : 'rounded-full bg-danger/15 px-2 py-1 text-xs font-bold text-danger'">{{ role.isActive ? 'فعال' : 'غیرفعال' }}</span>
            </div>
            <p class="mt-3 min-h-12 text-sm leading-6 text-muted">{{ role.meaning }}</p>
            <div class="mt-3 flex flex-wrap gap-1.5">
              <span class="rounded-lg bg-primary/10 px-2 py-1 text-xs font-bold text-primary">{{ role.permissionCodes.length }} مجوز</span>
              @if (role.isSystem) { <span class="rounded-lg bg-slate-200 px-2 py-1 text-xs font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">سیستمی و محافظت‌شده</span> }
              @if (role.kind !== 'internal') { <span class="rounded-lg bg-violet-100 px-2 py-1 text-xs font-bold text-violet-700">مالکیت {{ role.kind === 'employer' ? 'کارفرما' : 'کارمند' }}</span> }
            </div>
            @if (role.kind === 'internal') {
              <div class="mt-4 border-t border-border pt-3 dark:border-slate-700">
                <p class="mb-2 text-xs font-semibold text-muted">وابستگی: {{ dependencies(role.id).accountCount }} کاربر، {{ dependencies(role.id).ticketCount }} تیکت</p>
                <div class="flex flex-wrap gap-2">
                  <button type="button" (click)="openEdit(role)" [disabled]="role.isSystem" class="min-h-9 rounded-lg border border-primary/30 px-3 text-xs font-bold text-primary disabled:cursor-not-allowed disabled:opacity-40">ویرایش</button>
                  <button type="button" (click)="requestAction(role, 'toggle')" [disabled]="role.isSystem" class="min-h-9 rounded-lg border border-border px-3 text-xs font-bold text-foreground disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200">{{ role.isActive ? 'غیرفعال‌سازی' : 'بازیابی/فعال‌سازی' }}</button>
                  <button type="button" (click)="requestAction(role, 'remove')" [disabled]="role.isSystem" class="min-h-9 rounded-lg border border-danger/30 px-3 text-xs font-bold text-danger disabled:cursor-not-allowed disabled:opacity-40">حذف</button>
                </div>
              </div>
            }
          </article>
        }
      </section>

      @if (editorOpen()) {
        <div class="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm sm:items-center" (click)="closeEditor()">
          <section role="dialog" aria-modal="true" aria-labelledby="role-editor-title" class="my-auto w-full max-w-3xl rounded-2xl border border-border bg-surface shadow-2xl dark:border-slate-700 dark:bg-slate-800" (click)="$event.stopPropagation()">
            <div class="flex items-center justify-between border-b border-border p-4 dark:border-slate-700">
              <h2 id="role-editor-title" class="text-lg font-extrabold text-foreground dark:text-slate-100">{{ editingRoleId() ? 'ویرایش نقش سفارشی' : 'ایجاد نقش سفارشی' }}</h2>
              <button type="button" (click)="closeEditor()" class="rounded-lg p-2 text-muted" aria-label="بستن">×</button>
            </div>
            <form (ngSubmit)="save()" class="space-y-4 p-4">
              <div>
                <label for="role-name" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">نام نقش</label>
                <input id="role-name" name="roleName" [(ngModel)]="draftName" maxlength="50" required class="h-11 w-full rounded-xl border border-border bg-background px-3 text-foreground outline-none focus:border-primary dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
              </div>
              <div>
                <div class="mb-2 flex items-center justify-between gap-2"><h3 class="text-sm font-extrabold text-foreground dark:text-slate-100">تخصیص مجوزها</h3><span class="text-xs font-bold text-primary">{{ selectedCodes().length }} از ۲۹</span></div>
                <div class="max-h-[45vh] space-y-4 overflow-y-auto rounded-xl border border-border p-3 dark:border-slate-700">
                  @for (group of permissionGroups(); track group.name) {
                    <fieldset>
                      <legend class="mb-2 text-sm font-extrabold text-primary">{{ group.name }}</legend>
                      <div class="grid gap-2 sm:grid-cols-2">
                        @for (permission of group.items; track permission.code) {
                          <label class="flex cursor-pointer items-start gap-2 rounded-lg border border-border p-2 text-sm dark:border-slate-700">
                            <input type="checkbox" [checked]="hasSelected(permission.code)" (change)="togglePermission(permission.code, $event)" class="mt-1 h-4 w-4 accent-primary">
                            <span><b>{{ permission.code }}</b> — {{ permission.label }} @if (permission.note) { <small class="mt-1 block text-muted">{{ permission.note }}</small> }</span>
                          </label>
                        }
                      </div>
                    </fieldset>
                  }
                </div>
              </div>
              @if (formError()) { <p role="alert" class="rounded-xl bg-danger/10 p-3 text-sm font-bold text-danger">{{ formError() }}</p> }
              <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" (click)="closeEditor()" class="min-h-11 rounded-xl border border-border px-4 font-bold dark:text-slate-200">انصراف</button><button id="save-role-button" type="submit" class="min-h-11 rounded-xl bg-primary px-5 font-bold text-white">ذخیره نقش</button></div>
            </form>
          </section>
        </div>
      }

      @if (pendingRole(); as role) {
        <div class="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm" (click)="cancelAction()">
          <section role="alertdialog" aria-modal="true" aria-labelledby="role-confirm-title" class="w-full max-w-md rounded-2xl border border-border bg-surface p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-800" (click)="$event.stopPropagation()">
            <h2 id="role-confirm-title" class="text-lg font-extrabold text-foreground dark:text-slate-100">تأیید عملیات نقش</h2>
            <p class="mt-2 text-sm leading-7 text-muted">{{ pendingAction() === 'remove' ? 'حذف فقط برای نقش بدون وابستگی مجاز است.' : role.isActive ? 'ورود جدید و انتخاب این نقش برای تخصیص یا ارجاع متوقف می‌شود.' : 'نقش دوباره برای ورود و انتخاب جدید واجد شرایط می‌شود.' }}</p>
            <p class="mt-2 rounded-xl bg-background p-3 text-sm font-bold dark:bg-slate-900">{{ role.label }}</p>
            <div class="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" (click)="cancelAction()" class="min-h-11 rounded-xl border border-border px-4 font-bold dark:text-slate-200">انصراف</button><button id="confirm-role-action" type="button" (click)="confirmAction()" class="min-h-11 rounded-xl bg-primary px-5 font-bold text-white">تأیید</button></div>
          </section>
        </div>
      }
    </main>
  `
})
export class InternalRolesComponent {
  private readonly store = inject(Fish24RoleStore);
  private readonly toast = inject(ToastService);
  private readonly preview = inject(Fish24RolePreviewService);
  readonly roles = this.store.roles;
  readonly editorOpen = signal(false);
  readonly editingRoleId = signal<Fish24RoleId | null>(null);
  readonly selectedCodes = signal<readonly Fish24PermissionCode[]>([]);
  readonly formError = signal('');
  readonly pendingRole = signal<Fish24RoleDefinition | null>(null);
  readonly pendingAction = signal<'toggle' | 'remove' | null>(null);
  draftName = '';
  readonly permissionGroups = computed(() => {
    const groups = new Map<string, typeof FISH24_PERMISSION_CATALOG[number][]>();
    for (const permission of FISH24_PERMISSION_CATALOG) groups.set(permission.group, [...(groups.get(permission.group) ?? []), permission]);
    return Array.from(groups, ([name, items]) => ({ name, items }));
  });

  dependencies(id: Fish24RoleId) { return this.store.dependencies(id); }
  openCreate(): void { this.editingRoleId.set(null); this.draftName = ''; this.selectedCodes.set([]); this.formError.set(''); this.editorOpen.set(true); }
  openEdit(role: Fish24RoleDefinition): void { if (role.isSystem) return; this.editingRoleId.set(role.id); this.draftName = role.label; this.selectedCodes.set([...role.permissionCodes]); this.formError.set(''); this.editorOpen.set(true); }
  closeEditor(): void { this.editorOpen.set(false); this.formError.set(''); }
  hasSelected(code: Fish24PermissionCode): boolean { return this.selectedCodes().includes(code); }
  togglePermission(code: Fish24PermissionCode, event: Event): void { const checked = (event.target as HTMLInputElement).checked; this.selectedCodes.update(codes => checked ? [...codes, code] : codes.filter(item => item !== code)); }
  save(): void {
    const id = this.editingRoleId();
    const actor = this.preview.getPreviewRole();
    const result = id ? this.store.update(actor, id, this.draftName, this.selectedCodes()) : this.store.create(actor, this.draftName, this.selectedCodes());
    if (!result.ok) { this.formError.set(this.errorMessage(result.error)); return; }
    this.closeEditor(); this.toast.show('نقش نمایشی با موفقیت ذخیره شد.', 'success');
  }
  requestAction(role: Fish24RoleDefinition, action: 'toggle' | 'remove'): void { if (role.isSystem) return; this.pendingRole.set(role); this.pendingAction.set(action); }
  cancelAction(): void { this.pendingRole.set(null); this.pendingAction.set(null); }
  confirmAction(): void {
    const role = this.pendingRole(); const action = this.pendingAction();
    if (!role || !action) return;
    const result = action === 'toggle'
      ? this.store.setActive(this.preview.getPreviewRole(), role.id, !role.isActive)
      : this.store.remove(this.preview.getPreviewRole(), role.id);
    this.cancelAction();
    this.report(result.error, result.ok ? action === 'toggle' ? 'وضعیت نقش تغییر کرد.' : 'نقش بدون وابستگی حذف شد.' : '');
  }
  private report(error: Fish24RoleMutationError | undefined, success: string): void { this.toast.show(error ? this.errorMessage(error) : success, error ? 'error' : 'success'); }
  private errorMessage(error?: Fish24RoleMutationError): string {
    const messages: Record<Fish24RoleMutationError, string> = {
      'not-found': 'نقش پیدا نشد.', 'system-role': 'نقش سیستمی یا نقش غیر داخلی قابل تغییر نیست.', 'duplicate-name': 'نام نقش تکراری است.', 'invalid-name': 'نام نقش الزامی و حداکثر ۵۰ نویسه است.', 'invalid-permission': 'یک کد خارج از کاتالوگ مجاز ارسال شده است.', 'has-dependencies': 'تا وقتی کاربر یا تیکت به این نقش وابسته است حذف ممکن نیست؛ غیرفعال‌سازی را بررسی کنید.', 'last-role-admin': 'این عملیات آخرین حساب فعال دارای مجوز مدیریت نقش‌ها را از بین می‌برد.', 'forbidden': 'نقش فعلی مجوز اجرای مستقیم این فرمان را ندارد.'
    };
    return error ? messages[error] : 'عملیات انجام نشد.';
  }
}
