import {HttpClient} from '@angular/common/http';
import {Subscription, timeout} from 'rxjs';
import {Component,DestroyRef,computed,inject,signal} from '@angular/core';
import {NgTemplateOutlet} from '@angular/common';
import type * as Highcharts from 'highcharts';
import {HighchartsChartDirective} from 'highcharts-angular';
import {FISH24_REPORT_PERIODS,Fish24ReportPeriod} from '../../../../core/fish24/reports/fish24-report-calendar';
import type {Fish24GeneralMetricId} from '../../../../core/fish24/reports/fish24-general-reports.service';
import {InternalListPreferencesService} from '../../../../shared/ui/data-list/internal-list-preferences.service';
import {IconComponent} from '../../../../shared/ui/icon/icon.component';

interface DateRange { start: string | null; end: string; }
interface Comparison {
  current: number | null;
  previous: number | null;
  omittedRecordCount: number | null;
  bounds: { current: DateRange; previous: DateRange | null };
}
type GeneralReport = Record<Fish24GeneralMetricId, Comparison> & {
  today: string;
  comments: { total: number; approved: number; unapproved: number; unknown: number };
};

export interface GeneralReportPreferences{readonly activeNews:Fish24ReportPeriod;
readonly views:Fish24ReportPeriod;
readonly likes:Fish24ReportPeriod;
readonly manualSms:Fish24ReportPeriod;}
export const GENERAL_DEFAULTS:GeneralReportPreferences={activeNews:'month',views:'month',likes:'month',manualSms:'month'};const LIST_ID='internal-general-reports-periods';const VALID=new Set(FISH24_REPORT_PERIODS.map(item=>item.id));const TOOLTIP:Highcharts.TooltipOptions={useHTML:true,padding:10,borderRadius:8,borderWidth:1,borderColor:'#475569',backgroundColor:'rgba(15,23,42,.96)',shadow:false,style:{color:'#f8fafc',fontFamily:'Vazirmatn',fontSize:'12px',direction:'rtl',textAlign:'right',whiteSpace:'nowrap'}};
const safe=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));const tip=(title:string,value:number)=>`<div dir="rtl" style="display:inline-grid;gap:2px;white-space:nowrap;text-align:right;line-height:1.7"><strong>${safe(title)}</strong><span>${value.toLocaleString('fa-IR')} مورد</span></div>`;
export function validateGeneralPreferences(value:unknown):GeneralReportPreferences|null{if(!value||typeof value!=='object')return null;const candidate=value as Partial<GeneralReportPreferences>;return(['activeNews','views','likes','manualSms'] as const).every(key=>VALID.has(candidate[key] as Fish24ReportPeriod))?candidate as GeneralReportPreferences:null;}

@Component({selector:'app-internal-general-reports',standalone:true,imports:[HighchartsChartDirective,IconComponent,NgTemplateOutlet],template:`
<main class="mx-auto max-w-[95%] space-y-5 animate-fade-in-up" dir="rtl"><header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div class="flex items-center gap-3"><span class="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><ui-icon name="bar-chart-2" [size]="25"/></span><div><h1 class="text-2xl font-black dark:text-slate-100 sm:text-3xl">گزارشات عمومی</h1><p class="mt-1 text-sm text-muted">اخبار، تعاملات ثبت‌شده، دیدگاه‌ها و پیامک‌های دستی داخلی</p></div></div><span class="w-fit rounded-full border border-warning/30 bg-warning/10 px-3 py-1.5 text-xs font-bold text-warning">@if(report()){تا {{displayDate()}}}@else{گزارشات عمومی}</span></header>
@if(error()){<p role="alert" class="text-danger">دریافت گزارش ناموفق بود. برای تلاش دوباره یک بازه را انتخاب کنید.</p>}@else if(!report()){<p role="status">در حال دریافت گزارش…</p>}
<section class="space-y-3" aria-labelledby="general-comparison"><div class="section-title"><ui-icon name="bar-chart-2" [size]="20"/><h2 id="general-comparison">شاخص‌های دوره‌ای</h2></div><div class="grid gap-4 xl:grid-cols-2">
<ng-container [ngTemplateOutlet]="card" [ngTemplateOutletContext]="{id:'activeNews',title:'تعداد اخبار فعال',note:'اخبار فعال فعلی، گروه‌بندی‌شده با تاریخ ایجاد اولیه',metric:activeNews(),chart:activeNewsChart()}"/>
<ng-container [ngTemplateOutlet]="card" [ngTemplateOutletContext]="{id:'views',title:'تعداد بازدید اخبار',note:'همه رویدادهای بازدید بر اساس زمان وقوع؛ نه بازدیدکننده یکتا',metric:views(),chart:viewsChart()}"/>
<ng-container [ngTemplateOutlet]="card" [ngTemplateOutletContext]="{id:'likes',title:'تعداد لایک اخبار',note:'رویدادهای لایک ثبت‌شده بر اساس زمان وقوع',metric:likes(),chart:likesChart()}"/>
<ng-container [ngTemplateOutlet]="card" [ngTemplateOutletContext]="{id:'manualSms',title:'پیامک‌های دستی ارسالی',note:'یک پیام ثبت‌شده برای هر گیرنده؛ بدون OTP و اعلان خودکار',metric:sms(),chart:smsChart()}"/>
</div></section>
<section class="space-y-3" aria-labelledby="comments-heading"><div class="section-title"><ui-icon name="message-circle" [size]="20"/><div><h2 id="comments-heading">وضعیت فعلی دیدگاه‌ها — همهٔ دیدگاه‌ها</h2><p class="mt-1 text-xs font-medium text-muted">وضعیت فعلی مستقل از بازه است و پاسخ‌ها دیدگاه جداگانه نیستند.</p></div></div>
@if(report(); as data){<div class="grid gap-3 sm:grid-cols-2"><article class="snapshot"><span class="dot bg-success"></span><div><strong>{{number(data.comments.approved)}}</strong><p>دیدگاه‌های تأییدشده</p></div></article><article class="snapshot"><span class="dot bg-warning"></span><div><strong>{{number(data.comments.unapproved)}}</strong><p>دیدگاه‌های تأییدنشده</p></div></article></div><article class="report-card grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-center"><div><h3 class="card-title">توزیع وضعیت فعلی دیدگاه‌ها</h3><p class="mt-1 text-xs text-muted">مجموع: {{number(data.comments.total)}} دیدگاه</p><div class="mt-4 space-y-2"><div class="legend"><span class="dot bg-success"></span><span>تأییدشده</span><b>{{number(data.comments.approved)}}</b></div><div class="legend"><span class="dot bg-warning"></span><span>تأییدنشده</span><b>{{number(data.comments.unapproved)}}</b></div></div></div>@if(data.comments.unknown){<p role="status">وضعیت {{number(data.comments.unknown)}} دیدگاه نامشخص است. نمودار کامل در دسترس نیست.</p>}@else if(data.comments.total){<div highchartsChart [options]="commentChart()" (chartInstance)="watch($event)" class="chart" aria-label="نمودار توزیع دیدگاه‌های تأییدشده و تأییدنشده"></div>}@else{<div class="chart empty">دیدگاهی وجود ندارد.</div>}</article>} </section>
<ng-template #card let-id="id" let-title="title" let-note="note" let-metric="metric" let-chart="chart"><article class="report-card min-w-0"><div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><h3 class="card-title">{{title}}</h3><p class="mt-1 text-xs leading-5 text-muted">{{note}}</p></div><div class="period" role="group" [attr.aria-label]="'دوره '+title">@for(item of periods;track item.id){<button type="button" [class.active]="selected(id)===item.id" (click)="setPeriod(id,item.id)">{{item.label}}</button>}</div></div>@if(metric){
@if(metric.current===null){<div class="chart empty p-3">آمار پیامک دستی ناموجود است. منشأ دستی یا خودکار ارسال‌ها ثبت نشده است.</div>}
@else{
@if(metric.omittedRecordCount){<p class="text-sm text-warning">{{number(metric.omittedRecordCount)}} خبر بدون تاریخ ایجاد در شمارش دوره‌ای نیامده است.</p>}
<div class="mt-4 grid grid-cols-2 gap-2" [class.grid-cols-1]="metric.previous===null"><div class="metric"><span>{{metric.previous===null?'کل تا امروز':'دوره جاری'}}</span><strong>{{number(metric.current)}}</strong><small>{{range(metric.bounds.current)}}</small></div>@if(metric.previous!==null){<div class="metric previous"><span>دوره قبل</span><strong>{{number(metric.previous)}}</strong><small>{{range(metric.bounds.previous)}}</small></div>}</div>@if(metric.current>0||(metric.previous??0)>0){<div highchartsChart [options]="chart" (chartInstance)="watch($event)" class="chart" [attr.aria-label]="'نمودار مقایسه‌ای '+title"></div>}@else{<div class="chart empty">داده‌ای برای بازهٔ انتخابی وجود ندارد.</div>}}}</article></ng-template></main>`,styles:[`:host{--report-chart-label:#64748b}:host-context(.dark){--report-chart-label:#cbd5e1}.section-title{display:flex;align-items:center;gap:.5rem;color:rgb(var(--color-primary));font-weight:900;font-size:1.1rem}.report-card,.snapshot{border:1px solid rgb(var(--color-border));border-radius:1rem;background:rgb(var(--color-surface));padding:1rem}:host-context(.dark) .report-card,:host-context(.dark) .snapshot{border-color:#334155;background:#1e293b}.card-title{font-weight:900}:host-context(.dark) .card-title{color:#f1f5f9}.period{display:flex;overflow-x:auto;border:1px solid rgb(var(--color-border));border-radius:.65rem;padding:.15rem}.period button{min-width:2.45rem;border-radius:.5rem;padding:.35rem .5rem;font-size:.7rem;font-weight:800;color:rgb(var(--color-muted))}.period button.active{background:rgb(var(--color-primary));color:white}.metric{border-radius:.75rem;background:rgb(var(--color-primary)/.06);padding:.65rem}.metric span,.metric small{display:block;font-size:.65rem;color:rgb(var(--color-muted))}.metric strong,.snapshot strong{display:block;font-size:1.25rem;font-weight:900;direction:ltr;text-align:right}:host-context(.dark) .metric strong,:host-context(.dark) .snapshot strong{color:#f8fafc}.previous{background:#94a3b81c}.chart{display:block;width:100%;height:235px;margin-top:.5rem}.empty{display:flex;align-items:center;justify-content:center;border:1px dashed rgb(var(--color-border));border-radius:.75rem;color:rgb(var(--color-muted));font-size:.75rem}.snapshot{display:flex;align-items:center;gap:.75rem}.snapshot p{font-size:.78rem;font-weight:800;color:rgb(var(--color-muted))}.dot{height:.7rem;width:.7rem;flex:none;border-radius:999px}.legend{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:.5rem;border:1px solid rgb(var(--color-border));border-radius:.75rem;padding:.65rem;font-size:.78rem;color:rgb(var(--color-muted))}:host-context(.dark) .legend{border-color:#334155}.legend b{color:rgb(var(--color-foreground))}:host-context(.dark) .legend b{color:#f8fafc}@media(min-width:640px){.report-card{padding:1.25rem}.chart{height:250px}}`]})
export class InternalGeneralReportsComponent{private readonly http = inject(HttpClient);
private request?: Subscription;
readonly report = signal<GeneralReport | null>(null);
readonly error = signal(false);
private readonly stored=inject(InternalListPreferencesService);
private readonly destroyRef=inject(DestroyRef);
private readonly observers=new Map<Highcharts.Chart,ResizeObserver>();
readonly periods=FISH24_REPORT_PERIODS;
readonly preferences=signal(this.stored.loadFilters(LIST_ID,GENERAL_DEFAULTS,validateGeneralPreferences));
readonly activeNews = computed(() => this.report()?.activeNews);
readonly views = computed(() => this.report()?.views);
readonly likes = computed(() => this.report()?.likes);
readonly sms = computed(() => this.report()?.manualSms);
readonly displayDate = computed(() => this.localDate(this.report()?.today ?? ''));
readonly activeNewsChart = computed(() => this.chart('تعداد اخبار فعال', this.activeNews()));
readonly viewsChart = computed(() => this.chart('تعداد بازدید اخبار', this.views()));
readonly likesChart = computed(() => this.chart('تعداد لایک اخبار', this.likes()));
readonly smsChart = computed(() => this.chart('پیامک‌های دستی ارسالی', this.sms()));
readonly commentChart = computed(() => this.pie());
constructor(){
  this.load();
  this.destroyRef.onDestroy(() => this.request?.unsubscribe());
this.destroyRef.onDestroy(()=>{this.observers.forEach(o=>o.disconnect());this.observers.clear();});}
selected(id:Fish24GeneralMetricId):Fish24ReportPeriod{return this.preferences()[id];}
setPeriod(id:Fish24GeneralMetricId,period:Fish24ReportPeriod):void{if(!VALID.has(period))return;const next={...this.preferences(),[id]:period};this.preferences.set(next);this.stored.saveFilters(LIST_ID,next);
  this.load();
}

private load(): void {
  this.request?.unsubscribe();
  this.report.set(null);
  this.error.set(false);
  this.observers.forEach(observer => observer.disconnect());
  this.observers.clear();
  this.request = this.http.get<GeneralReport>('/api/internal/reports/general', {
    params: {...this.preferences()},
  }).pipe(timeout(15000)).subscribe({
    next: data => this.report.set(data),
    error: () => this.error.set(true),
  });
}

private localDate(value: string): string {
  return value.replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);
}

range(value: DateRange | null): string {
  if (!value) return '';
  const end = this.localDate(value.end);
  return value.start ? this.localDate(value.start) + ' تا ' + end : 'تا ' + end;
}
number(value:number):string{return new Intl.NumberFormat('fa-IR').format(value);}
watch(chart:Highcharts.Chart):void{if(this.observers.has(chart)||typeof ResizeObserver==='undefined')return;const observer=new ResizeObserver(()=>chart.reflow());observer.observe(chart.container.parentElement??chart.container);this.observers.set(chart,observer);}
private chart(title:string,metric?: Comparison):Highcharts.Options{
if (!metric || metric.current === null) return {};
const data=metric.previous===null?[{y:metric.current,color:'#0f8fa8'}]:[{y:metric.previous,color:'#94a3b8'},{y:metric.current,color:'#0f8fa8'}];const categories=metric.previous===null?['کل تا امروز']:['دوره قبل','دوره جاری'];return{chart:{type:'column',backgroundColor:'transparent',animation:false,spacingBottom:24},title:{text:undefined},credits:{enabled:true},legend:{enabled:false},xAxis:{categories,labels:{style:{fontFamily:'Vazirmatn',color:'var(--report-chart-label)'}}},yAxis:{min:0,allowDecimals:false,title:{text:'تعداد',style:{fontFamily:'Vazirmatn',color:'var(--report-chart-label)'}},labels:{style:{fontFamily:'Vazirmatn',color:'var(--report-chart-label)'}}},tooltip:{...TOOLTIP,formatter:function(){return tip(String(this.key),this.y??0);}},accessibility:{enabled:true,description:`مقایسه ${title} در دوره جاری و قبلی.`},plotOptions:{column:{animation:false,borderRadius:5,maxPointWidth:58,dataLabels:{enabled:true,formatter:function(){return(this.y??0).toLocaleString('fa-IR');},style:{fontFamily:'Vazirmatn',textOutline:'none',color:'var(--report-chart-label)'}}}},series:[{type:'column',name:title,data}]};}
private pie():Highcharts.Options{const c=this.report()?.comments;
if (!c || c.unknown || !c.total) return {};
return{chart:{type:'pie',backgroundColor:'transparent',animation:false,spacingBottom:24},title:{text:undefined},credits:{enabled:true},legend:{enabled:false},tooltip:{...TOOLTIP,formatter:function(){return tip(String(this.key),this.y??0);}},accessibility:{enabled:true,description:'توزیع وضعیت فعلی دیدگاه‌ها.'},plotOptions:{pie:{animation:false,innerSize:'58%',borderWidth:2,borderColor:'transparent',dataLabels:{enabled:true,formatter:function(){return`${this.key}: ${(this.y??0).toLocaleString('fa-IR')}`;},style:{fontFamily:'Vazirmatn',textOutline:'none',color:'var(--report-chart-label)'}}}},series:[{type:'pie',name:'دیدگاه‌ها',data:[{name:'تأییدشده',y:c.approved,color:'#22c55e'},{name:'تأییدنشده',y:c.unapproved,color:'#f59e0b'}]}]};}}
