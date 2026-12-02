import { TestBed } from '@angular/core/testing';
import { Fish24PermissionService } from '../permissions/fish24-permission.service';
import { FISH24_PERMISSION_CATALOG } from '../permissions/fish24-permission-catalog';
import { Fish24TicketPreviewService } from '../tickets/fish24-ticket-preview.service';
import { Fish24RoleStore } from './fish24-role.store';

describe('Fish24 dynamic role contract', () => {
  let store: Fish24RoleStore;
  let permissions: Fish24PermissionService;

  beforeEach(() => {
    TestBed.resetTestingModule();
    store = TestBed.inject(Fish24RoleStore);
    permissions = TestBed.inject(Fish24PermissionService);
  });

  it('contains exactly 29 unique authoritative codes', () => {
    expect(FISH24_PERMISSION_CATALOG.length).toBe(29);
    expect(new Set(FISH24_PERMISSION_CATALOG.map(item => item.code)).size).toBe(29);
  });

  it('models 1029 once for both official-invoice operations', () => {
    const entries = FISH24_PERMISSION_CATALOG.filter(item => item.code === 1029);
    expect(entries.length).toBe(1);
    expect(entries[0].label).toContain('صدور و فهرست');
  });

  it('creates a custom internal role with an opaque stable key', () => {
    const result = store.create('super-admin', 'نقش آزمایشی', [1004, 1008]);
    expect(result.ok).toBeTrue();
    expect(result.roleId).toMatch(/^custom-/);
    expect(store.role(result.roleId!)?.permissionCodes).toEqual([1004, 1008]);
  });

  it('rejects duplicate names and unknown codes', () => {
    expect(store.create('super-admin', 'بازرس گزارش‌ها', [1004]).error).toBe('duplicate-name');
    expect(store.create('super-admin', 'نام سالم', [9999]).error).toBe('invalid-permission');
  });

  it('deduplicates duplicate incoming permission codes', () => {
    const result = store.create('super-admin', 'ورودی تکراری', [1004, 1004, 1029, 1029]);
    expect(store.permissionCodes(result.roleId!)).toEqual([1004, 1029]);
  });

  it('rejects direct role-management and staff commands from unauthorized roles', () => {
    expect(store.create('support-expert', 'دور زدن رابط', [1010]).error).toBe('forbidden');
    expect(store.update('custom-auditor', 'custom-auditor', 'تغییر غیرمجاز', [1010]).error).toBe('forbidden');
    expect(store.assignStaffRole('custom-auditor', 2004, 'support-expert').error).toBe('forbidden');
  });

  it('updates a custom role and replaces its permission set', () => {
    expect(store.update('super-admin', 'custom-auditor', 'بازرس محدود', [1003]).ok).toBeTrue();
    expect(store.permissionCodes('custom-auditor')).toEqual([1003]);
  });

  it('protects ownership roles while allowing authorized internal-role edits', () => {
    expect(store.update('super-admin', 'employer', 'تغییر', [1001]).error).toBe('system-role');
    expect(store.setActive('super-admin', 'employee', false).error).toBe('system-role');
    expect(store.update('super-admin', 'sales-expert', 'Sales updated', [1008]).ok).toBeTrue();
  });

  it('keeps employer and employee outside internal assignment choices', () => {
    const ids = store.activeAssignableInternalRoles().map(role => role.id);
    expect(ids).not.toContain('employer');
    expect(ids).not.toContain('employee');
  });

  it('allows reversible deactivation without toggling account activity', () => {
    const before = store.staff().find(item => item.roleId === 'custom-auditor')!.isActive;
    expect(store.setActive('super-admin', 'custom-auditor', false).ok).toBeTrue();
    expect(store.role('custom-auditor')?.isRemoved).toBeTrue();
    expect(store.role('custom-auditor')?.isActive).toBeFalse();
    expect(store.staff().find(item => item.roleId === 'custom-auditor')!.isActive).toBe(before);
    expect(store.setActive('super-admin', 'custom-auditor', true).ok).toBeTrue();
    expect(store.role('custom-auditor')?.isRemoved).toBeFalse();
    expect(store.role('custom-auditor')?.isActive).toBeTrue();
  });

  it('blocks login when either account or assigned role is inactive', () => {
    const activeCustomStaff = store.staff().find(item => item.roleId === 'custom-auditor')!;
    expect(store.canLogin(activeCustomStaff)).toBeTrue();
    store.setActive('super-admin', 'custom-auditor', false);
    expect(store.canLogin(activeCustomStaff)).toBeFalse();
    const inactiveAccount = store.staff().find(item => item.roleId === 'sales-expert')!;
    expect(store.canLogin(inactiveAccount)).toBeFalse();
  });

  it('blocks assignment to inactive and ownership roles', () => {
    expect(store.assignStaffRole('super-admin', 2004, 'custom-archive').ok).toBeFalse();
    expect(store.assignStaffRole('super-admin', 2004, 'employer').ok).toBeFalse();
  });

  it('assigns exactly one active internal role to a staff account', () => {
    expect(store.assignStaffRole('super-admin', 2004, 'support-expert').ok).toBeTrue();
    expect(store.staff().find(item => item.id === 2004)?.roleId).toBe('support-expert');
  });

  it('prevents removing a role referenced by accounts or tickets', () => {
    TestBed.inject(Fish24TicketPreviewService);
    expect(store.dependencies('custom-archive')).toEqual({ accountCount: 1, ticketCount: 1 });
    expect(store.remove('super-admin', 'custom-archive').error).toBe('has-dependencies');
  });

  it('removes a custom role only when it has no dependencies', () => {
    const created = store.create('super-admin', 'بدون وابستگی', []);
    expect(store.remove('super-admin', created.roleId!).ok).toBeTrue();
    expect(store.role(created.roleId!)?.isRemoved).toBeTrue();
    expect(store.setActive('super-admin', created.roleId!, true).ok).toBeTrue();
    expect(store.role(created.roleId!)?.id).toBe(created.roleId!);
  });

  it('preserves inactive historical role labels and dependencies', () => {
    expect(store.roleLabel('custom-archive')).toBe('پاسخ‌گوی بایگانی');
    expect(store.role('custom-archive')?.isActive).toBeFalse();
    TestBed.inject(Fish24TicketPreviewService);
    expect(store.dependencies('custom-archive').ticketCount).toBe(1);
  });

  it('prevents deactivating the last active role-administrator account', () => {
    expect(store.setStaffActive('super-admin', 2001, false).error).toBe('last-role-admin');
  });

  it('prevents assigning the last active role administrator to a non-admin role', () => {
    expect(store.assignStaffRole('super-admin', 2001, 'support-expert').error).toBe('last-role-admin');
  });

  it('denies implicit string capabilities to new custom roles', () => {
    expect(permissions.getEffectivePermissions('custom-auditor')).toEqual([]);
    expect(permissions.hasCode('custom-auditor', 1004)).toBeTrue();
    expect(permissions.hasCode('custom-auditor', 1001)).toBeFalse();
  });

  it('offers only active ticket-capable internal roles for new referrals', () => {
    const tickets = TestBed.inject(Fish24TicketPreviewService);
    const ids = tickets.activeReferralRoles().map(role => role.id);
    expect(ids).toContain('support-expert');
    expect(ids).not.toContain('custom-archive');
    expect(tickets.roleReferrals().some(item => item.roleId === 'custom-archive')).toBeTrue();
  });
});
