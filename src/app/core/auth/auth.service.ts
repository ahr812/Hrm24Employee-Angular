import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom, timeout } from 'rxjs';

export interface User { id: string; username: string; fullName: string; email: string; role: string; avatar: string; mobile: string; }
export interface ServerSession { account_id: number; role_id: number; permissions: number[]; profile?: { full_name: string | null; email: string | null; mobile: string; role_name: string | null }; }
export interface AuthResult { success: boolean; message: string; }

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly state = signal<ServerSession | null>(null);
  readonly serverSession = this.state.asReadonly();
  readonly error = signal('');
  readonly busy = signal(false);
  private pending: Promise<boolean> | null = null;
  private generation = 0;
  readonly isAuthenticated = computed(() => this.state() !== null);
  readonly roleKey = computed(() => {
    const id = this.state()?.role_id;
    return id === 2 ? 'employer' : id === 3 ? 'employee' : id ? `server-role-${id}` : 'anonymous';
  });
  readonly currentUser = computed<User | null>(() => {
    const s = this.state();
    return s ? { id: String(s.account_id), username: s.profile?.mobile ?? '', fullName: s.profile?.full_name?.trim() || `حساب ${s.account_id}`, email: s.profile?.email ?? '', role: s.profile?.role_name ?? '', avatar: '', mobile: s.profile?.mobile ?? '' } : null;
  });
  readonly isManager = computed(() => !!this.state() && ![2, 3].includes(this.state()!.role_id));
  readonly canViewTeamAnalytics = this.isManager;
  readonly canViewPersonalAnalytics = this.isAuthenticated;

  constructor() {
    // Old preview sessions and plaintext demo accounts never authenticate API users.
    try { for (const key of ['hrm24_session', 'hrm24_otp', 'hrm24_users']) localStorage.removeItem(key); } catch { /* Storage can be disabled. */ }
  }
  home(): string { return this.roleKey() === 'employer' ? '/fish24/employer/dashboard' : this.roleKey() === 'employee' ? '/fish24/my/documents' : '/dashboard'; }
  async refresh(): Promise<boolean> {
    if (this.pending) return this.pending;
    const generation = this.generation;
    this.pending = (async () => {
      try {
        const s = await firstValueFrom(this.http.get<ServerSession>('/api/auth/session').pipe(timeout(12000)));
        if (!Number.isSafeInteger(s.account_id) || s.account_id < 1 || !Number.isSafeInteger(s.role_id) || s.role_id < 1 || !Array.isArray(s.permissions) || !s.permissions.every(Number.isSafeInteger)) throw new Error('Invalid session response');
        if (generation !== this.generation) return false;
        this.state.set(s); this.error.set(''); return true;
      } catch (e) { if (generation !== this.generation) return false; this.state.set(null); this.error.set(e instanceof HttpErrorResponse && e.status === 401 ? '' : this.message(e)); return false; }
      finally { this.pending = null; }
    })();
    return this.pending;
  }
  async login(mobile: string, password: string): Promise<AuthResult> {
    if (this.busy()) return { success: false, message: 'در حال بررسی ورود…' };
    this.busy.set(true); this.error.set('');
    try {
      await firstValueFrom(this.http.post('/api/auth/login', { mobile, password }).pipe(timeout(15000)));
      const success = await this.refresh();
      return { success, message: success ? '' : this.error() || 'نشست ورود دریافت نشد.' };
    } catch (e) { const message = this.message(e); this.error.set(message); return { success: false, message }; }
    finally { this.busy.set(false); }
  }
  async logout(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true); this.error.set('');
    try {
      const csrf = document.cookie.split('; ').find(c => c.startsWith('__Host-fish24_csrf_v1='))?.split('=').slice(1).join('=') ?? '';
      await firstValueFrom(this.http.post('/api/auth/logout', {}, { headers: { 'X-CSRF-Token': csrf } }).pipe(timeout(12000)));
      this.generation++; this.state.set(null); await this.router.navigateByUrl('/login');
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 401) { this.generation++; this.state.set(null); await this.router.navigateByUrl('/login'); }
      else this.error.set('خروج تأیید نشد. اتصال را بررسی کرده و دوباره تلاش کنید.');
    } finally { this.busy.set(false); }
  }
  private message(e: unknown): string {
    if (e instanceof HttpErrorResponse) {
      if (e.status === 401) return 'شماره موبایل یا رمز عبور نادرست است.';
      if (e.status === 429) return 'تعداد تلاش‌ها بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.';
      if (e.status === 403) return 'نشانی اتصال برنامه مجاز نیست. تنظیمات اتصال باید بررسی شود.';
      if (e.status === 422) return 'شماره موبایل و رمز عبور را بررسی کنید.';
    }
    return 'ارتباط با سرویس ورود برقرار نشد. دوباره تلاش کنید.';
  }
  private unavailable(): AuthResult { return { success: false, message: 'این قابلیت هنوز به سرویس اصلی متصل نشده است.' }; }
  register(..._args: string[]): AuthResult { return this.unavailable(); }
  resetPassword(..._args: string[]): AuthResult { return this.unavailable(); }
  changePassword(..._args: string[]): AuthResult { return this.unavailable(); }
}
