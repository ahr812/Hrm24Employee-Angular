import { inject } from '@angular/core';
import { AuthService } from '../../auth/auth.service';
import { CanActivateFn, Router } from '@angular/router';
import { Fish24RolePreviewService } from '../dev/fish24-role-preview.service';
import { Fish24PermissionCode } from '../models/fish24-role.model';
import { Fish24PermissionService } from './fish24-permission.service';

export function permissionCodeGuard(code: Fish24PermissionCode, adminOnly = false): CanActivateFn {
  return async () => {
    const auth = inject(AuthService);
    const preview = inject(Fish24RolePreviewService);
    const permissions = inject(Fish24PermissionService);
    const router = inject(Router);
    if (!await auth.refresh()) return router.createUrlTree(['/login']);
    if (adminOnly && auth.serverSession()?.role_id !== 1) return router.createUrlTree(['/dashboard']);
    return permissions.hasCode(preview.getPreviewRoles(), code)
      ? true
      : router.createUrlTree(['/dashboard']);
  };
}

export const roleManagementGuard = permissionCodeGuard(1010, true);
export const internalStaffGuard = permissionCodeGuard(1009, true);
export const staffManagementGuard = permissionCodeGuard(1009);
export const vatSettingsGuard = permissionCodeGuard(1005);
export const sendsGuard = permissionCodeGuard(1006);
export const transactionsGuard = permissionCodeGuard(1025);
export const officialInvoicesGuard = permissionCodeGuard(1029);
export const smsHistoryGuard = permissionCodeGuard(1007);
export const ticketListGuard = permissionCodeGuard(1008);
export const contactMessagesGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!await auth.refresh()) return router.createUrlTree(['/login']);
  const session = auth.serverSession();
  return session && [1, 4, 5, 6].includes(session.role_id) && session.permissions.includes(1022)
    ? true : router.createUrlTree(['/dashboard']);
};
export const newsListGuard = permissionCodeGuard(1015);
export const newsCategoriesGuard = permissionCodeGuard(1016);
export const newsCommentsGuard = permissionCodeGuard(1017);
export const provinceGuard = permissionCodeGuard(1019);
export const countyGuard = permissionCodeGuard(1020);
export const cityGuard = permissionCodeGuard(1021);
export const generalReportsCodeGuard = permissionCodeGuard(1004);
export const userReportsCodeGuard = permissionCodeGuard(1002);
export const ticketReportsCodeGuard = permissionCodeGuard(1003);
export const financialReportsCodeGuard = permissionCodeGuard(1001);
export const pricingCodeGuard = permissionCodeGuard(1014);
export const discountCodeGuard: CanActivateFn = async route => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!await auth.refresh()) return router.createUrlTree(['/login']);
  const session = auth.serverSession();
  return session && [1, 4].includes(session.role_id) && session.permissions.includes(route.data['code'])
    ? true : router.createUrlTree(['/dashboard']);
};
export const faqCodeGuard = permissionCodeGuard(1023);
export const subscriberCodeGuard = permissionCodeGuard(1024);
export const feedAccessGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!await auth.refresh()) return router.createUrlTree(['/login']);
  const session = auth.serverSession();
  return session && [1, 4].includes(session.role_id) && session.permissions.includes(1024)
    ? true
    : router.createUrlTree(['/dashboard']);
};
