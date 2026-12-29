import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, switchMap, timeout, catchError, of } from 'rxjs';
import { ServerAccount } from './server-accounts.component';
@Component({selector:'app-server-account-detail',standalone:true,imports: [ContentSkeletonComponent, RouterLink,IconComponent],styleUrl:'../../../../shared/ui/data-list/server-list.css',template:`
<main dir="rtl" class="list-page"><header class="page-heading"><div class="heading-icon"><ui-icon name="user" [size]="28" /></div><div><h1>جزئیات حساب</h1><p>اطلاعات حساب در سامانه</p></div></header>
@if(error()){<p role="alert" class="text-danger">{{error()}}</p><button class="toolbar-button" (click)="load()">تلاش مجدد</button>}
@if(account();as a){<a class="primary" [routerLink]="['/fish24/internal/users',a.id,'edit']">ویرایش</a><dl class="list-card detail-fields"><div><dt>شناسه</dt><dd><bdi>{{a.id}}</bdi></dd></div><div><dt>نام</dt><dd>{{a.full_name || '—'}}</dd></div><div><dt>موبایل</dt><dd><bdi>{{a.mobile}}</bdi></dd></div><div><dt>ایمیل</dt><dd class="break-all"><bdi>{{a.email || '—'}}</bdi></dd></div><div><dt>نقش</dt><dd>{{a.role_name || a.role_id}}</dd></div><div><dt>وضعیت حساب</dt><dd>{{a.is_active?'فعال':'غیرفعال'}}</dd></div><div><dt>وضعیت نقش</dt><dd>{{a.role_is_removed===null?'ثبت نشده':a.role_is_removed?'غیرفعال':'فعال'}}</dd></div></dl>}@else if(!error()){<app-content-skeleton shape="detail" label="در حال دریافت…" />}
<a routerLink="/fish24/internal/users" class="toolbar-button justify-self-start text-primary">بازگشت به فهرست حساب‌ها</a></main>`})
export class ServerAccountDetailComponent {
 private http=inject(HttpClient);private route=inject(ActivatedRoute);private destroy=inject(DestroyRef);
 private request?:Subscription;
 readonly account=signal<ServerAccount|null>(null);readonly error=signal('');
 constructor(){this.load();}
 load(){this.request?.unsubscribe();this.request=this.route.paramMap.pipe(switchMap(p=>{this.account.set(null);this.error.set('');return this.http.get<ServerAccount>('/api/internal/accounts/'+encodeURIComponent(p.get('id')||'')).pipe(timeout(15000),catchError((e:HttpErrorResponse)=>{this.error.set(e.status===404?'حساب یافت نشد.':e.status===403?'مجوز مشاهده حساب را ندارید.':e.status===401?'دوباره وارد شوید.':'دریافت اطلاعات انجام نشد.');return of(null);}));}),takeUntilDestroyed(this.destroy)).subscribe(a=>this.account.set(a));}
}
