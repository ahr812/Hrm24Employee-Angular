import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { AuthService, ServerSession } from '../../../../core/auth/auth.service';
import { EmployerTicketCountService } from '../../../../core/fish24/tickets/employer-ticket-count.service';
import { EmployerTicketsComponent } from './employer-tickets.component';

const url = '/api/employer/tickets';
const owner = { account_id: 10, role_id: 2, permissions: [] };
const row = { id: 401, subject: 'سند الف', origin: 'employeeToEmployer', status: 'جواب داده شده',
  updatedAt: '1403/12/30 12:34', employeeName: 'کارمند', employeeMobile: '09000000003' };
const result = { items: [row], total: 401, answeredCount: 2, page: 1, pageSize: 200 };

describe('Employer tickets', () => {
  let http: HttpTestingController;
  let session: ReturnType<typeof signal<ServerSession | null>>;
  let badge: EmployerTicketCountService;

  beforeEach(() => {
    session = signal<ServerSession | null>(owner);
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      { provide: AuthService, useValue: { serverSession: session } }
    ] });
    badge = TestBed.inject(EmployerTicketCountService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses the owner list and its unfiltered badge, never preview actions', fakeAsync(() => {
    const fixture = TestBed.createComponent(EmployerTicketsComponent);
    fixture.detectChanges();
    const ui: HTMLElement = fixture.nativeElement;
    expect(ui.querySelector('app-content-skeleton')).not.toBeNull();
    http.expectOne(url + '?page=1').flush(result);
    fixture.detectChanges();
    expect(badge.count()).toBe(2);
    expect(ui.querySelector('#employer-ticket-list-title app-list-total')?.textContent).toContain('۴۰۱');
    expect(ui.querySelector('tbody')?.textContent).toContain(row.employeeMobile);
    expect(ui.querySelector('article')?.textContent).toContain(row.updatedAt);
    for (const selector of ['tbody', 'article']) {
      const links = ui.querySelectorAll<HTMLAnchorElement>(selector + ' a');
      expect(Array.from(links, link => link.getAttribute('href'))).toEqual([
        '/fish24/employer/tickets/401', '/fish24/employer/tickets/401?close=1'
      ]);
    }
    const next = ui.querySelector('nav button:last-child') as HTMLButtonElement;
    next.click();
    http.expectOne(url + '?page=2').flush({...result, page: 2});
    fixture.detectChanges();
    const select = ui.querySelector('select')!;
    select.value = 'بسته شده';
    select.dispatchEvent(new Event('change'));
    const filtered = http.expectOne(url + '?page=1&status=2');
    const input = ui.querySelector('input')!;
    input.value = ' الف ';
    input.dispatchEvent(new Event('input'));
    expect(filtered.cancelled).toBeTrue();
    tick(250);
    http.expectOne(r => r.params.get('page') === '1' && r.params.get('status') === '2'
      && r.params.get('title') === 'الف').flush({...result, items: [], total: 0});
    fixture.detectChanges();
    expect(ui.textContent).toContain('پیدا نشد');
    expect(ui.querySelector('#employer-ticket-list-title app-list-total')?.textContent).toContain('۰');
    expect(badge.count()).toBe(2);
    fixture.componentInstance.showAll();
    http.expectOne(url + '?page=1').flush(result);
  }));

  it('clears rows and badge on failure, retries and discards a previous account', () => {
    const fixture = TestBed.createComponent(EmployerTicketsComponent);
    fixture.detectChanges();
    http.expectOne(url + '?page=1').flush(result);
    fixture.componentInstance.load(2);
    http.expectOne(url + '?page=2').flush({}, {status: 503, statusText: 'Unavailable'});
    fixture.detectChanges();
    expect(fixture.componentInstance.tickets()).toEqual([]);
    expect(badge.count()).toBeNull();
    expect(fixture.nativeElement.querySelector('[role=alert]')).not.toBeNull();
    fixture.nativeElement.querySelector('[role=alert] + button').click();
    const old = http.expectOne(url + '?page=2');
    session.set({...owner, account_id: 11});
    fixture.detectChanges();
    expect(old.cancelled).toBeTrue();
    http.expectOne(url + '?page=1').flush({...result, items: [], total: 0, answeredCount: 0});
    expect(badge.count()).toBe(0);
    session.set({...owner, role_id: 3});
    fixture.detectChanges();
    expect(badge.count()).toBeNull();
    http.expectNone(url);
  });

  it('refreshes only for employer sessions and hides unknown counts', () => {
    badge.refresh();
    http.expectOne(url + '/answered-count').flush({answeredCount: 2});
    expect(badge.count()).toBe(2);
    badge.refresh();
    http.expectOne(url + '/answered-count').flush({}, {status: 403, statusText: 'Denied'});
    expect(badge.count()).toBeNull();
    badge.refresh();
    http.expectOne(url + '/answered-count').flush({answeredCount: 0});
    expect(badge.count()).toBe(0);
    session.set({...owner, role_id: 5});
    expect(badge.count()).toBeNull();
    badge.refresh();
    http.expectNone(url + '/answered-count');
  });
})
