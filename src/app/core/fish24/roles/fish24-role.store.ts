import { Injectable, computed, signal } from '@angular/core';
import { Fish24PermissionCode, Fish24RoleDefinition, Fish24RoleId } from '../models/fish24-role.model';
import { FISH24_PERMISSION_CODES } from '../permissions/fish24-permission-catalog';
import { fish24TicketRoleReferences } from './fish24-ticket-role-reference.store';

export interface Fish24InternalStaffFixture {
  readonly id: number;
  readonly fullName: string;
  readonly mobile: string;
  readonly roleId: Fish24RoleId;
  readonly isActive: boolean;
}

export interface Fish24RoleDependency {
  readonly accountCount: number;
  readonly ticketCount: number;
}

export type Fish24RoleMutationError =
  | 'not-found' | 'system-role' | 'duplicate-name' | 'invalid-name'
  | 'invalid-permission' | 'has-dependencies' | 'last-role-admin' | 'forbidden';

export interface Fish24RoleMutationResult {
  readonly ok: boolean;
  readonly error?: Fish24RoleMutationError;
  readonly roleId?: Fish24RoleId;
}

const all = [...FISH24_PERMISSION_CODES];
const sales: readonly Fish24PermissionCode[] = all.filter(code => ![1010, 1027, 1028].includes(code));
const support: readonly Fish24PermissionCode[] = [1002, 1003, 1004, 1007, 1008, 1009, 1015, 1016, 1017, 1022, 1023, 1024];

type Fish24StoredRoleDefinition = Omit<Fish24RoleDefinition, 'isActive'>;

const INITIAL_ROLES: readonly Fish24StoredRoleDefinition[] = [
  { id: 'super-admin', legacyRoleId: 1, label: 'مدیر سامانه', meaning: 'نقش سیستمی داخلی با همه ۲۹ مجوز Legacy.', kind: 'internal', isSystem: true, isRemoved: false, permissionCodes: all },
  { id: 'sales-expert', legacyRoleId: 4, label: 'کارشناس فروش', meaning: 'نقش سیستمی داخلی فروش.', kind: 'internal', isSystem: true, isRemoved: false, permissionCodes: all },
  { id: 'support-expert', legacyRoleId: 5, label: 'کارشناس پشتیبانی', meaning: 'نقش سیستمی داخلی پشتیبانی بدون دسترسی مالی و تنظیمات.', kind: 'internal', isSystem: true, isRemoved: false, permissionCodes: support },
  { id: 'employer', legacyRoleId: 2, label: 'کارفرما', meaning: 'نقش سیستمی مالک داده‌های کارفرمایی؛ قابل تخصیص به کارکنان داخلی نیست.', kind: 'employer', isSystem: true, isRemoved: false, permissionCodes: [] },
  { id: 'employee', legacyRoleId: 3, label: 'کارمند', meaning: 'نقش سیستمی مالک داده‌های کارمندی؛ قابل تخصیص به کارکنان داخلی نیست.', kind: 'employee', isSystem: true, isRemoved: false, permissionCodes: [] },
  { id: 'custom-auditor', legacyRoleId: 20, label: 'بازرس گزارش‌ها', meaning: 'داده نمایشی: نقش سفارشی محدود به گزارش‌های عمومی و کاربران.', kind: 'internal', isSystem: false, isRemoved: false, permissionCodes: [1002, 1004] },
  { id: 'custom-archive', legacyRoleId: 21, label: 'پاسخ‌گوی بایگانی', meaning: 'داده نمایشی: نقش غیرفعال با سابقه کاربر و ارجاع تیکت.', kind: 'internal', isSystem: false, isRemoved: true, permissionCodes: [1008, 1022] }
];

const INITIAL_STAFF: readonly Fish24InternalStaffFixture[] = [
  { id: 2001, fullName: 'علی رضایی', mobile: '09190000004', roleId: 'super-admin', isActive: true },
  { id: 2002, fullName: 'مریم کریمی', mobile: '09210000003', roleId: 'sales-expert', isActive: false },
  { id: 2003, fullName: 'سارا محمدی', mobile: '09910000002', roleId: 'support-expert', isActive: true },
  { id: 2004, fullName: 'کیوان نادری', mobile: '09120000020', roleId: 'custom-auditor', isActive: true },
  { id: 2005, fullName: 'رکورد تاریخی', mobile: '09120000021', roleId: 'custom-archive', isActive: false }
];

@Injectable({ providedIn: 'root' })
export class Fish24RoleStore {
  private readonly roleState = signal<readonly Fish24StoredRoleDefinition[]>(INITIAL_ROLES.map(role => ({
    ...role,
    isSystem: role.kind !== 'internal',
    permissionCodes: role.id === 'sales-expert' ? sales : role.permissionCodes
  })));
  private readonly staffState = signal<readonly Fish24InternalStaffFixture[]>(INITIAL_STAFF);
  private nextCustomId = 30;

  readonly roles = computed(() => this.roleState().map(role => this.toRoleDefinition(role)));
  readonly staff = this.staffState.asReadonly();
  readonly internalRoles = computed(() => this.roles().filter(role => role.kind === 'internal'));
  readonly activeAssignableInternalRoles = computed(() => this.internalRoles().filter(role => role.isActive && !role.isRemoved));

  role(id: Fish24RoleId): Fish24RoleDefinition | undefined { const role = this.roleState().find(item => item.id === id); return role ? this.toRoleDefinition(role) : undefined; }
  isProtectedOwnershipRole(id: Fish24RoleId): boolean { return id === 'employer' || id === 'employee'; }
  roleLabel(id: Fish24RoleId): string { return this.role(id)?.label ?? `نقش ناشناخته (${id})`; }
  permissionCodes(id: Fish24RoleId): readonly Fish24PermissionCode[] { return this.role(id)?.permissionCodes ?? []; }
  hasCode(id: Fish24RoleId, code: Fish24PermissionCode): boolean { return this.permissionCodes(id).includes(code); }
  canLogin(staff: Fish24InternalStaffFixture): boolean { const role = this.role(staff.roleId); return staff.isActive && !!role && role.kind === 'internal' && role.isActive && !role.isRemoved; }
  dependencies(id: Fish24RoleId): Fish24RoleDependency {
    return { accountCount: this.staffState().filter(item => item.roleId === id).length, ticketCount: fish24TicketRoleReferences.dependencyCount(id) };
  }

  create(actorRoleId: Fish24RoleId, label: string, permissionCodes: readonly number[]): Fish24RoleMutationResult {
    if (!this.hasActiveCode(actorRoleId, 1010)) return { ok: false, error: 'forbidden' };
    const normalized = label.trim();
    const validation = this.validate(normalized, permissionCodes);
    if (validation) return { ok: false, error: validation };
    const id = `custom-${this.nextCustomId++}`;
    const role: Fish24StoredRoleDefinition = { id, legacyRoleId: null, label: normalized, meaning: 'نقش سفارشی داخلی (نمایش frontend؛ شناسه تولیدی باید توسط backend سازگار با Legacy تخصیص یابد).', kind: 'internal', isSystem: false, isRemoved: false, permissionCodes: [...new Set(permissionCodes)] as Fish24PermissionCode[] };
    this.roleState.update(items => [...items, role]);
    return { ok: true, roleId: id };
  }

  update(actorRoleId: Fish24RoleId, id: Fish24RoleId, label: string, permissionCodes: readonly number[]): Fish24RoleMutationResult {
    if (!this.hasActiveCode(actorRoleId, 1010)) return { ok: false, error: 'forbidden' };
    const role = this.role(id);
    if (!role) return { ok: false, error: 'not-found' };
    if (this.isProtectedOwnershipRole(id)) return { ok: false, error: 'system-role' };
    const normalized = label.trim();
    const validation = this.validate(normalized, permissionCodes, id);
    if (validation) return { ok: false, error: validation };
    if (role.permissionCodes.includes(1010) && !permissionCodes.includes(1010) && this.activeRoleAdminAccountCountExcludingRole(id) === 0) return { ok: false, error: 'last-role-admin' };
    this.roleState.update(items => items.map(item => item.id === id ? { ...item, label: normalized, permissionCodes: [...new Set(permissionCodes)] as Fish24PermissionCode[] } : item));
    return { ok: true };
  }

  setActive(actorRoleId: Fish24RoleId, id: Fish24RoleId, isActive: boolean): Fish24RoleMutationResult {
    if (!this.hasActiveCode(actorRoleId, 1010)) return { ok: false, error: 'forbidden' };
    const role = this.role(id);
    if (!role) return { ok: false, error: 'not-found' };
    if (this.isProtectedOwnershipRole(id)) return { ok: false, error: 'system-role' };
    if (!isActive && role.permissionCodes.includes(1010) && this.activeRoleAdminAccountCountExcludingRole(id) === 0) return { ok: false, error: 'last-role-admin' };
    this.roleState.update(items => items.map(item => item.id === id ? { ...item, isRemoved: !isActive } : item));
    return { ok: true };
  }

  remove(actorRoleId: Fish24RoleId, id: Fish24RoleId): Fish24RoleMutationResult {
    if (!this.hasActiveCode(actorRoleId, 1010)) return { ok: false, error: 'forbidden' };
    const role = this.role(id);
    if (!role) return { ok: false, error: 'not-found' };
    if (this.isProtectedOwnershipRole(id)) return { ok: false, error: 'system-role' };
    const dependency = this.dependencies(id);
    if (dependency.accountCount || dependency.ticketCount) return { ok: false, error: 'has-dependencies' };
    if (role.permissionCodes.includes(1010) && this.activeRoleAdminAccountCountExcludingRole(id) === 0) return { ok: false, error: 'last-role-admin' };
    this.roleState.update(items => items.map(item => item.id === id ? { ...item, isRemoved: true } : item));
    return { ok: true };
  }

  assignStaffRole(actorRoleId: Fish24RoleId, staffId: number, roleId: Fish24RoleId): Fish24RoleMutationResult {
    if (!this.hasActiveCode(actorRoleId, 1009) || !this.hasActiveCode(actorRoleId, 1010)) return { ok: false, error: 'forbidden' };
    const role = this.role(roleId);
    if (!role) return { ok: false, error: 'not-found' };
    if (role.kind !== 'internal' || !role.isActive || role.isRemoved) return { ok: false, error: 'system-role' };
    const staff = this.staffState().find(item => item.id === staffId);
    if (!staff) return { ok: false, error: 'not-found' };
    if (staff.isActive && this.hasCode(staff.roleId, 1010) && !this.hasCode(roleId, 1010) && this.activeRoleAdminAccountCountExcludingStaff(staffId) === 0) return { ok: false, error: 'last-role-admin' };
    this.staffState.update(items => items.map(item => item.id === staffId ? { ...item, roleId } : item));
    return { ok: true };
  }

  setStaffActive(actorRoleId: Fish24RoleId, staffId: number, isActive: boolean): Fish24RoleMutationResult {
    if (!this.hasActiveCode(actorRoleId, 1009)) return { ok: false, error: 'forbidden' };
    const staff = this.staffState().find(item => item.id === staffId);
    if (!staff) return { ok: false, error: 'not-found' };
    if (!isActive && staff.isActive && this.hasCode(staff.roleId, 1010) && this.activeRoleAdminAccountCountExcludingStaff(staffId) === 0) return { ok: false, error: 'last-role-admin' };
    this.staffState.update(items => items.map(item => item.id === staffId ? { ...item, isActive } : item));
    return { ok: true };
  }

  private validate(label: string, permissionCodes: readonly number[], editing?: Fish24RoleId): Fish24RoleMutationError | null {
    if (!label || label.length > 50) return 'invalid-name';
    if (this.roleState().some(role => role.id !== editing && role.label.trim().toLocaleLowerCase('fa-IR') === label.toLocaleLowerCase('fa-IR'))) return 'duplicate-name';
    if (permissionCodes.some(code => !FISH24_PERMISSION_CODES.includes(code as Fish24PermissionCode))) return 'invalid-permission';
    return null;
  }

  private hasActiveCode(roleId: Fish24RoleId, code: Fish24PermissionCode): boolean {
    const role = this.role(roleId);
    return !!role && role.isActive && !role.isRemoved && role.permissionCodes.includes(code);
  }

  private toRoleDefinition(role: Fish24StoredRoleDefinition): Fish24RoleDefinition {
    return { ...role, isActive: !role.isRemoved };
  }

  private activeRoleAdminAccountCountExcludingRole(roleId: Fish24RoleId): number {
    return this.staffState().filter(staff => staff.roleId !== roleId && staff.isActive && this.canLogin(staff) && this.hasCode(staff.roleId, 1010)).length;
  }
  private activeRoleAdminAccountCountExcludingStaff(staffId: number): number {
    return this.staffState().filter(staff => staff.id !== staffId && staff.isActive && this.canLogin(staff) && this.hasCode(staff.roleId, 1010)).length;
  }
}
