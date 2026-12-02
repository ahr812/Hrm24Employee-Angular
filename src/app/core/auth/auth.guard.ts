import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService); const router = inject(Router);
  if (!await auth.refresh()) return router.createUrlTree(['/login']);
  const role = auth.serverSession()!.role_id;
  if ((state.url.startsWith('/fish24/internal/') || state.url === '/dashboard') && [2, 3].includes(role)) return router.parseUrl(auth.home());
  if (state.url.startsWith('/fish24/employer/') && role !== 2) return router.parseUrl(auth.home());
  if (state.url.startsWith('/fish24/my/') && role !== 3) return router.parseUrl(auth.home());
  return true;
};
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService); const router = inject(Router);
  return await auth.refresh() ? router.parseUrl(auth.home()) : true;
};
