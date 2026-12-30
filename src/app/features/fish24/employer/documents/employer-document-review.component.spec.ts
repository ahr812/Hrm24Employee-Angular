import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EmployerDocumentCreateComponent } from './employer-document-create.component';
import { EmployerDocumentReviewComponent } from './employer-document-review.component';
import { EmployerDocumentWorkflowService } from './employer-document-workflow.service';

describe('Employer document review', () => {
  const url = '/api/employer/documents';
  const file = new File(['%PDF-1.7'], 'test.pdf', {type:'application/pdf'});
  const data = {documentTitle:'سند', companyName:'کارگاه', months:1, expiresAt:'1404/01/01',
    payable:'9007199254740993', freeCredit:false, pages:[{pageNumber:1, mobile:'09000000001'}]};
  let http: HttpTestingController;
  let workflow: EmployerDocumentWorkflowService;

  beforeEach(() => {
    TestBed.configureTestingModule({providers:[provideHttpClient(), provideHttpClientTesting(), provideRouter([
      {path:'fish24/employer/documents/new', component:EmployerDocumentCreateComponent},
      {path:'fish24/employer/documents/review', component:EmployerDocumentReviewComponent}
    ])]});
    http = TestBed.inject(HttpTestingController);
    workflow = TestBed.inject(EmployerDocumentWorkflowService);
  });
  afterEach(() => http.verify());

  function open() {
    workflow.prepare({file, headers:{'X-Review-Token':'abc'}});
    const fixture = TestBed.createComponent(EmployerDocumentReviewComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('moves from a valid analysis to server review with the same bytes and token', async () => {
    const harness = await RouterTestingHarness.create('/fish24/employer/documents/new');
    http.expectOne(url+'/new').flush({workshops:[{id:1,name:'کارگاه'}],
      durations:[{months:1,expiresAt:'1404/01/01',pagePrice:'100'}]});
    const component = harness.routeDebugElement!.componentInstance as EmployerDocumentCreateComponent;
    component.documentTitle = 'سند';
    component.selectedCompanyId = '1';
    component.selectedHostingId = '1';
    component.selectedFile.set(file);
    component.analyze();
    http.expectOne(url+'/analyze').flush({valid:true, pages:data.pages},{headers:{'X-Review-Token':'abc'}});
    await harness.fixture.whenStable();
    const req = http.expectOne(url+'/review');
    expect(req.request.body).toBe(file);
    expect(req.request.headers.get('X-Review-Token')).toBe('abc');
    expect(req.request.headers.get('X-Workshop-Id')).toBe('1');
    req.flush(data);
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳');
    expect(harness.routeNativeElement!.textContent).toContain('test.pdf');
  });

  it('keeps final actions disabled even on acknowledgement and shows the actual phone list', () => {
    const fixture = open();
    http.expectOne(url+'/review').flush(data);
    fixture.detectChanges();
    const page = fixture.nativeElement;
    expect(page.textContent).not.toContain('بررسی دوباره مبلغ');
    expect(page.textContent).not.toContain('تلاش دوباره');
    page.querySelector('input').click();
    fixture.detectChanges();
    expect(page.querySelector('button[disabled]').disabled).toBeTrue();
    fixture.componentInstance.openMobileModal();
    fixture.detectChanges();
    expect(page.querySelector('dialog, [role=dialog]').textContent).toContain('09000000001');
    http.expectNone(() => true);
    fixture.destroy();
    expect(workflow.draft()).toBeNull();
  });

  it('requires a new acknowledgement if credit expires during review', () => {
    const fixture = open();
    http.expectOne(url+'/review').flush({...data, freeCredit:true, payable:'0'});
    fixture.detectChanges();
    fixture.nativeElement.querySelector('input').click();
    expect(fixture.componentInstance.acknowledgement()).toBeTrue();
    fixture.componentInstance.refresh();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('اعتبار رایگان معتبر');
    http.expectOne(url+'/review').flush(data);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('دوباره تأیید کنید');
    expect(fixture.nativeElement.querySelector('input').checked).toBeFalse();
    expect(fixture.nativeElement.querySelector('button[disabled]').disabled).toBeTrue();
  });

  it('does not trust direct navigation without a draft', () => {
    const fixture = TestBed.createComponent(EmployerDocumentReviewComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('فایل را دوباره انتخاب کنید');
    http.expectNone(() => true);
  });

  it('clears stale values after a failed quote and supports retry', () => {
    const fixture = open();
    http.expectOne(url+'/review').flush(data);
    fixture.detectChanges();
    fixture.componentInstance.refresh();
    http.expectOne(url+'/review').flush({}, {status:503, statusText:'Unavailable'});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('۹٬۰۰۷');
    expect(fixture.nativeElement.querySelector('button').textContent).toContain('تلاش دوباره');
    fixture.nativeElement.querySelector('button').click();
    http.expectOne(url+'/review').flush({}, {status:409, statusText:'Expired'});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('فایل را دوباره بررسی کنید');
    expect(fixture.nativeElement.querySelector('input')).toBeNull();
  });
});
