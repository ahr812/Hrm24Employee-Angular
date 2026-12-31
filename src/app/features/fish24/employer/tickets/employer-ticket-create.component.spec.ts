import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../../../core/auth/auth.service';
import { EmployerTicketCreateComponent } from './employer-ticket-create.component';

@Component({template: '', standalone: true})
class ExistingTicket {}

describe('Employer document ticket context', () => {
  const route = '/fish24/employer/documents/';
  const api = '/api/employer/documents/';
  const session = signal({account_id: 1, role_id: 2, permissions: []});
  const data = {id: 1, title: 'سند الف', companyName: 'کارگاه الف', existingTicketId: null,
    recipients: [{id: 1, name: 'مدیریت'}, {id: 5, name: 'پشتیبانی'}], fileExtensions: ['pdf']};
  let http: HttpTestingController;

  beforeEach(() => {
    session.set({account_id: 1, role_id: 2, permissions: []});
    TestBed.configureTestingModule({providers: [
      provideHttpClient(), provideHttpClientTesting(),
      {provide: AuthService, useValue: {serverSession: session}},
      provideRouter([
        {path: 'fish24/employer/documents/:id/ticket', component: EmployerTicketCreateComponent},
        {path: 'fish24/employer/tickets/:id', component: ExistingTicket}
      ])
    ]});
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses the server document and recipient choices, with no preview submission', async () => {
    const harness = await RouterTestingHarness.create(route + '1/ticket');
    http.expectOne(api + '1/ticket').flush(data);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('#ticket-create-subject')!.textContent).toContain(data.title);
    expect(page.querySelector('#ticket-create-workplace')!.textContent).toContain(data.companyName);
    expect(page.querySelectorAll('option').length).toBe(3);
    expect(page.querySelector('button[type=submit]:enabled, textarea:enabled, select:enabled, input:enabled')).toBeNull();
    http.expectNone(req => req.method !== 'GET');
  });

  it('reuses the request identity on uncertain submission and redirects on receipt', async () => {
    const harness = await RouterTestingHarness.create(route + '1/ticket');
    const version = 'a'.repeat(64);
    http.expectOne(api + '1/ticket').flush({...data, creationEnabled: true, version});
    harness.detectChanges();
    await harness.fixture.whenStable();
    const screen = harness.routeDebugElement!.componentInstance as EmployerTicketCreateComponent;
    screen.department = '5';
    screen.draft = 'درخواست آزمایشی';
    screen.selectFiles(Array.from({length: 5}, (_, i) => new File(['test'], i + '.pdf')));
    screen.selectFiles([new File(['extra'], 'extra.pdf')]);
    expect(screen.files().length).toBe(5);
    expect(screen.fileError()).toContain('۵');
    screen.remove(4);
    screen.submit();
    screen.submit();
    const first = http.expectOne(api + '1/ticket');
    expect(first.request.headers.get('If-Match')).toBe('"' + version + '"');
    expect(first.request.body.get('roleId')).toBe('5');
    expect(first.request.body.getAll('files').length).toBe(4);
    first.flush({}, {status: 503, statusText: 'Unavailable'});
    expect(screen.retryPending()).toBeTrue();
    screen.submit();
    const retry = http.expectOne(api + '1/ticket');
    expect(retry.request.headers.get('Idempotency-Key')).toBe(first.request.headers.get('Idempotency-Key'));
    expect(retry.request.body).toBe(first.request.body);
    retry.flush({id: 25, created: true, messageId: 30});
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/fish24/employer/tickets/25');
  });

  it('wraps file extensions and long file names at narrow widths', async () => {
    const harness = await RouterTestingHarness.create(route + '1/ticket');
    http.expectOne(api + '1/ticket').flush({...data, creationEnabled:true, version:'a'.repeat(64),
      fileExtensions:['jpg','jpeg','png','gif','webp','pdf','zip','docx','xlsx']});
    harness.detectChanges();
    await harness.fixture.whenStable();
    const screen = harness.routeDebugElement!.componentInstance as EmployerTicketCreateComponent;
    screen.selectFiles([new File(['x'], 'a'.repeat(130)+'.png')]);
    harness.detectChanges();
    const page = harness.routeNativeElement! as HTMLElement;
    page.style.display='block';
    for (const width of [390,768,1440]) {
      page.style.width=width+'px';
      const hint=page.querySelector('app-ticket-attachment-picker p') as HTMLElement;
      const filename=page.querySelector('app-ticket-attachment-picker li .font-bold') as HTMLElement;
      expect(hint.scrollWidth).toBeLessThanOrEqual(hint.clientWidth+1);
      expect(filename.scrollWidth).toBeLessThanOrEqual(filename.clientWidth+1);
    }
  });

  it('redirects an existing owned ticket to its real details', async () => {
    const harness = await RouterTestingHarness.create(route + '1/ticket');
    http.expectOne(api + '1/ticket').flush({...data, existingTicketId: 25, recipients: []});
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/fish24/employer/tickets/25');
  });

  it('cancels outdated reads and clears details on authorization failure', async () => {
    const harness = await RouterTestingHarness.create(route + '1/ticket');
    const old = http.expectOne(api + '1/ticket');
    await harness.navigateByUrl(route + '2/ticket');
    expect(old.cancelled).toBeTrue();
    http.expectOne(api + '2/ticket').flush({}, {status: 404, statusText: 'Not found'});
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('form')).toBeNull();
    session.set({account_id: 2, role_id: 3, permissions: []});
    await harness.navigateByUrl(route + '1/ticket');
    http.expectNone(api + '1/ticket');
  });
});
