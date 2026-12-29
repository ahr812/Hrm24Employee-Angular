import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideHighcharts } from 'highcharts-angular';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import type { UserReport } from './internal-user-reports.component';
import { FISH24_USER_REPORT_PERIOD_DEFAULTS, InternalUserReportsComponent, validateFish24UserReportPeriods } from './internal-user-reports.component';

describe('InternalUserReports period preferences', () => {
  it('restores four independent valid period values', () => {
    expect(validateFish24UserReportPeriods({ employerRegistrations: 'day', employeeRegistrations: 'week', uploadedFiles: 'year', uploadedBytes: 'all' })).toEqual({ employerRegistrations: 'day', employeeRegistrations: 'week', uploadedFiles: 'year', uploadedBytes: 'all' });
  });

  it('rejects malformed or obsolete preferences', () => {
    expect(validateFish24UserReportPeriods({ ...FISH24_USER_REPORT_PERIOD_DEFAULTS, uploadedBytes: 'quarter' })).toBeNull();
    expect(validateFish24UserReportPeriods(null)).toBeNull();
  });
});

describe('InternalUserReports chart rendering', () => {
  let http: HttpTestingController;
  const url = '/api/internal/reports/users';
  const metric = {
    current: 8, previous: 3, omittedRecordCount: 0,
    bounds: { current: { start: '1404/01/01', end: '1404/01/12' },
      previous: { start: '1403/12/01', end: '1403/12/30' } }
  };
  const report: UserReport = {
    today: '1404/01/12',
    metrics: { employerRegistrations: metric, employeeRegistrations: metric, uploadedFiles: metric,
      uploadedBytes: { ...metric, current: null, previous: null, omittedRecordCount: 8 } },
    identities: { employer: { records: 10, inactive: 1, duplicateGroups: 1, ambiguousRecords: 2 },
      employee: { records: 15, inactive: 0, duplicateGroups: 0, ambiguousRecords: 0 } },
    history: { employerAccounts: 3 }, coverage: null, unverifiedOwners: 1
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [InternalUserReportsComponent],
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: InternalListPreferencesService, useValue: {
          loadFilters: (_: string, defaults: unknown) => defaults, saveFilters: jasmine.createSpy('saveFilters')
        } },
        provideRouter([]),
        provideHighcharts({ instance: () => import('highcharts/esm/highcharts').then(module => module.default) })
      ]
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function load(data = report) {
    const fixture = TestBed.createComponent(InternalUserReportsComponent);
    const req = http.expectOne(r => r.url === url);
    expect(req.request.params.get('uploadedBytes')).toBe('month');
    req.flush(data);
    return fixture;
  }

  it('keeps chart options stable between change-detection passes and only replaces them when their metric changes', () => {
    const fixture = load();
    const component = fixture.componentInstance;
    const employerOptions = component.employerChartOptions();
    expect(component.employerChartOptions()).toBe(employerOptions);
    fixture.detectChanges();
    expect(component.employerChartOptions()).toBe(employerOptions);

    component.setPeriod('employerRegistrations', 'day');
    const request = http.expectOne(req => req.params.get('employerRegistrations') === 'day');
    expect(request.request.params.get('employeeRegistrations')).toBe('month');
    request.flush({ ...report, metrics: { ...report.metrics, employerRegistrations: { ...metric, current: 1 } } });
    expect(component.employerChartOptions()).not.toBe(employerOptions);
    expect(component.selectedPeriod('employerRegistrations')).toBe('day');
    expect(component.selectedPeriod('employeeRegistrations')).toBe('month');
  });

  it('builds numeric, visually distinct current and previous columns', () => {
    const component = load().componentInstance;
    const options = component.employerChartOptions();
    const data = (options.series?.[0] as unknown as { readonly data: readonly { readonly y: number; readonly color: string }[] }).data;
    expect(data.length).toBe(2);
    expect(data.every(point => typeof point.y === 'number' && point.y > 0)).toBeTrue();
    expect(data[0].color).toBe('#94a3b8');
    expect(data[1].color).toBe('#0f8fa8');
  });

  it('uses naturally measured RTL HTML tooltips for comparison and coverage charts', () => {
    const component = load({ ...report, coverage: { totalEmployees: 15, employeesWhoReceivedDocuments: 14,
      employeesWithActiveDocuments: 12, employeesWithoutActiveDocuments: 3 } }).componentInstance;
    const comparisonTooltip = component.employerChartOptions().tooltip!;
    const coverageTooltip = component.coverageChart().tooltip!;
    expect(comparisonTooltip.useHTML).toBeTrue();
    expect(coverageTooltip.useHTML).toBeTrue();
    expect((comparisonTooltip.style as Record<string, unknown>)['whiteSpace']).toBe('nowrap');
    expect((coverageTooltip.style as Record<string, unknown>)['direction']).toBe('rtl');

    const comparisonMarkup = (comparisonTooltip.formatter as Function).call({ key: 'دوره قبل', y: 123456 }, comparisonTooltip) as string;
    const coverageMarkup = (coverageTooltip.formatter as Function).call({ key: 'دارای سند فعال', y: 12 }, coverageTooltip) as string;
    expect(comparisonMarkup).toContain('<div dir="rtl"');
    expect(comparisonMarkup).toContain('display:inline-grid');
    expect(comparisonMarkup).not.toContain('<br');
    expect(coverageMarkup).toContain('دارای سند فعال');
    expect(coverageMarkup).toContain('۱۲');
  });

  it('renders the three known comparison charts and keeps unavailable sizes and coverage explicit', async () => {
    const fixture = load();
    fixture.nativeElement.style.display = 'block';
    fixture.nativeElement.style.width = '1200px';
    fixture.detectChanges();
    await fixture.whenStable();
    let hosts: HTMLElement[] = [];
    for (let attempt = 0; attempt < 50; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 20));
      fixture.detectChanges();
      hosts = Array.from(fixture.nativeElement.querySelectorAll('.report-card .chart:not(.chart--coverage):not(.chart-empty)')) as HTMLElement[];
      if (hosts.length === 3 && hosts.every(host => host.querySelector('.highcharts-point'))) break;
    }
    expect(hosts.length).toBe(3);
    expect(fixture.nativeElement.textContent).toContain('ناموجود');
    expect(fixture.nativeElement.textContent).toContain('تعداد اشخاص یکتا مشخص نیست');
    expect(fixture.nativeElement.textContent).not.toContain('۰ MB');
    for (const host of hosts) {
      const marks = Array.from(host.querySelectorAll<SVGGraphicsElement>('.highcharts-point'));
      expect(marks.length).toBeGreaterThan(0);
      expect(marks.some(mark => mark.getBBox().height > 1 && getComputedStyle(mark).opacity !== '0')).toBeTrue();
    }
  });

  it('keeps credits clear of the horizontal labels at mobile width in both themes', async () => {
    const fixture = load();
    const root: HTMLElement = fixture.nativeElement;
    root.style.width = '390px';
    fixture.detectChanges();
    await fixture.whenStable();
    const charts = Array.from(root.querySelectorAll<HTMLElement>('.chart:not(.chart-empty)'));
    expect(charts.length).toBe(3);
    for (let attempt = 0; attempt < 50 && !charts.every(chart => chart.querySelector('.highcharts-credits')); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 20));
      fixture.detectChanges();
    }
    for (const dark of [false, true]) {
      root.classList.toggle('dark', dark);
      await new Promise(resolve => requestAnimationFrame(() => resolve(undefined)));
      for (const chart of charts) {
        const credit = chart.querySelector<SVGTextElement>('.highcharts-credits')!;
        const labels = Array.from(chart.querySelectorAll<SVGTextElement>('.highcharts-xaxis-labels text'));
        expect(credit.textContent).toContain('Highcharts');
        expect(labels.length).toBe(2);
        const rect = credit.getBoundingClientRect();
        expect(rect.width).toBeGreaterThan(0);
        for (const label of labels) {
          expect(rect.top).toBeGreaterThanOrEqual(label.getBoundingClientRect().bottom);
          expect(getComputedStyle(label).fill).toBe(dark ? 'rgb(203, 213, 225)' : 'rgb(100, 116, 139)');
        }
      }
    }
  });

  it('preserves independent chart hosts through a failed reload and a retry', () => {
    const fixture = load();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const hosts = root.querySelectorAll('[highchartsChart]');
    const previous = fixture.componentInstance.employeeChartOptions();
    fixture.componentInstance.setPeriod('employerRegistrations', 'week');
    fixture.detectChanges();
    expect(root.querySelectorAll('[aria-busy=true]').length).toBe(1);
    expect(root.querySelectorAll('[highchartsChart]')[0]).toBe(hosts[0]);
    http.expectOne(r => r.url === url).flush({}, { status: 503, statusText:'Unavailable' });
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('دریافت گزارش');
    expect(root.querySelectorAll('[inert]').length).toBe(1);
    expect(root.querySelectorAll('[highchartsChart]')[1]).toBe(hosts[1]);
    root.querySelector<HTMLButtonElement>('[role=alert] button')!.click();
    http.expectOne(r => r.url === url).flush({...report, metrics:{...report.metrics,
      employerRegistrations:{...metric,current:42}, employeeRegistrations:{...metric,current:99}}});
    fixture.detectChanges();
    expect(fixture.componentInstance.employerMetric()?.current).toBe(42);
    expect(fixture.componentInstance.employeeMetric()?.current).toBe(8);
    expect(fixture.componentInstance.employeeChartOptions()).toBe(previous);
    expect(root.querySelectorAll('[highchartsChart]')[1]).toBe(hosts[1]);
    expect(root.querySelector('[role=alert]')).toBeNull();
  });

  it('cancels stale requests, keeps independent periods and shows failures without a demo fallback', () => {
    const fixture = TestBed.createComponent(InternalUserReportsComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('report-panel[aria-busy=true]').length).toBe(4);
    const first = http.expectOne(r => r.url === url);
    fixture.componentInstance.setPeriod('uploadedFiles', 'week');
    expect(first.cancelled).toBeTrue();
    const second = http.expectOne(r => r.url === url);
    expect(second.request.params.get('uploadedFiles')).toBe('week');
    expect(second.request.params.get('uploadedBytes')).toBe('month');
    second.flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain('دریافت گزارش');
    expect(fixture.nativeElement.querySelector('.snapshot-card')).toBeNull();
  });
});
