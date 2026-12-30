import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EmployerDocumentCreateComponent } from './employer-document-create.component';
import { EmployerDocumentsComponent } from './employer-documents.component';

describe('Employer document history', () => {
  const url = '/api/employer/documents';
  const base = {id:'100', companyId:'1', companyName:'الف', title:'سند نخست', amountRial:'100.125',
    status:'distributed' as const, isLocked:true, sentAt:'1403/12/30', expiresAt:'1404/01/31', expired:true, months:1};
  const items = [ {...base, id:'102', status:'unknown' as const, sentAt:'1404/01/01', expiresAt:null},
    {...base, id:'101', status:'pending' as const, sentAt:'1404/01/01', companyId:'2', companyName:'ب', expired:false},
    base ];
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({providers:[provideHttpClient(), provideHttpClientTesting(), provideRouter([
      {path:'fish24/employer/documents', component:EmployerDocumentsComponent},
      {path:'fish24/employer/documents/new', component:EmployerDocumentCreateComponent}
    ])]});
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function open() {
    const fixture = TestBed.createComponent(EmployerDocumentsComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('keeps the count unknown on errors and ignores an earlier pending load', () => {
    const f = open();
    const count = () => {
      f.detectChanges();
      return f.nativeElement.querySelector('#employer-document-list-title app-list-total').textContent;
    };
    expect(count()).toContain('—');
    const old = http.expectOne(url);
    f.componentInstance.load();
    expect(old.cancelled).toBeTrue();
    http.expectOne(url).flush({items});
    expect(count()).toContain('۳');
    f.componentInstance.load();
    http.expectOne(url).flush({}, {status:503, statusText:'Unavailable'});
    expect(count()).toContain('—');
    f.componentInstance.load();
    http.expectOne(url).flush({items:[]});
    expect(count()).toContain('۰');
  });

  it('uses the session only and shows the same verified rows on desktop and mobile', () => {
    const fixture = open();
    const page = fixture.nativeElement;
    expect(page.textContent).toContain('در حال دریافت');
    const req = http.expectOne(url);
    expect(req.request.method).toBe('GET');
    req.flush({items});
    fixture.detectChanges();
    expect(page.querySelectorAll('tbody tr').length).toBe(3);
    expect(page.querySelectorAll('article').length).toBe(3);
    expect(page.querySelectorAll('#employer-document-company option').length).toBe(3);
    expect(page.textContent).toContain('۱۰۰٫۱۲۵ ریال');
    expect(page.textContent).toContain('منقضی');
    expect(page.textContent).toContain('نامشخص');
    expect(page.textContent).toContain('توزیع‌نشده');
    expect(page.textContent).toContain('توزیع‌شده');
    expect(page.querySelectorAll('a').length).toBe(1);
    expect(Array.from(page.querySelectorAll('article button,tbody button') as NodeListOf<HTMLButtonElement>)
      .every(button => button.disabled)).toBeTrue();
  });

  it('opens the analysis form and returns to a fresh list on cancel', async () => {
    const harness = await RouterTestingHarness.create('/fish24/employer/documents');
    http.expectOne(url).flush({items});
    harness.detectChanges();
    const link = harness.routeNativeElement!.querySelector('header a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/fish24/employer/documents/new');
    link.click();
    await harness.fixture.whenStable();
    http.expectOne(url+'/new').flush({workshops:[], durations:[]});
    harness.detectChanges();
    const cancel = harness.routeNativeElement!.querySelector('button[type="button"]') as HTMLButtonElement;
    expect(cancel.textContent).toContain('انصراف');
    cancel.click();
    await harness.fixture.whenStable();
    http.expectOne(url).flush({items});
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelectorAll('tbody tr').length).toBe(3);
  });

  it('applies inclusive dates, workshop and date basis independently, then resets', () => {
    const fixture = open();
    http.expectOne(url).flush({items});
    const c = fixture.componentInstance;
    c.filterForm = {companyId:'1', dateBasis:'sent', fromDate:'1403/12/30', toDate:'1403/12/30'};
    c.applyFilters();
    expect(c.filteredDocuments()).toEqual([base]);
    c.filterForm.dateBasis = 'expiration';
    c.applyFilters();
    expect(c.filteredDocuments()).toEqual([]);
    c.filterForm.fromDate = c.filterForm.toDate = '1404/01/31';
    c.applyFilters();
    expect(c.filteredDocuments()).toEqual([base]);
    c.showAllDocuments();
    expect(c.filteredDocuments()).toEqual(items);
  });

  it('rejects invalid leap days and reverse intervals without losing the previous result', () => {
    const fixture = open();
    http.expectOne(url).flush({items});
    const c = fixture.componentInstance;
    c.filterForm.fromDate = '1404/12/30';
    c.applyFilters();
    expect(c.fromDateError()).toBeTruthy();
    c.filterForm.fromDate = '1404/01/01';
    c.filterForm.toDate = '1403/12/30';
    c.applyFilters();
    expect(c.dateRangeError()).toBeTruthy();
    expect(c.filteredDocuments()).toEqual(items);
  });

  it('handles an empty history without fake rows', () => {
    const fixture = open();
    http.expectOne(url).flush({items:[]});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('سندی ثبت نشده است');
    expect(fixture.nativeElement.querySelector('article')).toBeNull();
  });

  it('shows errors and retries without stale rows', () => {
    const fixture = open();
    http.expectOne(url).flush({}, {status:413, statusText:'Limit'});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('بیش از حد');
    fixture.nativeElement.querySelector('button.underline').click();
    http.expectOne(url).flush({}, {status:503, statusText:'Unavailable'});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ناموفق');
    fixture.nativeElement.querySelector('button.underline').click();
    http.expectOne(url).flush({items});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('article').length).toBe(3);
  });

  it('cancels the request when leaving the route', () => {
    const fixture = open();
    const request = http.expectOne(url);
    fixture.destroy();
    expect(request.cancelled).toBeTrue();
  });
});
