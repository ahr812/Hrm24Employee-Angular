import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, UrlTree } from '@angular/router';
import { AuthService } from '../../auth/auth.service';
import { Fish24RolePreviewService } from '../dev/fish24-role-preview.service';
import { Fish24PermissionService } from './fish24-permission.service';
import { internalStaffGuard, roleManagementGuard, staffManagementGuard } from './permission-code.guard';

describe('Staff and role management', () => {
  for (const role_id of [1, 4, 5, 20, 2, 3]) {
    it('checks authenticated role ' + role_id + ' even with both generic codes', async () => {
      const session = {role_id, permissions: [1009, 1010]};
      TestBed.configureTestingModule({providers: [
        provideRouter([]),
        {provide: AuthService, useValue: {refresh: async () => true, serverSession: () => session}},
        {provide: Fish24RolePreviewService, useValue: {getPreviewRoles: () => []}}
      ]});
      const run = (guard: typeof internalStaffGuard) =>
        TestBed.runInInjectionContext(() => guard({} as never, {} as never));
      for (const guard of [internalStaffGuard, roleManagementGuard]) {
        const outcome = await run(guard);
        if (role_id === 1) expect(outcome).toBeTrue();
        else expect(TestBed.inject(Router).serializeUrl(outcome as UrlTree)).toBe('/dashboard');
      }
      expect(await run(staffManagementGuard) === true).toBe([1,4,5,20].includes(role_id));
      expect(TestBed.inject(Fish24PermissionService).hasPermission([], 'internal-user-management')).toBe(role_id === 1);
    });
  }
});
