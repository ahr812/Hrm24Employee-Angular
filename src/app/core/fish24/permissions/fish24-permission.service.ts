import { AuthService } from '../../auth/auth.service';
import { Injectable, inject } from '@angular/core';
import { Fish24User } from '../models/fish24-user.model';
import { Fish24RoleId } from '../models/fish24-role.model';
import { Fish24Permission, FISH24_PERMISSIONS } from './fish24-permissions';
import { ROLE_CAPABILITIES } from './role-capabilities';
import { Fish24PermissionCode } from '../models/fish24-role.model';
import { Fish24RoleStore } from '../roles/fish24-role.store';

type Fish24PermissionInput =
  | Fish24User
  | { roles?: readonly Fish24RoleId[] }
  | readonly Fish24RoleId[]
  | Fish24RoleId
  | null
  | undefined;

@Injectable({ providedIn: 'root' })
export class Fish24PermissionService {
  private readonly roleStore = inject(Fish24RoleStore);
  private readonly auth = inject(AuthService);

  isActiveInternal(input: Fish24PermissionInput): boolean {
    const session = this.auth.serverSession();
    return !!session && (session.role_id === 1 || (session.role_id >= 4 && session.role_id <= 199));
  }

  hasCode(input: Fish24PermissionInput, code: Fish24PermissionCode): boolean {
    const session = this.auth.serverSession();
    return this.isActiveInternal(input) && (code !== 1010 || session?.role_id === 1) &&
      (![1011,1012,1013].includes(code) || [1,4].includes(session?.role_id ?? 0)) &&
      (code !== 1022 || [1, 4, 5, 6].includes(session?.role_id ?? 0)) && !!session?.permissions.includes(code);
  }

  hasAnyCode(input: Fish24PermissionInput, codes: readonly Fish24PermissionCode[]): boolean {
    return codes.some(code => this.hasCode(input, code));
  }

  /**
   * Interim Excel contract: export is restricted to the existing Administrator
   * and Sales roles and still requires access to the exact source module.
   * Custom roles never inherit export rights from management permission codes.
   */
  canExport(
    input: Fish24PermissionInput,
    requiredCodes: readonly Fish24PermissionCode[],
    match: 'all' | 'any' = 'all'
  ): boolean {
    const session = this.auth.serverSession();
    if (!session || ![1, 4].includes(session.role_id)) return false;
    return match === 'all' ? requiredCodes.every(code => this.hasCode(input, code)) : requiredCodes.some(code => this.hasCode(input, code));
  }

  hasPermission(input: Fish24PermissionInput, permission: Fish24Permission): boolean {
    return this.getEffectivePermissions(input).includes(permission);
  }

  hasAnyPermission(input: Fish24PermissionInput, permissions: readonly Fish24Permission[]): boolean {
    return permissions.some((permission) => this.hasPermission(input, permission));
  }

  hasAllPermissions(input: Fish24PermissionInput, permissions: readonly Fish24Permission[]): boolean {
    return permissions.every((permission) => this.hasPermission(input, permission));
  }

  getEffectivePermissions(input: Fish24PermissionInput): readonly Fish24Permission[] {
    const session = this.auth.serverSession();
    if (!session) return [];
    if (session.role_id === 2) return ROLE_CAPABILITIES.employer;
    if (session.role_id === 3) return ROLE_CAPABILITIES.employee;
    // String compatibility capabilities derive only from current numeric grants.
    const map: Partial<Record<Fish24Permission, number[]>> = {
      'general-reports': [1004], 'user-reports': [1002], 'ticket-reports': [1003], 'financial-reports': [1001],
      'user-management': [1009], 'internal-user-management': [1009, 1010],
      'financial-management': [1005, 1006, 1025, 1029], 'discount-management': [1011, 1012, 1013],
      'pricing-management': [1014], 'tickets-messages': [1007, 1008], 'news-management': [1015, 1016, 1017],
      'faq-management': [1023], 'subscriber-management': [1024], 'site-settings': [1018, 1019, 1020, 1021, 1023, 1024],
      'geographic-management': [1019, 1020, 1021]
    };
    return ['dashboard', 'profile', ...Object.entries(map).filter(([name, codes]) => (name !== 'internal-user-management' || session.role_id === 1) && codes!.some(code => session.permissions.includes(code))).map(([name]) => name as Fish24Permission)];
  }

  private resolveRoles(input: Fish24PermissionInput): readonly Fish24RoleId[] {
    if (!input) {
      return [];
    }

    if (Array.isArray(input)) {
      return input;
    }

    if (typeof input === 'string') {
      return [input];
    }

    if ('roles' in input && Array.isArray(input.roles)) {
      return input.roles;
    }

    if ('mobile' in input && Array.isArray((input as Fish24User).roles)) {
      return (input as Fish24User).roles;
    }

    return [];
  }
}

export const fish24Permissions = FISH24_PERMISSIONS;
