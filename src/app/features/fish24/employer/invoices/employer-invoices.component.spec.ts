import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EmployerInvoicesComponent } from './employer-invoices.component';
import { EmployerInvoicePrintComponent } from './employer-invoice-print.component';

describe('Employer wallet invoices', () => {
  const url = '/api/employer/invoices';
  const page = '/fish24/employer/invoices';
  const first = {id:'issued-12', invoiceNumber:'30', issuedAt:'1403/12/30', title:'فاکتور شارژ کیف پول',
    amountRial:'9007199254740993', printAvailable:true};
  const items = [first, {...first,id:'issued-10',invoiceNumber:'41',issuedAt:null,printAvailable:false}];
  const print = {sourceIdentity:'issued-12',invoiceNumber:'30',issuedAt:'1403/12/30',
    mobile:'09000000001',seller:{name:'فروشنده'},buyer:{name:'خریدار',nationalId:'0001'},
    line:{code:null,description:'عنوان',quantity:null,unit:null,unitAmountRial:null,totalAmountRial:'9007199254740988',
      discountAmountRial:'7',afterDiscountAmountRial:'9007199254740981',taxAmountRial:'12',finalAmountRial:first.amountRial}};
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({providers:[provideHttpClient(), provideHttpClientTesting(), provideRouter([
      {path:'fish24/employer/invoices',component:EmployerInvoicesComponent},
      {path:'fish24/employer/invoices/:id/print',component:EmployerInvoicePrintComponent}
    ])]});
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('pages only when filtered results exceed 200 and resets the page after searching', () => {
    const fixture = TestBed.createComponent(EmployerInvoicesComponent);
    fixture.detectChanges();
    const ui = fixture.nativeElement as HTMLElement;
    const records = Array.from({length: 401}, (_, index) => ({
      ...first, id: 'issued-' + (401 - index), invoiceNumber: String(401 - index)
    }));
    http.expectOne(url).flush({items: records});
    fixture.detectChanges();
    expect(ui.querySelectorAll('tbody tr').length).toBe(200);
    expect(ui.querySelector('h1 app-list-total')?.textContent).toContain('۴۰۱');
    expect(ui.querySelector('tbody a')?.getAttribute('href')).toContain('issued-401');
    const next = ui.querySelector('app-list-pagination button:last-child') as HTMLButtonElement;
    next.click();
    fixture.detectChanges();
    expect(ui.querySelectorAll('tbody tr').length).toBe(200);
    expect(ui.querySelector('h1 app-list-total')?.textContent).toContain('۴۰۱');
    expect(ui.querySelector('tbody a')?.getAttribute('href')).toContain('issued-201');
    next.click();
    fixture.detectChanges();
    expect(ui.querySelectorAll('tbody tr').length).toBe(1);
    expect(ui.querySelector('h1 app-list-total')?.textContent).toContain('۴۰۱');
    expect(ui.querySelector('tbody a')?.getAttribute('href')).toContain('issued-1');
    fixture.componentInstance.onSearchChange('401');
    fixture.detectChanges();
    expect(ui.querySelector('app-list-pagination nav')).toBeNull();
    expect(ui.querySelector('h1 app-list-total')?.textContent).toContain('۱');
    expect(ui.querySelector('tbody a')?.getAttribute('href')).toContain('issued-401');
  });

  it('displays the exact stored amounts and applies title and number search', () => {
    const fixture = TestBed.createComponent(EmployerInvoicesComponent);
    fixture.detectChanges();
    const ui = fixture.nativeElement;
    expect(ui.textContent).toContain('در حال دریافت');
    http.expectOne(url).flush({items});
    fixture.detectChanges();
    expect(ui.querySelectorAll('tbody tr').length).toBe(2);
    expect(ui.querySelectorAll('article').length).toBe(2);
    expect(ui.textContent).toContain('۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳');
    expect(ui.querySelectorAll('a').length).toBe(2);
    expect(ui.querySelector('a').getAttribute('href')).toBe(page+'/issued-12/print');
    for (const selector of ['tbody a', 'article a']) {
      const link = ui.querySelector(selector) as HTMLAnchorElement;
      expect(link.target).toBe('_blank');
      expect(link.rel).toBe('noopener');
      expect(link.getAttribute('href')).toBe(page+'/issued-12/print');
    }
    expect(ui.querySelector('a').target).toBe('_blank');
    expect(ui.querySelectorAll('button:disabled').length).toBe(2);
    for (const search of ['۳۰','٣٠','30']) {
      fixture.componentInstance.onSearchChange(search);
      expect(fixture.componentInstance.filteredInvoices()).toEqual([first]);
    }
    fixture.componentInstance.onSearchChange('كيف');
    expect(fixture.componentInstance.filteredInvoices()).toEqual(items);
    fixture.componentInstance.onSearchChange('رسید');
    expect(fixture.componentInstance.filteredInvoices()).toEqual([]);
  });

  it('shows errors and retries without a fake history', () => {
    const fixture = TestBed.createComponent(EmployerInvoicesComponent);
    fixture.detectChanges();
    http.expectOne(url).flush({}, {status:503,statusText:'Unavailable'});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ناموفق');
    fixture.nativeElement.querySelector('button').click();
    http.expectOne(url).flush({items:[]});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('فاکتور شارژ قابل نمایش وجود ندارد');
  });

  it('handles the actual direct print URL and does not display unverified signatures', async () => {
    const harness = await RouterTestingHarness.create(page+'/issued-12/print');
    http.expectOne(url+'/issued-12/print').flush(print);
    harness.detectChanges();
    const ui = harness.routeNativeElement!;
    expect(ui.textContent).toContain('9,007,199,254,740,993');
    expect(ui.textContent).toContain('0001');
    expect(ui.textContent).toContain('خریدار');
    expect(ui.querySelector('img')).toBeNull();
    await harness.navigateByUrl(page+'/issued-13/print');
    expect(ui.querySelector('article')).toBeNull();
    http.expectOne(url+'/issued-13/print').flush({}, {status:404,statusText:'Not found'});
    harness.detectChanges();
    expect(ui.querySelector('article')).toBeNull();
    expect(ui.textContent).toContain('در دسترس نیست');
  });

  it('waits for the scoped face and the document font set before invoking print', async () => {
    const harness = await RouterTestingHarness.create(page+'/issued-12/print');
    http.expectOne(url+'/issued-12/print').flush(print);
    harness.detectChanges();
    const view = harness.routeNativeElement!;
    const article = view.querySelector('article')!;
    expect(getComputedStyle(article).fontFamily).toContain('Fish24OfficialInvoiceIranSans');
    let loaded!: (faces: FontFace[]) => void;
    let ready!: (fonts: FontFaceSet) => void;
    const load = spyOn(document.fonts, 'load').and.returnValue(new Promise(resolve => loaded = resolve));
    spyOnProperty(document.fonts, 'ready', 'get').and.returnValue(new Promise(resolve => ready = resolve));
    const nativePrint = spyOn(window, 'print');
    view.querySelector('button')!.click();
    expect(load).toHaveBeenCalledWith('13px "Fish24OfficialInvoiceIranSans"');
    expect(nativePrint).not.toHaveBeenCalled();
    loaded([]);
    await Promise.resolve();
    expect(nativePrint).not.toHaveBeenCalled();
    ready(document.fonts);
    await Promise.resolve();
    expect(nativePrint).toHaveBeenCalledTimes(1);
  });

  it('does not print a different invoice when the route changes while waiting for fonts', async () => {
    const harness = await RouterTestingHarness.create(page+'/issued-12/print');
    http.expectOne(url+'/issued-12/print').flush(print);
    harness.detectChanges();
    let loaded!: (faces: FontFace[]) => void;
    spyOn(document.fonts, 'load').and.returnValue(new Promise(resolve => loaded = resolve));
    const nativePrint = spyOn(window, 'print');
    const pending = (harness.routeDebugElement!.componentInstance as EmployerInvoicePrintComponent).printInvoice();
    await harness.navigateByUrl(page+'/issued-10/print');
    http.expectOne(url+'/issued-10/print').flush({...print, sourceIdentity:'issued-10',invoiceNumber:'41'});
    loaded([]);
    await pending;
    expect(nativePrint).not.toHaveBeenCalled();
  });

  it('rejects invalid source IDs and mismatched print payloads', async () => {
    const harness = await RouterTestingHarness.create(page+'/receipt-12/print');
    expect(harness.routeNativeElement!.querySelector('article')).toBeNull();
    await harness.navigateByUrl(page+'/issued-10/print');
    http.expectOne(url+'/issued-10/print').flush(print);
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('article')).toBeNull();
  });

  it('cancels the stale request on a route change', async () => {
    const harness = await RouterTestingHarness.create(page+'/issued-12/print');
    const req = http.expectOne(url+'/issued-12/print');
    await harness.navigateByUrl(page+'/issued-10/print');
    expect(req.cancelled).toBeTrue();
    http.expectOne(url+'/issued-10/print').flush({...print, sourceIdentity:'issued-10'});
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('article')).toBeTruthy();
  });
});
