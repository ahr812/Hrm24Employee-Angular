import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../../../core/auth/auth.service';
import { accountCsrf } from '../../internal/accounts/account-editor.model';
import { EmployerTicketViewComponent } from './employer-ticket-view.component';

const route = '/fish24/employer/tickets/';
const api = '/api/employer/tickets/';
const ticket = {
  id: 1, subject: 'سند الف', status: 'جواب داده شده', updatedAt: '1403/12/30 12:34',
  messages: [{ id: 10, senderSide: 'other', text: '<b>پاسخ</b>', attachments: [
    { id: '9007199254740993', name: 'test.txt', mediaType: 'text/plain', size: 2 },
    { id: null, name: 'ticket-1-message-10.bin', mediaType: 'application/octet-stream', size: 1 }
  ] }]
};

describe('Employer ticket history', () => {
  const version = 'a'.repeat(64);
  const updated = 'b'.repeat(64);
  const active = {...ticket, version, commandsEnabled: true, fromEmployee: true, fileExtensions: ['pdf', 'png']};
  let http: HttpTestingController;
  const session = signal({account_id: 10, role_id: 2, permissions: []});

  beforeEach(() => {
    session.set({account_id: 10, role_id: 2, permissions: []});
    TestBed.configureTestingModule({providers: [
      provideHttpClient(), provideHttpClientTesting(),
      {provide: AuthService, useValue: {serverSession: session}},
      provideRouter([{path: 'fish24/employer/tickets/:id', component: EmployerTicketViewComponent}])
    ]});
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses the owner route, shows literal text and excludes writes and referral history', async () => {
    const harness = await RouterTestingHarness.create(route + '1');
    const page = harness.routeNativeElement!;
    expect(page.querySelector('app-content-skeleton')).not.toBeNull();
    http.expectOne(api + '1').flush({...ticket, referrals: [{name: 'private'}]});
    harness.detectChanges();
    expect(page.textContent).toContain('<b>پاسخ</b>');
    expect(page.querySelector('b, form, input, textarea')).toBeNull();
    expect(page.textContent).not.toContain('private');
    expect(page.querySelector('header button:enabled')).toBeNull();
    expect(page.querySelectorAll('.attachment').length).toBe(2);
  });

  it('checks size and media type, and cancels a download during navigation', async () => {
    const harness = await RouterTestingHarness.create(route + '1');
    http.expectOne(api + '1').flush(ticket);
    harness.detectChanges();
    const page = harness.routeNativeElement!;
    const file = page.querySelector<HTMLButtonElement>('.attachment')!;
    const createUrl = spyOn(URL, 'createObjectURL').and.returnValue('blob:mock');
    spyOn(URL, 'revokeObjectURL');
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    file.click();
    http.expectOne(api + '1/messages/10/attachments/9007199254740993')
      .flush(new Blob(['x'], {type: 'application/octet-stream'}));
    harness.detectChanges();
    expect(page.querySelector('[role=alert]')).not.toBeNull();
    expect(createUrl).not.toHaveBeenCalled();
    file.click();
    http.expectOne(api + '1/messages/10/attachments/9007199254740993')
      .flush(new Blob(['ok'], {type: 'application/octet-stream'}));
    expect(click).toHaveBeenCalledTimes(1);
    page.querySelectorAll<HTMLButtonElement>('.attachment')[1].click();
    const request = http.expectOne(api + '1/messages/10/attachment');
    await harness.navigateByUrl(route + '2');
    expect(request.cancelled).toBeTrue();
    http.expectOne(api + '2').flush({}, {status: 404, statusText: 'Not found'});
    harness.detectChanges();
    expect(page.querySelector('article')).toBeNull();
  });

  it('rejects invalid IDs, mismatched data and non-employer access', async () => {
    const harness = await RouterTestingHarness.create(route + '01');
    http.expectNone(api + '01');
    await harness.navigateByUrl(route + '2');
    http.expectOne(api + '2').flush(ticket);
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('article')).toBeNull();
    session.set({account_id: 10, role_id: 3, permissions: []});
    await harness.navigateByUrl(route + '1');
    http.expectNone(api + '1');
  });

  async function open(data = active, suffix = '') {
    const harness = await RouterTestingHarness.create(route + '1' + suffix);
    http.expectOne(api + '1').flush(data);
    harness.detectChanges();
    return {harness, page: harness.routeNativeElement!, component: harness.routeDebugElement!.componentInstance as EmployerTicketViewComponent};
  }

  function refresh(version: string, status: string) {
    http.expectOne(api + 'answered-count').flush({answeredCount: status === 'جواب داده شده' ? 1 : 0});
    http.expectOne(api + '1').flush({...active, version, status});
  }

  it('wraps long unbroken titles and profile fields inside narrow cards and shows the file limit once', async () => {
    const value = 'E11-' + 'abcdef12'.repeat(7);
    const longTicket = {...active, subject: value, employerName: value, workshopName: value};
    const {page, harness} = await open(longTicket);
    for (const width of [382, 760]) {
      page.style.cssText = 'display:block;width:' + width + 'px;direction:rtl';
      harness.detectChanges();
      for (const item of Array.from(page.querySelectorAll<HTMLElement>('header h1, aside dd'))) {
        const card = item.closest('.card')!.getBoundingClientRect();
        const rect = item.getBoundingClientRect();
        expect(rect.left).toBeGreaterThanOrEqual(card.left);
        expect(rect.right).toBeLessThanOrEqual(card.right);
        expect(item.scrollWidth).toBeLessThanOrEqual(item.clientWidth + 1);
      }
    }
    const picker = page.querySelector('app-ticket-attachment-picker')!;
    expect(picker.textContent!.match(/حداکثر ۵ فایل/g)?.length).toBe(1);
    expect(picker.textContent).toContain('.pdf');
  });

  it('sends one multipart reply with five attachments, version, CSRF and a replay-safe key', async () => {
    const {harness, page, component} = await open();
    const files = Array.from({length: 5}, (_, i) => new File(['x'], i + '.pdf'));
    component.selectFiles(files);
    component.selectFiles([files[0]]);
    expect(component.files().length).toBe(5);
    expect(component.fileError()).toContain('۵');
    component.selectFiles([new File(['x'], 'bad.exe')]);
    component.remove(4);
    component.selectFiles([files[4]]);
    component.draft = ' پاسخ ';
    harness.detectChanges();
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    component.reply();
    const first = http.expectOne(api + '1/replies');
    expect(first.request.method).toBe('POST');
    expect(first.request.headers.get('If-Match')).toBe('"' + version + '"');
    expect(first.request.headers.get('X-CSRF-Token')).toBe(accountCsrf()['X-CSRF-Token']);
    const key = first.request.headers.get('Idempotency-Key');
    expect(key).toMatch(/^[a-f0-9-]{36}$/);
    expect(first.request.body.get('message')).toBe('پاسخ');
    expect(first.request.body.getAll('files')).toEqual(files);
    first.flush({}, {status: 503, statusText: 'Unavailable'});
    harness.detectChanges();
    await harness.fixture.whenStable();
    expect(page.querySelector<HTMLTextAreaElement>('textarea')!.disabled).toBeTrue();
    component.retry();
    const replay = http.expectOne(api + '1/replies');
    expect(replay.request.headers.get('Idempotency-Key')).toBe(key);
    expect(replay.request.body).toBe(first.request.body);
    replay.flush({id: 1, version: updated, state: 1, messageId: 20});
    refresh(updated, 'جواب داده شده');
    expect(component.draft).toBe('');
    expect(component.files()).toEqual([]);
  });

  it('keeps the system reply draft on stale version and requires fresh data before retry', async () => {
    const {component, harness} = await open({...active, fromEmployee: false});
    component.draft = 'پیام';
    component.reply();
    http.expectOne(api + '1/replies').flush({}, {status: 412, statusText: 'Stale'});
    http.expectOne(api + 'answered-count').flush({answeredCount: 0});
    component.reply();
    http.expectNone(api + '1/replies');
    expect(component.draft).toBe('پیام');
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('[role=alert]')!.textContent).toContain('تغییر');
    component.load();
    http.expectOne(api + '1').flush({...active, fromEmployee: false, version: updated});
    component.reply();
    const next = http.expectOne(api + '1/replies');
    expect(next.request.headers.get('If-Match')).toBe('"' + updated + '"');
    next.flush({id: 1, version, state: 3, messageId: 21});
    refresh(version, 'نیاز به بررسی');
    expect(component.draft).toBe('');
  });

  it('opens confirmation from the list, cancels without mutation, closes and reopens with a fresh version', async () => {
    const {harness, page, component} = await open(active, '?close=1');
    const dialog = page.querySelector('dialog')!;
    expect(dialog.open).toBeTrue();
    dialog.querySelector<HTMLButtonElement>('.secondary')!.click();
    http.expectNone(api + '1/status');
    page.querySelector<HTMLButtonElement>('header button')!.click();
    dialog.querySelector<HTMLButtonElement>('.danger')!.click();
    const close = http.expectOne(api + '1/status');
    expect(close.request.method).toBe('PATCH');
    expect(close.request.body).toEqual({closed: true});
    close.flush({id: 1, version: updated, state: 2, messageId: null});
    refresh(updated, 'بسته شده');
    harness.detectChanges();
    expect(page.querySelector('form')).toBeNull();
    component.reply();
    http.expectNone(api + '1/replies');
    page.querySelector<HTMLButtonElement>('header button')!.click();
    const reopen = http.expectOne(api + '1/status');
    expect(reopen.request.body).toEqual({closed: false});
    expect(reopen.request.headers.get('If-Match')).toBe('"' + updated + '"');
    reopen.flush({id: 1, version, state: 3, messageId: null});
    refresh(version, 'نیاز به بررسی');
    harness.detectChanges();
    expect(page.querySelector('form')).not.toBeNull();
  });

  it('locks uncertain receipts and prevents submission after a change of owner', async () => {
    const {component, harness} = await open();
    component.draft = 'پیام';
    component.reply();
    http.expectOne(api + '1/replies').flush({id: 2, version: updated, state: 1, messageId: 21});
    expect(component.uncertain()).toBeTrue();
    session.set({account_id: 11, role_id: 2, permissions: []});
    component.retry();
    component.reply();
    http.expectNone(api + '1/replies');
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('article, form')).toBeNull();
  });

  it('removes private content and blocks retry after a forbidden command', async () => {
    const {component, harness} = await open();
    component.draft = 'پیام';
    component.reply();
    http.expectOne(api + '1/replies').flush({}, {status: 403, statusText: 'Forbidden'});
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('article, form')).toBeNull();
    expect(component.draft).toBe('');
  });
});
