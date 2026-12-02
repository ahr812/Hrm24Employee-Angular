import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../auth/auth.service';
import { Fish24RoleId } from '../models/fish24-role.model';

/** Compatibility facade. Runtime identity is now server-owned, never selectable. */
@Injectable({ providedIn: 'root' })
export class Fish24RolePreviewService {
  private readonly auth = inject(AuthService);
  readonly previewAccountId = computed(() => this.auth.serverSession()?.account_id ?? null);
  readonly previewSignInError = signal<string | null>(null).asReadonly();
  readonly previewRole = this.auth.roleKey;
  getPreviewRole(): Fish24RoleId { return this.auth.roleKey(); }
  getPreviewRoles(): readonly Fish24RoleId[] { return this.auth.isAuthenticated() ? [this.getPreviewRole()] : []; }
  getPreviewOptions() { return [{ id: this.getPreviewRole(), label: 'نقش حساب جاری', isActive: true }]; }
  getPreviewAccounts(): { id: number; fullName: string; isActive: boolean }[] { return []; }
  setPreviewRole(_role: Fish24RoleId): void { /* Server identity cannot be changed locally. */ }
  signInAccount(_id: number): boolean { return false; }
  resetToDefault(): void { /* No implicit administrator. */ }
}
