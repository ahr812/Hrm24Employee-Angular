import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EmployerDocumentCreateComponent } from './employer-document-create.component';

describe('Employer PDF analysis', () => {
  const url = '/api/employer/documents';
  const config = {workshops: [{id:1, name:'آزمایش'}], durations: [{months:1, expiresAt:'1404/01/01', pagePrice:'50'}]};
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]});
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function open() {
    const fixture = TestBed.createComponent(EmployerDocumentCreateComponent);
    fixture.detectChanges();
    http.expectOne(url + '/new').flush(config);
    fixture.detectChanges();
    return fixture;
  }

  function upload() {
    const fixture = open();
    const c = fixture.componentInstance;
    c.documentTitle = 'سند نمونه';
    c.selectedCompanyId = '1';
    c.selectedHostingId = '1';
    const file = new File(['%PDF-1.7'], 'test.pdf', {type:'application/pdf'});
    c.onFileSelected({target:{files:{item:() => file}}} as unknown as Event);
    c.analyze();
    c.analyze();
    const req = http.expectOne(url + '/analyze');
    expect(req.request.body).toBe(file);
    expect(req.request.headers.get('X-Workshop-Id')).toBe('1');
    expect(req.request.headers.get('X-Hosting-Months')).toBe('1');
    expect(req.request.headers.get('X-Document-Title')).toBe(encodeURIComponent(c.documentTitle));
    return {fixture, req};
  }

  it('requires a valid analysis token before navigating to the review', () => {
    const {fixture, req} = upload();
    req.flush({valid:true, pages:[{pageNumber:1, mobile:'09000000001'}]});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('اطلاعات بررسی در دسترس نیست');
    expect(fixture.nativeElement.textContent).toContain('1404/01/01');
    expect(fixture.nativeElement.textContent).toContain('50 ریال');
    fixture.nativeElement.querySelector('input').dispatchEvent(new Event('input',{bubbles:true}));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('09000000001');
  });

  it('rejects the whole file and shows every returned page error', () => {
    const {fixture, req} = upload();
    req.flush({valid:false, errors:[{pageNumber:1,error:'duplicate-mobile'},{pageNumber:2,error:'invalid-mobile'}]});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('کل فایل رد شد');
    expect(fixture.nativeElement.textContent).toContain('صفحه 2');
    expect(fixture.nativeElement.textContent).toContain('شماره موبایل معتبر نیست');
    expect(fixture.nativeElement.querySelector('ol')).toBeNull();
  });

  it('blocks empty forms and non-PDF files', () => {
    const fixture = open();
    const c = fixture.componentInstance;
    c.analyze();
    expect(c.showTitleError()).toBeTrue();
    c.onFileSelected({target:{files:{item:() => new File(['data'], 'test.txt')}}} as unknown as Event);
    expect(c.fileError()).toContain('PDF');
    expect(c.selectedFile()).toBeNull();
  });

  it('retains the input after a failed analysis', () => {
    const {fixture, req} = upload();
    req.flush({error:{code:'INVALID_PDF'}}, {status:422, statusText:'Invalid'});
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedFileName()).toBe('test.pdf');
    expect(fixture.componentInstance.busy()).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('ساختار فایل PDF نامعتبر است');
  });

  it('distinguishes invalid form metadata from a PDF structure error', () => {
    const {fixture, req} = upload();
    req.flush({error:{code:'INVALID_FIELDS'}}, {status:422, statusText:'Invalid'});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('اطلاعات سند معتبر نیست');
    expect(fixture.nativeElement.textContent).not.toContain('ساختار فایل PDF نامعتبر است');
  });

  it('cancels a request when leaving the page', () => {
    const {fixture, req} = upload();
    fixture.destroy();
    expect(req.cancelled).toBeTrue();
  });

  it('recovers configuration failures and disables the form with no workshop', () => {
    const fixture = TestBed.createComponent(EmployerDocumentCreateComponent);
    fixture.detectChanges();
    http.expectOne(url + '/new').flush({}, {status:503, statusText:'Unavailable'});
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button.underline').click();
    http.expectOne(url + '/new').flush({workshops:[], durations:[]});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('fieldset').disabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('کارگاه فعالی');
  });
});
