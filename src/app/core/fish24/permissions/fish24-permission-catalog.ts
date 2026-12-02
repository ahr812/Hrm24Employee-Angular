import { Fish24PermissionCode } from '../models/fish24-role.model';

export interface Fish24PermissionCatalogItem {
  readonly code: Fish24PermissionCode;
  readonly label: string;
  readonly group: string;
  readonly note?: string;
}

/** Authoritative 29-code catalog recovered from the legacy permission exposer. */
export const FISH24_PERMISSION_CATALOG: readonly Fish24PermissionCatalogItem[] = [
  { code: 1001, label: 'گزارشات مالی', group: 'گزارش‌ها' },
  { code: 1002, label: 'گزارشات کاربران', group: 'گزارش‌ها' },
  { code: 1003, label: 'گزارشات تیکت', group: 'گزارش‌ها' },
  { code: 1004, label: 'گزارشات عمومی', group: 'گزارش‌ها' },
  { code: 1005, label: 'تنظیمات ارزش افزوده', group: 'مالی' },
  { code: 1006, label: 'لیست ارسال‌ها', group: 'مالی' },
  { code: 1007, label: 'لیست پیام کوتاه', group: 'پشتیبانی' },
  { code: 1008, label: 'لیست تیکت‌ها', group: 'پشتیبانی' },
  { code: 1009, label: 'مدیریت کاربران', group: 'هویت و دسترسی' },
  { code: 1010, label: 'مدیریت نقش‌ها', group: 'هویت و دسترسی' },
  { code: 1011, label: 'تخفیفات زمانی', group: 'تخفیف', note: 'پیاده‌سازی عملیات تخفیف در این فاز انجام نمی‌شود.' },
  { code: 1012, label: 'تخفیفات تعدادی', group: 'تخفیف', note: 'پیاده‌سازی عملیات تخفیف در این فاز انجام نمی‌شود.' },
  { code: 1013, label: 'تخفیفات کوپنی', group: 'تخفیف', note: 'پیاده‌سازی عملیات تخفیف در این فاز انجام نمی‌شود.' },
  { code: 1014, label: 'مدیریت قیمت‌گذاری', group: 'مالی' },
  { code: 1015, label: 'مدیریت اخبار', group: 'محتوا' },
  { code: 1016, label: 'دسته‌بندی اخبار', group: 'محتوا' },
  { code: 1017, label: 'مدیریت کامنت‌ها', group: 'محتوا' },
  { code: 1018, label: 'تنظیمات', group: 'تنظیمات' },
  { code: 1019, label: 'استان‌ها', group: 'جغرافیا' },
  { code: 1020, label: 'شهرستان‌ها', group: 'جغرافیا' },
  { code: 1021, label: 'شهرها', group: 'جغرافیا' },
  { code: 1022, label: 'پیام‌ها', group: 'پشتیبانی' },
  { code: 1023, label: 'سوالات متداول', group: 'محتوا' },
  { code: 1024, label: 'خبرنامه', group: 'محتوا' },
  { code: 1025, label: 'لیست تراکنش‌ها', group: 'مالی' },
  { code: 1026, label: 'تراکنش دستی', group: 'مالی' },
  { code: 1027, label: 'مدیریت حذف اسناد', group: 'اسناد' },
  { code: 1028, label: 'ورود به حساب کاربری کاربران', group: 'هویت و دسترسی' },
  { code: 1029, label: 'فاکتور رسمی (صدور و فهرست)', group: 'مالی', note: 'یک قابلیت مشترک برای هر دو عنوان Legacy است.' }
];

export const FISH24_PERMISSION_CODES = FISH24_PERMISSION_CATALOG.map(item => item.code);

export function isFish24PermissionCode(value: number): value is Fish24PermissionCode {
  return FISH24_PERMISSION_CODES.includes(value as Fish24PermissionCode);
}
