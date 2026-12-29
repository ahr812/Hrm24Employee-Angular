import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideHighcharts } from 'highcharts-angular';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { InternalTicketReportsComponent, validateTicketReportPeriod } from './internal-ticket-reports.component';

describe('InternalTicketReportsComponent preferences', () => {
  it('restores every supported period', () => { for(const period of ['day','week','month','year','all'] as const) expect(validateTicketReportPeriod({period})).toBe(period); });
  it('safely rejects malformed and obsolete preferences', () => { expect(validateTicketReportPeriod(null)).toBeNull(); expect(validateTicketReportPeriod({period:'quarter'})).toBeNull(); expect(validateTicketReportPeriod({period:3})).toBeNull(); });
});

describe('Internal ticket reports API', () => {
  const url = '/api/internal/reports/tickets';
  const report = {
    today: '1404/01/01', unknownStatus: 0,
    created: { current: 3, previous: 2, bounds: { current: { start: '1404/01/01', end: '1404/01/01' },
      previous: { start: '1403/12/01', end: '1403/12/30' } } },
    statuses: { needsReview: 2, answered: 20, closed: 16, total: 38 }
  };
  let http: HttpTestingController;
  const save = jasmine.createSpy('saveFilters');

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      provideHighcharts({ instance: () => import('highcharts/esm/highcharts').then(module => module.default) }),
      { provide: InternalListPreferencesService, useValue: {
        loadFilters: (_: string, defaults: unknown) => defaults, saveFilters: save
      } }
    ] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function load(data = report) {
    const fixture = TestBed.createComponent(InternalTicketReportsComponent);
    http.expectOne(url + '?period=month').flush(data);
    fixture.detectChanges();
    return fixture;
  }

  it('renders the original status partition and Persian date ranges independently of the period', () => {
    const fixture = load();
    const page = fixture.componentInstance;
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('۱۴۰۳/۱۲/۰۱ تا ۱۴۰۳/۱۲/۳۰');
    expect(Array.from(root.querySelectorAll('.snapshot-value'), el => el.textContent?.trim())).toEqual(['۲', '۲۰', '۱۶']);
    const chart = page.statusChart();
    const series = chart.series![0] as unknown as { data: { y: number }[] };
    expect(series.data.map(item => item.y)).toEqual([2, 20, 16]);
    const tooltip = chart.tooltip!.formatter as Function;
    expect(tooltip.call({ key: 'بسته شده', y: 16 })).toContain('۱۶');
    page.setPeriod('all');
    http.expectOne(url + '?period=all').flush({ ...report,
      created: { current: 38, previous: null, bounds: { current: { start: null, end: report.today }, previous: null } } });
    fixture.detectChanges();
    expect(save).toHaveBeenCalledWith('internal-ticket-reports-dashboard-period', { period: 'all' });
    expect(root.querySelector('.metric-value--previous')).toBeNull();
    expect(root.querySelector('.metric-value strong')?.textContent).toContain('۳۸');
    expect(page.statusChart().series).toEqual(chart.series);
  });

  it('keeps the donut for existing tickets even when both creation periods are empty', () => {
    const fixture = load({ ...report, created: { ...report.created, current: 0, previous: 0 } });
    expect(fixture.nativeElement.querySelector('.chart-empty')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.chart--status:not(.chart-empty)')).toBeTruthy();
  });

  it('does not present an incomplete partition as a full donut or create fake counts', () => {
    const fixture = load({ ...report, unknownStatus: 1, statuses: { ...report.statuses, total: 39 } });
    expect(fixture.nativeElement.textContent).toContain('وضعیت نامشخص');
    expect(fixture.componentInstance.statusChart()).toEqual({});
    expect(fixture.nativeElement.querySelector('.chart--status')).toBeNull();
  });

  it('keeps the period controls during a delayed day request and retries the same period after failure', () => {
    const fixture = load();
    const root: HTMLElement = fixture.nativeElement;
    const chart = root.querySelector('[highchartsChart]');
    const status = root.querySelector('.chart--status');
    const buttons = root.querySelectorAll<HTMLButtonElement>('.period-control button');
    expect(buttons.length).toBe(5);
    buttons[0].click();
    fixture.detectChanges();
    const day = http.expectOne(url + '?period=day');
    expect(root.querySelector('[role=status]')?.textContent).toContain('در حال دریافت');
    expect(root.querySelector('[highchartsChart]')).toBe(chart);
    expect(root.querySelector('.chart--status')).toBe(status);
    expect(root.querySelector('report-panel [inert]')).toBeTruthy();
    expect(root.querySelectorAll('.period-control button').length).toBe(5);
    buttons[1].click();
    fixture.detectChanges();
    expect(day.cancelled).toBeTrue();
    http.expectOne(url + '?period=week').flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('دریافت گزارش');
    expect(root.querySelector('[highchartsChart]')).toBe(chart);
    expect(root.querySelector('.chart--status')).toBe(status);
    expect(root.querySelector('report-panel [inert]')).toBeTruthy();
    expect(root.querySelector('.period-active')).toBe(buttons[1]);
    buttons[1].click();
    http.expectOne(url + '?period=week').flush({ ...report, created: { ...report.created, current: 6, previous: 9 } });
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')).toBeNull();
    expect(root.querySelector('.metric-value strong')?.textContent).toBe('۶');
    expect(root.querySelector('.metric-value--previous strong')?.textContent).toBe('۹');
    expect(root.querySelector('.chart--status')).toBeTruthy();
  });
});
