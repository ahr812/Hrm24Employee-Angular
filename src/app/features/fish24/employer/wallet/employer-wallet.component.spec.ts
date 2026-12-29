import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { EmployerWalletComponent } from './employer-wallet.component';

describe('Employer wallet', () => {
  const url = '/api/employer/wallet';
  const base = {balance: '9007199254740993', reviewRequired: false, minimumBase: '50000000', vatPercent: '9.25'};
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting()]});
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function open() {
    const fixture = TestBed.createComponent(EmployerWalletComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('only reads the session wallet and preserves exact digits', () => {
    const fixture = open();
    const page = fixture.nativeElement;
    expect(page.textContent).toContain('در حال دریافت موجودی');
    const req = http.expectOne(url);
    expect(req.request.method).toBe('GET');
    req.flush(base);
    fixture.detectChanges();
    expect(page.textContent).toContain('9,007,199,254,740,993');
    expect(page.textContent).toContain('50,000,000');
    expect(page.querySelector('button[aria-disabled=true]').disabled).toBeTrue();
  });

  it('fits a large balance on one mobile line and wraps longer amounts only between groups', () => {
    const fixture = open();
    http.expectOne(url).flush(base);
    fixture.detectChanges();
    const amount = fixture.nativeElement.querySelector('.wallet-balance') as HTMLElement;
    const container = amount.closest('.balance-space') as HTMLElement;
    container.style.flex = '0 0 232px';
    const groups = () => Array.from(amount.children) as HTMLElement[];
    expect(amount.textContent).toBe('9,007,199,254,740,993');
    expect(groups().every(group => getComputedStyle(group).whiteSpace === 'nowrap')).toBeTrue();
    expect(new Set(groups().map(group => group.offsetTop)).size).toBe(1);
    fixture.componentInstance.wallet.set({...base, balance: '123456789012345678901234567890'});
    fixture.detectChanges();
    expect(amount.textContent).toBe('123,456,789,012,345,678,901,234,567,890');
    expect(groups().every(group => /^\d{3},?$/.test(group.textContent!))).toBeTrue();
    expect(amount.scrollWidth).toBeLessThanOrEqual(amount.clientWidth);
  });

  it('keeps the complete balance on one line beside the icon and history button at each layout width', () => {
    const fixture = open();
    http.expectOne(url).flush(base);
    fixture.detectChanges();
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;left:-2000px;top:0;height:900px;border:0';
    document.body.append(frame);
    try {
      const doc = frame.contentDocument!;
      const styles = doc.createElement('style');
      styles.textContent = Array.from(document.styleSheets)
        .flatMap(sheet => Array.from(sheet.cssRules, rule => rule.cssText)).join('\n');
      doc.head.append(styles);
      const page = fixture.nativeElement.cloneNode(true) as HTMLElement;
      doc.body.append(page);
      for (const [width, content] of [[390, 350], [768, 728], [1440, 1082]]) {
        frame.style.width = width + 'px';
        page.style.cssText = 'display:block;width:' + content + 'px';
        const space = page.querySelector('.balance-space')!;
        const balance = space.querySelector('.wallet-balance')!;
        const icon = space.previousElementSibling!.getBoundingClientRect();
        const history = page.querySelector('[aria-describedby="employer-transactions-status"]')!.getBoundingClientRect();
        const box = space.getBoundingClientRect();
        const groups = Array.from(balance.children).map(group => group.getBoundingClientRect());
        expect(box.width).withContext(String(width)).toBeGreaterThan(180);
        expect(new Set(groups.map(group => group.top)).size).withContext(String(width)).toBe(1);
        expect(groups.every(group => group.right <= icon.left && group.left >= box.left))
          .withContext('icon ' + width).toBeTrue();
        expect(width < 640 ? history.top >= box.bottom : history.right <= box.left)
          .withContext('history ' + width).toBeTrue();
        expect(balance.scrollWidth).toBeLessThanOrEqual(balance.clientWidth);
      }
    } finally {
      frame.remove();
    }
  });

  it('calculates the preview with half-up rounding and never submits a payment', () => {
    const fixture = open();
    http.expectOne(url).flush({...base, vatPercent: '9.25'});
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input');
    input.value = '50001000';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.componentInstance.vatAmount()).toBe(4625093n);
    expect(fixture.componentInstance.finalPayableAmount()).toBe(54626093n);
    const button = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(element => element.textContent?.includes('پرداخت آنلاین'))!;
    expect(button.disabled).toBeTrue();
    button.click();
    http.expectNone(() => true);
  });

  it('uses the setting for both quick and custom amounts', () => {
    const fixture = open();
    http.expectOne(url).flush({...base, minimumBase:'75000000'});
    fixture.detectChanges();
    const page = fixture.nativeElement;
    expect(page.querySelector('fieldset button').disabled).toBeTrue();
    const input = page.querySelector('input');
    for (const value of ['50000000','75000001']) {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(fixture.componentInstance.baseAmount()).toBeNull();
    }
    input.value = '75000000';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.componentInstance.baseAmount()).toBe(75000000);
  });

  it('does not replace a disputed balance with zero', () => {
    const fixture = open();
    http.expectOne(url).flush({...base, balance: null, reviewRequired: true});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('مانده نیازمند بررسی');
    expect(fixture.nativeElement.querySelector('input').disabled).toBeTrue();
  });

  it('retains a signed balance and blocks the preview when negative', () => {
    const fixture = open();
    http.expectOne(url).flush({...base, balance:'-45'});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('-45');
    expect(fixture.nativeElement.querySelector('input').disabled).toBeTrue();
  });

  it('does not guess missing settings', () => {
    const fixture = open();
    http.expectOne(url).flush({...base, minimumBase: null, vatPercent: null});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('input').disabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('حداقل مبلغ شارژ در دسترس نیست');
  });

  it('clears errors on retry and distinguishes a real zero', () => {
    const fixture = open();
    http.expectOne(url).flush({}, {status:503, statusText:'Unavailable'});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('دریافت موجودی ناموفق بود');
    fixture.nativeElement.querySelector('section button.underline').click();
    http.expectOne(url).flush({...base, balance:'0'});
    fixture.detectChanges();
    expect(fixture.componentInstance.currentWalletBalance()).toBe(0n);
    expect(fixture.nativeElement.querySelector('input').disabled).toBeFalse();
  });
});
