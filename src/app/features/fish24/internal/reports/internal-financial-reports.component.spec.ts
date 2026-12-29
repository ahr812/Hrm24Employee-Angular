import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideHighcharts } from 'highcharts-angular';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { FinancialReport, InternalFinancialReportsComponent } from './internal-financial-reports.component';

const url = '/api/internal/reports/financial';
const bounds = { current: { start: '1404/01/01', end: '1404/01/02' },
  previous: { start: '1403/12/01', end: '1403/12/30' } };
const monthly = { selectedYear: 1404, previousYear: 1403, selected: ['1200', ...Array(11).fill(null)],
  previous: [...Array(11).fill('0'), '100'] };
const report: FinancialReport = {
  today: '1404/01/02', years: [1404, 1403],
  invoiceCount: { current: 3, previous: 2, bounds }, invoiceAmount: { current: '1200', previous: '100', bounds },
  paidDistributions: monthly, formalInvoices: monthly, undated: { count: 1, amount: '27.125' },
  paymentAudit: { verified: 2, multipleDebits: 1, duplicatePages: 0, incomplete: 1, missingDebit: 1, free: 2,
    unverifiedDebit: 0, unverifiedOwner: 0, unpaid: 1, mismatches: 1 }
};

describe('Internal financial reports', () => {
  let http: HttpTestingController;
  const save = jasmine.createSpy('saveFilters');

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      provideHighcharts({ instance: () => import('highcharts/esm/highcharts').then(module => module.default) }),
      { provide: InternalListPreferencesService, useValue: {
        loadFilters: () => ({ invoiceCountPeriod: 'month', invoiceAmountPeriod: 'month',
          paidDistributionYear: 1404, formalInvoiceYear: 1404 }), saveFilters: save
      } }
    ] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function load(data = report) {
    const fixture = TestBed.createComponent(InternalFinancialReportsComponent);
    const request = http.expectOne(r => r.url === url);
    expect(request.request.params.get('invoiceCountPeriod')).toBe('month');
    request.flush(data);
    fixture.detectChanges();
    return fixture;
  }

  it('keeps the two periods and two annual selectors independent, cancels stale requests and persists selection', () => {
    const fixture = load();
    const page = fixture.componentInstance;
    page.setPeriod('invoiceCount', 'day');
    const obsolete = http.expectOne(req => req.params.get('invoiceCountPeriod') === 'day');
    page.setPeriod('invoiceAmount', 'all');
    expect(obsolete.cancelled).toBeFalse();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('[aria-busy=true]').length).toBe(2);
    http.expectOne(req => req.params.get('invoiceAmountPeriod') === 'all').flush(report);
    fixture.detectChanges();
    obsolete.flush({...report, invoiceCount:{...report.invoiceCount, current:7},
      invoiceAmount:{...report.invoiceAmount, current:'666'}});
    expect(page.invoiceCount()?.current).toBe(7);
    expect(page.invoiceAmount()?.current).toBe('1200');
    const selectors = fixture.nativeElement.querySelectorAll('select');
    selectors[0].value = '1403';
    selectors[0].dispatchEvent(new Event('change'));
    const request = http.expectOne(req => req.params.get('paidDistributionYear') === '1403');
    expect(request.request.params.get('formalInvoiceYear')).toBe('1404');
    expect(request.request.params.get('invoiceCountPeriod')).toBe('day');
    const invoiceChart = page.formalInvoiceChart();
    request.flush({...report, paidDistributions:{...monthly, selectedYear:1403}});
    expect(page.paidDistribution()?.selectedYear).toBe(1403);
    expect(page.formalInvoiceChart()).toBe(invoiceChart);
    expect(save).toHaveBeenCalledWith('internal-financial-reports-dashboard', page.preferences());
  });

  it('restores both native year selections when the charts are rebuilt and after reload', () => {
    const prefs = TestBed.inject(InternalListPreferencesService);
    const years = [1405, 1404, 1403];
    const current = { ...monthly, selectedYear: 1405, previousYear: 1404 };
    const previous = { ...monthly, selectedYear: 1404, previousYear: 1403 };
    const older = { ...monthly, selectedYear: 1403, previousYear: 1402, selected: Array(12).fill('900') };
    const first = { ...report, years, paidDistributions: current, formalInvoices: current };
    const restored = { ...first, paidDistributions: previous, formalInvoices: older };
    spyOn(prefs, 'loadFilters').and.returnValue({
      invoiceCountPeriod: 'month', invoiceAmountPeriod: 'month', paidDistributionYear: 1405, formalInvoiceYear: 1405
    });
    const fixture = load(first);
    const check = (root: HTMLElement, expected: string[]) => {
      const selects = Array.from(root.querySelectorAll('select'));
      expect(selects.map(select => select.value)).toEqual(expected);
      expect(selects.map(select => select.selectedOptions[0].value)).toEqual(expected);
      return selects;
    };
    const change = (select: HTMLSelectElement, value: string) => {
      select.value = value;
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    const request = (paid: string, invoices: string) => http.expectOne(req =>
      req.url === url && req.params.get('paidDistributionYear') === paid && req.params.get('formalInvoiceYear') === invoices);
    change(check(fixture.nativeElement, ['1405', '1405'])[0], '1404');
    request('1404', '1405').flush({ ...first, paidDistributions: previous });
    fixture.detectChanges();
    change(check(fixture.nativeElement, ['1404', '1405'])[1], '1403');
    request('1404', '1403').flush(restored);
    fixture.detectChanges();
    check(fixture.nativeElement, ['1404', '1403']);
    expect(fixture.componentInstance.paidDistributionChart().series![1].name).toBe('سال ۱٬۴۰۴');
    expect(fixture.componentInstance.formalInvoiceChart().series![1].name).toBe('سال ۱٬۴۰۳');
    const saved = save.calls.mostRecent().args[1];
    expect(saved).toEqual(fixture.componentInstance.preferences());
    fixture.destroy();
    (prefs.loadFilters as jasmine.Spy).and.returnValue(saved);
    const reloaded = TestBed.createComponent(InternalFinancialReportsComponent);
    request('1404', '1403').flush(restored);
    reloaded.detectChanges();
    check(reloaded.nativeElement, ['1404', '1403']);
  });

  it('keeps undated amounts separate, six discounts deferred and unobserved months null', () => {
    const fixture = load();
    expect(fixture.nativeElement.querySelectorAll('.deferred-card').length).toBe(6);
    expect(fixture.nativeElement.textContent).toContain('۲۷٫۱۲۵ ریال');
    expect(fixture.nativeElement.textContent).toContain('چند برداشت');
    const options = fixture.componentInstance.paidDistributionChart();
    const data = (options.series![1] as unknown as { data: (number | null)[] }).data;
    expect(data).toEqual([1200, ...Array(11).fill(null)]);
    const tooltip = options.tooltip!.formatter as Function;
    const value = tooltip.call({ x: 'فروردین', points: [{ series: { name: '۱۴۰۴' }, y: 1200 }] });
    expect(value).toContain('۱٬۲۰۰ ریال');
    expect(value).toContain('dir="rtl"');
  });

  it('prints precise amounts and never plots lossy series or an unavailable payment as zero', () => {
    const value = '9007199254740993.125';
    const fixture = load({ ...report, invoiceAmount: { ...report.invoiceAmount, current: value },
      formalInvoices: { ...monthly, selected: [value, ...Array(11).fill(null)] },
      paidDistributions: null, paymentAudit: null });
    expect(fixture.nativeElement.textContent).toContain('۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳٫۱۲۵ ریال');
    expect(fixture.nativeElement.textContent).toContain('روند پرداخت فعلاً ناموجود');
    expect(fixture.nativeElement.querySelectorAll('.monthly-chart').length).toBe(0);
    expect(fixture.componentInstance.invoiceAmountChart()).toEqual({});
    expect(fixture.componentInstance.formalInvoiceChart()).toEqual({});
  });

  it('does not use demo data on failure', () => {
    const fixture = TestBed.createComponent(InternalFinancialReportsComponent);
    http.expectOne(r => r.url === url).flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain('دریافت گزارش');
    expect(fixture.nativeElement.querySelector('.metric')).toBeNull();
  });
});
