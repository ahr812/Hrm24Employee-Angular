import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService, ServerSession } from '../../../../core/auth/auth.service';
import { authGuard } from '../../../../core/auth/auth.guard';
import { InternalDashboardComponent } from './internal-dashboard.component';

@Component({standalone: true, template: ''})
class Destination {}

describe('Internal dashboard session access', () => {
  let http: HttpTestingController;
  const session: ServerSession = {
    account_id: 1, role_id: 20, permissions: [1004],
    profile: {full_name: null, email: null, mobile: '', role_name: 'نقش سفارشی'}
  };

  beforeEach(() => {
    TestBed.configureTestingModule({providers: [
      provideHttpClient(), provideHttpClientTesting(),
      provideRouter([
        {path: 'dashboard', component: InternalDashboardComponent, canActivate: [authGuard]},
        {path: 'fish24/employer/dashboard', component: Destination},
        {path: 'fish24/my/documents', component: Destination},
        {path: 'login', component: Destination}
      ])
    ]});
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  async function visit(data: ServerSession | null) {
    const harness = await RouterTestingHarness.create();
    const navigation = harness.navigateByUrl('/dashboard');
    await new Promise(resolve => setTimeout(resolve, 0));
    const request = http.expectOne('/api/auth/session');
    if (data) request.flush(data);
    else request.flush(null, {status: 401, statusText: 'Unauthorized'});
    await navigation;
    harness.detectChanges();
    return harness;
  }

  it('uses the server label and shows only general reports for a custom role with 1004', async () => {
    const harness = await visit(session);
    const page = harness.routeNativeElement!;
    expect(page.textContent).toContain('نقش سفارشی');
    expect(page.querySelectorAll('h3').length).toBe(1);
    expect(page.querySelector('h3')?.textContent).toBe('گزارشات عمومی');
    expect(page.querySelectorAll('article').length).toBe(4);
    expect(page.querySelector('a')).toBeNull();
  });

  it('counts each granted area once and retains the original financial grouping', async () => {
    const harness = await visit({...session, role_id: 4, permissions: [1001, 1002, 1005, 1006, 1025, 1007, 1008, 1022, 1008]});
    const page = harness.routeNativeElement!;
    expect(page.querySelectorAll('h3').length).toBe(4);
    expect(Array.from(page.querySelectorAll('section:first-of-type article p[dir=ltr]'), item => item.textContent))
      .toEqual(['۴', '۲', '۱', '۲']);
  });

  it('updates the displayed areas after session refresh and does not invent a missing name', async () => {
    const harness = await visit(session);
    const refresh = TestBed.inject(AuthService).refresh();
    http.expectOne('/api/auth/session').flush({...session, role_id: 5, permissions: [], profile: undefined});
    await refresh;
    harness.detectChanges();
    const page = harness.routeNativeElement!;
    expect(page.querySelectorAll('h3').length).toBe(0);
    expect(page.textContent).toContain('نام نقش در دسترس نیست');
    expect(page.textContent).toContain('هیچ حوزه‌ای');
    expect(page.textContent).not.toContain('نقش سفارشی');
    expect(page.querySelectorAll('article').length).toBe(3);
  });

  it('retains the internal role range and hides data for an unrecognized role', async () => {
    const harness = await visit({...session, role_id: 200});
    expect(harness.routeNativeElement!.querySelectorAll('article').length).toBe(0);
    expect(harness.routeNativeElement!.textContent).not.toContain('نقش سفارشی');
  });

  for (const [role, destination] of [[2, '/fish24/employer/dashboard'], [3, '/fish24/my/documents']] as const) {
    it('redirects external role ' + role + ' even if it has report codes', async () => {
      await visit({...session, role_id: role});
      expect(TestBed.inject(Router).url).toBe(destination);
    });
  }

  it('redirects expired sessions to login', async () => {
    await visit(null);
    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
