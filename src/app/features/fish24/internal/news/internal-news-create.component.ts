import {ContentSkeletonComponent} from '../../../../shared/ui/content-skeleton.component';
import {Component, inject, OnInit, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Router, RouterLink} from '@angular/router';
import {firstValueFrom, timeout} from 'rxjs';

const API = '/api/internal/news';
const MAX_IMAGE = 5 * 1024 * 1024;
const MAX_INT = 2147483647;
interface Category { id: number; name: string }
interface Run { text: string; bold: boolean; italic: boolean }

@Component({
  standalone: true,
  imports:[ContentSkeletonComponent,FormsModule, RouterLink],
  template: `
    <section dir="rtl" class="mx-auto max-w-4xl min-w-0 space-y-4">
      <header class="flex flex-wrap justify-between gap-3">
        <h1 class="text-2xl font-black">ایجاد خبر</h1>
        <a routerLink="/fish24/internal/news">بازگشت به فهرست</a>
      </header>
      @if (loading()) { <app-content-skeleton shape="form" /> }
      @if (categoryError()) {
        <p role="alert">{{categoryError()}} <button type="button" (click)="load()">تلاش دوباره</button></p>
      }
      <form (ngSubmit)="save()">
        <fieldset [disabled]="saving() || confirmed() || uncertain()" class="grid min-w-0 gap-4 rounded-xl border border-border p-4 sm:grid-cols-2">
          @for (field of fields; track field.key) {
            <label>{{field.label}}
              <input class="control" required [maxlength]="field.limit" [name]="field.key" [(ngModel)]="draft[field.key]"
                [attr.aria-invalid]="fieldError() === field.key ? 'true' : null"
                [attr.aria-describedby]="fieldError() === field.key ? 'news-field-error' : null">
              @if (fieldError() === field.key) { <span id="news-field-error" role="alert" class="text-danger">{{error()}}</span> }
            </label>
          }
          <label>دسته‌بندی
            <select class="control" required name="category" [(ngModel)]="categoryId">
              <option [ngValue]="null" disabled>یک دسته انتخاب کنید</option>
              @for (category of categories(); track category.id) { <option [ngValue]="category.id">{{category.name}}</option> }
            </select>
          </label>
          <label>ترتیب نمایش<input class="control" type="number" required min="0" max="2147483647" step="1" name="order" [(ngModel)]="order"></label>
          <label>وضعیت<select class="control" name="active" [(ngModel)]="active"><option [ngValue]="true">فعال</option><option [ngValue]="false">غیرفعال</option></select></label>
          <label class="min-w-0">تصویر اصلی
            <input class="control" type="file" accept="image/jpeg,.jpg,.jpeg" name="picture" (change)="choose($event)">
            <small>JPEG تا ۵ مگابایت، حداکثر ۴۰۹۶ پیکسل در هر ضلع و ۸ میلیون پیکسل در مجموع.</small>
          </label>
          <div class="space-y-3 sm:col-span-2">
            <h2 class="font-bold">متن خبر</h2>
            <p class="text-sm text-muted">پاراگراف، تیتر، پررنگ و مورب. جدول، پیوند و تصویر داخل متن پشتیبانی نمی‌شوند.</p>
            @for (block of blocks; track block; let i = $index) {
              <div class="space-y-2 rounded-lg border border-border p-3">
                <label>نوع بخش<select class="control" [name]="'heading'+i" [(ngModel)]="block.heading">
                  <option [ngValue]="0">پاراگراف</option>
                  @for (level of levels; track level) { <option [ngValue]="level">تیتر {{level}}</option> }
                </select></label>
                @for (run of block.runs; track run; let j = $index) {
                  <div class="flex flex-wrap gap-3">
                    <textarea class="control" [attr.aria-label]="'متن بخش '+(i+1)+'، قطعه '+(j+1)" [name]="'text'+i+'-'+j" [(ngModel)]="run.text"></textarea>
                    <label><input type="checkbox" [name]="'bold'+i+'-'+j" [(ngModel)]="run.bold"> پررنگ</label>
                    <label><input type="checkbox" [name]="'italic'+i+'-'+j" [(ngModel)]="run.italic"> مورب</label>
                    @if (block.runs.length > 1) { <button type="button" (click)="block.runs.splice(j, 1)">حذف قطعه</button> }
                  </div>
                }
                <button type="button" class="secondary" (click)="addRun(block.runs)" [disabled]="runCount >= 2000">افزودن قطعه متن</button>
                @if (blocks.length > 1) { <button type="button" class="secondary" (click)="blocks.splice(i, 1)">حذف بخش</button> }
              </div>
            }
            <button type="button" class="secondary" (click)="addBlock()" [disabled]="blocks.length >= 1000 || runCount >= 2000">افزودن بخش</button>
          </div>
          <button type="submit" class="rounded-lg bg-blue-600 px-4 py-2 text-white" [disabled]="loading() || !!categoryError()">{{saving() ? 'در حال ثبت…' : 'ثبت خبر'}}</button>
        </fieldset>
        @if (error() && !fieldError()) { <p role="alert" class="mt-3 text-danger">{{error()}}</p> }
        @if (createdId(); as id) { <a [routerLink]="['/fish24/internal/news',id]">مشاهدهٔ خبر ثبت‌شده</a> }
      </form>
    </section>
  `,
  styles: [`
    .control {display:block;width:100%;min-width:0;margin-top:.35rem;border:1px solid rgb(var(--color-border));border-radius:.65rem;background:rgb(var(--color-surface));padding:.55rem}
    .secondary {padding:.4rem .7rem;border:1px solid rgb(var(--color-border));border-radius:.55rem}
  `]
})
export class InternalNewsCreateComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  readonly fields = [
    {key:'title',label:'عنوان خبر',limit:100}, {key:'slug',label:'نشانی خبر (اسلاگ)',limit:300},
    {key:'shortDescription',label:'توضیحات کوتاه',limit:300}, {key:'imageAlt',label:'متن جایگزین تصویر',limit:100},
    {key:'imageTitle',label:'عنوان تصویر',limit:100}, {key:'keywords',label:'کلمات کلیدی',limit:160},
    {key:'metaDescription',label:'توضیحات متا',limit:280},
  ] as const;
  readonly draft = {title:'',slug:'',shortDescription:'',imageAlt:'',imageTitle:'',keywords:'',metaDescription:''};
  readonly levels = [1,2,3,4,5,6];
  readonly blocks: {heading:number; runs:Run[]}[] = [];
  readonly categories = signal<Category[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly confirmed = signal(false);
  readonly uncertain = signal(false);
  readonly createdId = signal<number|null>(null);
  readonly categoryError = signal('');
  readonly error = signal('');
  readonly fieldError = signal<'slug'|'title'|null>(null);
  categoryId: number|null = null;
  order: number|null = 0;
  active = true;
  file: File|null = null;

  ngOnInit() { this.addBlock(); this.load(); }

  load() {
    this.loading.set(true);
    this.categoryError.set('');
    this.http.get<{categories:Category[]}>(API).pipe(timeout(20000)).subscribe({
      next: response => {
        this.categories.set((response.categories ?? []).filter(item =>
          Number.isInteger(item.id) && item.id > 0 && item.id <= MAX_INT));
        this.loading.set(false);
        if (!this.categories().length) this.categoryError.set('دسته‌ای برای انتخاب در دسترس نیست.');
      },
      error: () => { this.loading.set(false); this.categoryError.set('دریافت دسته‌ها انجام نشد.'); }
    });
  }

  get runCount() { return this.blocks.reduce((sum, block) => sum + block.runs.length, 0); }

  addBlock() {
    const runs: Run[] = [];
    this.addRun(runs);
    this.blocks.push({heading:0, runs});
  }

  addRun(runs:Run[]) { runs.push({text:'', bold:false, italic:false}); }

  choose(event: Event) { this.file = (event.target as HTMLInputElement).files?.[0] ?? null; }

  async save() {
    if (this.saving() || this.confirmed() || this.uncertain() || this.loading()) return;
    this.error.set('');
    this.fieldError.set(null);
    const file = this.file;
    const {categoryId, order, active} = this;
    const draft = {...this.draft};
    const body = this.blocks.map(block => ({heading:block.heading, runs:block.runs.map(run => ({...run}))}));
    if (this.fields.some(field => !draft[field.key].trim() || draft[field.key].length > field.limit)) {
      this.error.set('همهٔ فیلدهای اطلاعات خبر را در محدودهٔ مجاز تکمیل کنید.'); return;
    }
    const slug = draft.slug;
    if (!/^[a-z0-9\u0600-\u06ff]+(?:-[a-z0-9\u0600-\u06ff]+)*$/.test(slug) ||
        /[يك]/.test(slug) || !/^[\p{L}\p{Nd}-]+$/u.test(slug)) {
      this.fieldError.set('slug');
      this.error.set('نشانی را با حروف فارسی یا انگلیسی کوچک، عدد و خط تیره وارد کنید.'); return;
    }
    if (!Number.isInteger(categoryId) || !this.categories().some(category => category.id === categoryId) ||
        order === null || !Number.isInteger(order) || order < 0 || order > MAX_INT) {
      this.error.set('یک دستهٔ معتبر و ترتیب نمایش معتبر انتخاب کنید.'); return;
    }
    const runs = body.flatMap(block => block.runs);
    if (!runs.some(run => run.text.trim()) || runs.length > 2000 ||
        runs.reduce((sum, run) => sum + run.text.length, 0) > 100000) {
      this.error.set('متن خبر را وارد کنید. سقف متن ۱۰۰ هزار نویسه است.'); return;
    }
    if (!file || file.type !== 'image/jpeg' || !file.size || file.size > MAX_IMAGE) {
      this.error.set('تصویر JPEG معتبر با حجم حداکثر ۵ مگابایت انتخاب کنید.'); return;
    }
    this.saving.set(true);
    let submitted = false;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) {
        this.error.set('تصویر JPEG معتبر انتخاب کنید.'); return;
      }
      let binary = '';
      for (let offset = 0; offset < bytes.length; offset += 16384) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
      }
      const payload = {...draft, categoryId, order, active, body, imageBase64:btoa(binary)};
      const csrf = document.cookie.split('; ').find(item => item.startsWith('__Host-fish24_csrf_v1='))?.split('=').slice(1).join('') ?? '';
      submitted = true;
      const response = await firstValueFrom(this.http.post<{id:number}>(API, payload,
        {observe:'response', headers:{'X-CSRF-Token':csrf}}).pipe(timeout(30000)));
      const id = response.body?.id;
      if (response.status !== 201 || typeof id !== 'number' || !Number.isInteger(id) || id < 1 || id > MAX_INT) {
        this.markUncertain(); return;
      }
      this.createdId.set(id);
      this.confirmed.set(true);
      await this.router.navigate(['/fish24/internal/news', id]);
    } catch (error) {
      if (this.confirmed()) return;
      if (!submitted) { this.error.set('خواندن فایل تصویر انجام نشد.'); return; }
      if (!(error instanceof HttpErrorResponse) || error.status === 0 || error.status >= 500) {
        this.markUncertain(); return;
      }
      const code = error.error?.error?.code ?? error.error?.code;
      if (error.status === 409 && code === 'SLUG_CONFLICT') {
        this.fieldError.set('slug'); this.error.set('این نشانی با نشانی خبر دیگری تداخل دارد.');
      } else if (error.status === 409 && code === 'DUPLICATE_TITLE') {
        this.fieldError.set('title'); this.error.set('این عنوان قبلاً ثبت شده است.');
      } else {
        this.error.set(error.status === 403 ? 'دسترسی ثبت خبر مجاز نیست یا نشست معتبر نیست.' :
          error.status === 413 ? 'حجم اطلاعات و تصویر بیش از حد مجاز است.' :
          'ثبت خبر انجام نشد. اطلاعات، دسته و تصویر را بررسی کنید.');
      }
    } finally { this.saving.set(false); }
  }

  private markUncertain() {
    this.uncertain.set(true);
    this.error.set('نتیجهٔ ثبت مشخص نیست. پیش از ارسال دوباره، فهرست اخبار را بررسی کنید.');
  }
}
