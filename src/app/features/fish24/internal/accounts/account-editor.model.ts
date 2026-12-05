export type AccountValue=string|number|boolean|null;
export interface AccountEditor {id:string;version:string;active:boolean;approval:number;fields:Record<string,AccountValue>;images:Record<string,string|null>;}
export interface EditorOption {id:number;name:string;removed:boolean|null;parent_id?:number;}
export interface EditorField {key:string;label:string;kind?:'boolean'|'select'|'textarea'|'image';options?:{id:number;name:string}[];max?:number;}
const binary=[{id:0,name:'پیامک'},{id:1,name:'ایمیل'}];
export const ACCOUNT_SECTIONS:{title:string;fields:EditorField[]}[]=[
 {title:'مشخصات کاربر',fields:[
  {key:'mobile',label:'موبایل',max:11},{key:'full_name',label:'نام و نام خانوادگی',max:250},{key:'national_code',label:'کد ملی',max:10},{key:'email',label:'ایمیل',max:200},
  {key:'grade',label:'رتبه',kind:'select',options:[1,2,3,4,5].map(id=>({id,name:String(id)}))},{key:'expires_at',label:'تاریخ انقضای دسترسی (شمسی)'},
  {key:'role_id',label:'نقش اصلی',kind:'select'},{key:'has_credit',label:'آیا اعتبار دارد؟',kind:'boolean'},
  {key:'ticket_access',label:'مجاز به استفاده از بخش تیکت‌ها',kind:'boolean'},{key:'can_refund',label:'امکان درخواست استرداد وجه',kind:'boolean'}]},
 {title:'مشخصات صدور فاکتور',fields:[{key:'invoice_method',label:'نحوه ارسال فاکتور',kind:'select',options:[{id:0,name:'ارسال نشود'},{id:1,name:'پست'}]},
  {key:'postal_code',label:'کد پستی ارسال فاکتور',max:15},{key:'receiver_name',label:'نام تحویل گیرنده فاکتور',max:250},{key:'receiver_mobile',label:'موبایل تحویل گیرنده فاکتور',max:11},{key:'invoice_address',label:'آدرس ارسال فاکتور',kind:'textarea',max:1000}]},
 {title:'اطلاعات تکمیلی',fields:[{key:'profile_image',label:'عکس',kind:'image'},{key:'national_card_image',label:'عکس کارت ملی',kind:'image'},{key:'phone',label:'تلفن ثابت',max:11},
  {key:'province_id',label:'استان',kind:'select'},{key:'county_id',label:'شهرستان',kind:'select'},{key:'city_id',label:'شهر',kind:'select'},
  {key:'user_type',label:'نوع کاربر',kind:'select',options:[{id:0,name:'حقیقی'},{id:1,name:'حقوقی'}]},{key:'sex',label:'جنسیت',kind:'select',options:[{id:0,name:'مرد'},{id:1,name:'زن'}]}]},
 {title:'مشخصات شرکت حقوقی',fields:[{key:'newspaper_image',label:'تصویر روزنامه رسمی',kind:'image'},{key:'vat_image',label:'تصویر گواهی ارزش افزوده',kind:'image'},
  {key:'company_name',label:'نام شرکت یا مؤسسه',max:250},{key:'registration_number',label:'شماره ثبت',max:50},{key:'company_national_number',label:'شناسه ملی',max:20},{key:'economic_code',label:'کد اقتصادی',max:50},{key:'company_address',label:'آدرس شرکت',kind:'textarea',max:1000}]},
 {title:'مشخصات مسئول مالی',fields:[{key:'finance_name',label:'نام و نام خانوادگی مسئول مالی',max:250},{key:'finance_mobile',label:'موبایل مسئول مالی',max:11},{key:'finance_phone',label:'تلفن ثابت مسئول مالی',max:11},{key:'iban',label:'شماره شبا جهت برگشت وجه',max:26},{key:'gateway_closed',label:'درگاه پرداخت غیرفعال باشد',kind:'boolean'}]},
 {title:'نحوه اطلاع‌رسانی',fields:[{key:'ticket_notification',label:'اطلاع‌رسانی تیکت‌ها',kind:'select',options:binary},{key:'document_notification',label:'اطلاع‌رسانی ارسال اسناد',kind:'select',options:binary},{key:'transaction_notification',label:'اطلاع‌رسانی تراکنش‌ها',kind:'select',options:binary},{key:'postage_notification',label:'اطلاع‌رسانی مرسولات پستی',kind:'select',options:binary},{key:'discount_notification',label:'اطلاع‌رسانی تخفیفات',kind:'select',options:binary},{key:'newsletter',label:'اشتراک خبرنامه ایمیلی',kind:'boolean'}]}
];
export const CREATE_FIELDS:EditorField[]=[{key:'full_name',label:'نام کامل',max:250},{key:'mobile',label:'موبایل',max:11},{key:'national_code',label:'کد ملی',max:10},{key:'email',label:'ایمیل',max:200},{key:'birth_date',label:'تاریخ تولد',max:10},{key:'remark',label:'توضیحات',kind:'textarea',max:4000}];
export function accountCsrf(){return {'X-CSRF-Token':document.cookie.split('; ').find(c=>c.startsWith('__Host-fish24_csrf_v1='))?.split('=').slice(1).join('=')??''};}
export function accountError(e:any):string {
 const errors:Record<string,string>={DUPLICATE_MOBILE:'این موبایل قبلاً ثبت شده است.',STALE_RECORD:'اطلاعات هم‌زمان تغییر کرده است. صفحه را دوباره بارگذاری کنید.',VERSION_REQUIRED:'اطلاعات را دوباره دریافت کنید.',INVALID_FIELDS:'قالب یا اندازه یکی از فیلدها صحیح نیست.',INVALID_MOBILE:'موبایل باید ۱۱ رقم و با ۰۹ شروع شود.',INVALID_IMAGE:'تصویر باید PNG، JPEG یا WebP و حداکثر ۵ مگابایت باشد.',INVALID_GEOGRAPHY:'استان، شهرستان و شهر باید فعال و متعلق به یکدیگر باشند.',LAST_ADMIN:'غیرفعال‌کردن یا تغییر نقش آخرین مدیر فعال مجاز نیست.',SELF_DEACTIVATION:'نمی‌توانید حساب خودتان را غیرفعال کنید.',SELF_ROLE_CHANGE:'تغییر نقش خودتان از این فرم مجاز نیست.',ROLE_UNAVAILABLE:'نقش انتخاب‌شده فعال نیست.',AMBIGUOUS_PROFILE:'اطلاعات مرتبط حساب تکراری است؛ ذخیره برای جلوگیری از تغییر اشتباه متوقف شد.',EMPLOYER_REQUIRED:'تأیید فقط برای حساب کارفرما است.'};
 return errors[e.error?.error?.code]??(e.status===403?'مجوز این عملیات را ندارید.':e.status===401?'دوباره وارد شوید.':e.status===404?'حساب یافت نشد.':'نتیجه عملیات تأیید نشد؛ پیش از تلاش مجدد اطلاعات را تازه‌سازی کنید.');
}
const dateFormatter=new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-latn',{timeZone:'UTC',year:'numeric',month:'2-digit',day:'2-digit'});
export function displayAccountDate(iso:string):string{return dateFormatter.format(new Date(iso.slice(0,10)+'T12:00:00Z'));}
// Intl is the calendar authority; bounded search avoids a second leap-year algorithm.
export function accountDateToIso(value:string):string|null {
 const normalized=value.replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).trim();
 const m=/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(normalized);if(!m)return null;
 const y=+m[1];if(y<1200||y>1600)return null;const target=`${y}/${m[2].padStart(2,'0')}/${m[3].padStart(2,'0')}`;
 for(let offset=0;offset<370;offset++){const d=new Date(Date.UTC(y+621,2,19+offset));if(dateFormatter.format(d)===target)return d.toISOString().slice(0,10)+'T23:59:59.997';}
 return null;
}
