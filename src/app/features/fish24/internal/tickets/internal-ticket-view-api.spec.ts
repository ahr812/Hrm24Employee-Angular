import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { authGuard } from '../../../../core/auth/auth.guard';
import { ticketListGuard } from '../../../../core/fish24/permissions/permission-code.guard';
import { InternalTicketsComponent } from './internal-tickets.component';
import { InternalTicketViewComponent } from './internal-ticket-view.component';

describe('Internal ticket detail API', () => {
  const path = '/fish24/internal/tickets/';
  const base = '/api/internal/tickets/';
  const message = {id: 10, authorName: null, type: false, sentAtDisplay: null,
    text: '<b>متن پیام</b>', hasAttachment: false, attachmentSize: null};
  const reply = {...message, id: 21, type: true, text: 'پاسخ', authorName: 'نام ثبت‌شده',
    hasAttachment: true, attachmentSize: 4};
  const ticket = {id: 7, state: 3, status: 'نیاز به بررسی', subject: null, senderName: null,
    senderMobile: '09120000000', companyName: null, companyAmbiguous: true, workshopName: null,
    recipientName: 'نقش قدیمی', recipientRemoved: true, createdAtDisplay: '1403/01/01 12:34',
    updatedAtDisplay: null, messages: [message, reply]};
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    TestBed.configureTestingModule({providers: [
      provideHttpClient(), provideHttpClientTesting(),
      provideRouter([
        {path: 'fish24/internal/tickets/:id', component: InternalTicketViewComponent,
          canActivate: [authGuard, ticketListGuard]},
        {path: 'dashboard', children: []}, {path: 'fish24/internal/tickets', component: InternalTicketsComponent, canActivate: [authGuard, ticketListGuard]}
      ])
    ]});
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function open(id = '7', permissions = [1008]) {
    if (!harness || harness.fixture.componentRef.hostView.destroyed) {
      RouterTestingHarness.create().then(h => harness = h);
      tick();
    }
    harness.navigateByUrl(id ? path + id : path.slice(0, -1));
    tick();
    for (let i=0; i<2; i++) {
      const session = http.match('/api/auth/session');
      if (!session.length) break;
      session[0].flush({account_id: 12, role_id: 5, permissions});
      tick();
    }
    harness.detectChanges();
  }

  const connected = {
    ...ticket, version: 'a'.repeat(64), recipientRoleId: 4, capabilities: {
      commands: true, multiAttachment: true, referralAudit: true,
      fileExtensions: ['png','jpg','pdf','docx','xlsx','zip']
    }, referrals: [], unrecordedChange: false
  };
  function active() {
    open();
    http.expectOne(base + '7').flush(connected);
    http.expectOne(base + 'referral-roles').flush({items:[{id:4,name:'فروش'},{id:5,name:'پشتیبانی'}]});
    harness.detectChanges();
    return harness.routeDebugElement!.componentInstance as InternalTicketViewComponent;
  }
  function confirmation(state: number, messageId: number|null = null, recipientRoleId = 4) {
    return {id:7, state, messageId, recipientRoleId, version:'b'.repeat(64)};
  }
  function flushControls() {
    tick();
    harness.detectChanges();
  }

  function submit() {
    harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit', {cancelable:true}));
    harness.detectChanges();
  }

  it('uses the guarded route, renders literal text and preserves unknown fields', fakeAsync(() => {
    open();
    const el = harness.routeNativeElement!;
    expect(el.textContent).toContain('در حال دریافت');
    http.expectOne(base + '7').flush(ticket);
    harness.detectChanges();
    expect(el.querySelector('h1')!.textContent).toBe('');
    expect(el.querySelector('article b')).toBeNull();
    expect(el.querySelector('article')!.textContent).toContain(message.text);
    expect(el.querySelectorAll('article')[1].textContent).toContain(reply.authorName);
    expect(el.textContent).toContain('نقش تاریخی غیرفعال');
    expect(el.textContent).toContain('1403/01/01 12:34');
    expect(el.querySelector('[dir=rtl]')).toBeTruthy();
    expect(el.querySelector('.grid')!.className).toContain('lg:grid-cols');
    expect(el.querySelector('a')!.getAttribute('href')).toBe('/fish24/internal/tickets');
    expect(el.querySelectorAll('.attachment').length).toBe(1);
    expect(el.querySelectorAll('button:not(:disabled)').length).toBe(1);
    flushControls();
    expect(el.querySelector('textarea:disabled')).toBeTruthy();
    expect(el.querySelector('select:disabled')).toBeTruthy();
  }));

  it('denies access with only 1022 before requesting the ticket', fakeAsync(() => {
    open('7', [1022]);
    expect(TestBed.inject(Router).url).toBe('/dashboard');
    http.expectNone(base + '7');
  }));

  it('cancels previous detail and download on navigation, clears stale state', fakeAsync(() => {
    open();
    const first = http.expectOne(base + '7');
    open('8');
    expect(first.cancelled).toBeTrue();
    http.expectOne(base + '8').flush({...ticket, id:8});
    harness.detectChanges();
    (harness.routeNativeElement!.querySelector('.attachment') as HTMLButtonElement).click();
    const download = http.expectOne(base + '8/messages/21/attachment');
    open('9');
    expect(download.cancelled).toBeTrue();
    expect(harness.routeNativeElement!.querySelector('article')).toBeNull();
    http.expectOne(base + '9').flush({...ticket, id:9, state:2, status:'بسته شده', messages:[]});
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('تیکت بسته است');
    expect(harness.routeNativeElement!.querySelector('textarea')).toBeNull();
    expect(harness.routeNativeElement!.querySelectorAll('button:not(:disabled)').length).toBe(0);
  }));

  for (const [status, label] of [[404,'تیکت یافت نشد'],[403,'مجوز دسترسی'],[503,'دریافت جزئیات'],[413,'سقف دریافت یکجا']] as const) {
    it('shows '+status+' without partial data', fakeAsync(() => {
      open();
      http.expectOne(base + '7').flush({messages:[reply]}, {status, statusText:'Error'});
      harness.detectChanges();
      expect(harness.routeNativeElement!.querySelector('[role=alert]')!.textContent).toContain(label);
      expect(harness.routeNativeElement!.querySelector('article')).toBeNull();
    }));
  }

  it('downloads exact binary once with a generic safe name and rejects mismatched bytes', fakeAsync(() => {
    open();
    http.expectOne(base + '7').flush(ticket);
    harness.detectChanges();
    const button = harness.routeNativeElement!.querySelector('.attachment') as HTMLButtonElement;
    const url = spyOn(URL,'createObjectURL').and.returnValue('blob:synthetic');
    const revoke = spyOn(URL,'revokeObjectURL');
    let filename = '';
    spyOn(HTMLAnchorElement.prototype,'click').and.callFake(function(this: HTMLAnchorElement) {
      filename = this.download;
    });
    button.click();
    button.click();
    const r = http.expectOne(base + '7/messages/21/attachment');
    expect(r.request.responseType).toBe('blob');
    const bytes = new Blob([new Uint8Array([0,255,1,2])],{type:'application/octet-stream'});
    r.flush(bytes);
    expect(url.calls.mostRecent().args[0]).toBe(bytes);
    expect(filename).toBe('ticket-7-message-21.bin');
    tick(1000);
    expect(revoke).toHaveBeenCalledWith('blob:synthetic');
    button.click();
    http.expectOne(base + '7/messages/21/attachment').flush(new Blob([],{type:'application/octet-stream'}));
    harness.detectChanges();
    expect(url).toHaveBeenCalledTimes(1);
    expect(harness.routeNativeElement!.querySelector('[role=alert]')!.textContent).toContain('مطابقت ندارد');
    button.click();
    http.expectOne(base + '7/messages/21/attachment').flush(new Blob(),{status:403,statusText:'Forbidden'});
    harness.detectChanges();
    expect(url).toHaveBeenCalledTimes(1);
    expect(harness.routeNativeElement!.querySelector('[role=alert]')!.textContent).toContain('مجوز');
  }));

  it('rejects invalid IDs and wrong ticket responses', fakeAsync(() => {
    open('0');
    http.expectNone(base + '0');
    open('7');
    http.expectOne(base + '7').flush({...ticket, id:8});
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('article')).toBeNull();
    expect(harness.routeNativeElement!.querySelector('[role=alert]')).toBeTruthy();
  }));

  it('navigates from the actual list eye action to the guarded detail', fakeAsync(() => {
    open('');
    http.expectOne(base + 'recipients').flush({items:[{id:4,name:'فروش'}]});
    http.expectOne(r=>r.url===base.slice(0,-1)).flush({items:[ticket],total:1,needsReviewCount:1});
    harness.detectChanges();
    const link = harness.routeNativeElement!.querySelector('a.op') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe(path + '7');
    link.click();
    tick();
    for(let i=0;i<2;i++){
      const session=http.match('/api/auth/session');
      if(!session.length) break;
      session[0].flush({account_id:12,role_id:5,permissions:[1008]});
      tick();
    }
    http.expectOne(base+'7').flush(ticket);
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe(path+'7');
    expect(harness.routeNativeElement!.textContent).toContain('گفت‌وگو');
  }));

  for (const count of [0,5]) {
    it('submits '+count+' files once and refreshes the authoritative conversation', fakeAsync(() => {
      const component = active();
      const el = harness.routeNativeElement!;
      const picker = el.querySelector('input[type=file]') as HTMLInputElement;
      expect(picker.accept).toBe('.png,.jpg,.pdf,.docx,.xlsx,.zip');
      const files = Array.from({length:count}, (_,i)=>new File([new Uint8Array([0,i,255])], i+'.png'));
      const transfer = new DataTransfer();
      files.forEach(f=>transfer.items.add(f));
      if(count) {
        picker.files = transfer.files;
        picker.dispatchEvent(new Event('change'));
      }
      component.draft.set('  پاسخ جدید  ');
      submit();
      submit();
      const r = http.expectOne(base+'7/replies');
      expect(r.request.method).toBe('POST');
      expect(r.request.headers.get('If-Match')).toBe('"'+connected.version+'"');
      expect(r.request.headers.has('X-CSRF-Token')).toBeTrue();
      expect(r.request.headers.get('Idempotency-Key')).toMatch(/^[a-f0-9-]{36}$/);
      expect(r.request.body.get('message')).toBe('پاسخ جدید');
      expect(r.request.body.getAll('files')).toEqual(files);
      r.flush(confirmation(1,99));
      http.expectOne(base + 'review-count').flush({needsReviewCount: 2});
      expect(component.files().length).toBe(0);
      expect(component.draft()).toBe('');
      http.expectOne(base+'7').flush({...connected,state:1,status:'جواب داده شده',updatedAtDisplay:'1403/01/02 09:00'});
      http.expectOne(base+'referral-roles').flush({items:[]});
      harness.detectChanges();
      expect(el.textContent).toContain('1403/01/02 09:00');
      expect(el.textContent).toContain('جواب داده شده');
    }));
  }

  it('retains the draft and retries only an identical uncertain command with the original key', fakeAsync(() => {
    const component = active();
    const file = new File(['synthetic'], 'sample.pdf');
    component.selectFiles([file]);
    component.draft.set('متن');
    submit();
    const first = http.expectOne(base+'7/replies');
    first.flush({}, {status:503,statusText:'Unavailable'});
    harness.detectChanges();
    expect(component.draft()).toBe('متن');
    expect(component.files()[0]).toBe(file);
    flushControls();
    expect(harness.routeNativeElement!.querySelector('textarea:disabled')).toBeTruthy();
    submit();
    http.expectNone(base+'7/replies');
    component.retryUncertain();
    const retry = http.expectOne(base+'7/replies');
    expect(retry.request.body).toBe(first.request.body);
    expect(retry.request.headers.get('Idempotency-Key')).toEqual(first.request.headers.get('Idempotency-Key'));
    expect(retry.request.headers.get('If-Match')).toEqual(first.request.headers.get('If-Match'));
    retry.flush(confirmation(1,100));
    http.expectOne(base + 'review-count').flush({needsReviewCount: 2});
    http.expectOne(base+'7').flush({...connected,state:1});
    http.expectOne(base+'referral-roles').flush({items:[]});
  }));

  for(const status of [413,422,412]){
    it('retains text and files after '+status, fakeAsync(()=>{
      const component=active();
      component.draft.set('پیش‌نویس');
      component.selectFiles([new File(['test'],'a.zip')]);
      submit();
      const r=http.expectOne(base+'7/replies');
      r.flush({error:{code:'INVALID_ATTACHMENT'}},{status,statusText:'Error'});
      expect(component.draft()).toBe('پیش‌نویس');
      expect(component.files().length).toBe(1);
      expect(component.commandError()).toBeTruthy();
      if(status===412){
        submit();
        http.expectNone(base+'7/replies');
        component.load();
        http.expectOne(base+'7').flush({...connected,version:'c'.repeat(64)});
        http.expectOne(base+'referral-roles').flush({items:[]});
        expect(component.draft()).toBe('پیش‌نویس');
      }
    }));
  }

  it('rejects unsupported and excessive files without losing existing selections', fakeAsync(()=>{
    const component=active();
    component.selectFiles([new File(['x'],'a.png')]);
    for(const name of ['old.doc','old.xls','other.exe']){
      component.selectFiles([new File(['x'],name)]);
      expect(component.fileError()).toBeTruthy();
    }
    component.selectFiles(Array.from({length:5},()=>new File(['x'],'a.jpg')));
    expect(component.files().length).toBe(1);
    expect(component.fileError()).toContain('۵');
  }));

  it('closes, reopens and restricts referrals to active returned roles, with private history', fakeAsync(()=>{
    const component=active();
    component.toggleClosed();
    const close=http.expectOne(base+'7/status');
    expect(close.request.method).toBe('PATCH');
    expect(close.request.body).toEqual({closed:true});
    close.flush(confirmation(2));
    http.expectOne(base + 'review-count').flush({needsReviewCount: 2});
    http.expectOne(base+'7').flush({...connected,state:2,status:'بسته شده',version:'b'.repeat(64),updatedAtDisplay:'1403/01/02 10:00'});
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('textarea')).toBeNull();
    component.refer();
    http.expectNone(base+'7/referrals');
    component.toggleClosed();
    const reopen=http.expectOne(base+'7/status');
    expect(reopen.request.body).toEqual({closed:false});
    reopen.flush(confirmation(3));
    http.expectOne(base + 'review-count').flush({needsReviewCount: 2});
    http.expectOne(base+'7').flush({...connected,version:'b'.repeat(64),updatedAtDisplay:'1403/01/02 11:00'});
    http.expectOne(base+'referral-roles').flush({items:[{id:2,name:'خارجی'},{id:5,name:'پشتیبانی'}]});
    expect(component.roles().map(r=>r.id)).toEqual([5]);
    component.selectedRole.set(2);
    component.refer();
    http.expectNone(base+'7/referrals');
    component.selectedRole.set(5);
    component.refer();
    const refer=http.expectOne(base+'7/referrals');
    expect(refer.request.body).toEqual({roleId:5});
    refer.flush(confirmation(3,null,5));
    http.expectOne(base + 'review-count').flush({needsReviewCount: 2});
    http.expectOne(base+'7').flush({...connected,recipientRoleId:5,recipientName:'پشتیبانی',
      referrals:[{id:'8',fromName:'فروش',toName:'پشتیبانی',actorName:'عامل',actorRole:'مدیر',
        occurredTehran:'2026-01-01T10:00:00+03:30',gapBefore:true}],unrecordedChange:true});
    http.expectOne(base+'referral-roles').flush({items:[]});
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('عامل');
    expect(harness.routeNativeElement!.textContent).toContain('تغییر ثبت‌نشده');
    expect(harness.routeNativeElement!.textContent).toContain('مقصد فعلی');
  }));

  it('uses stable named attachment IDs and original bytes', fakeAsync(()=>{
    open();
    const file={id:'9007199254740993',source:'extension',size:4,name:'نمونه.pdf',position:1};
    http.expectOne(base+'7').flush({...connected,messages:[{...reply,attachments:[file]}]});
    http.expectOne(base+'referral-roles').flush({items:[]});
    harness.detectChanges();
    const url=spyOn(URL,'createObjectURL').and.returnValue('blob:synthetic');
    spyOn(URL,'revokeObjectURL');
    let name='';
    spyOn(HTMLAnchorElement.prototype,'click').and.callFake(function(this:HTMLAnchorElement){name=this.download;});
    (harness.routeNativeElement!.querySelector('.attachment') as HTMLButtonElement).click();
    const bytes=new Blob([new Uint8Array([0,255,1,2])],{type:'application/octet-stream'});
    http.expectOne(base+'7/messages/21/attachments/'+file.id).flush(bytes);
    expect(url.calls.mostRecent().args[0]).toBe(bytes);
    expect(name).toBe(file.name);
    tick(1000);
  }));
});
