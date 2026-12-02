import { Injectable, signal } from '@angular/core';
import { Fish24RoleId } from '../../../../core/fish24/models/fish24-role.model';
import { normalizeFish24Digits } from '../../../../core/fish24/financial/fish24-financial-preview.service';
import { BusinessUserRecord } from '../users/business-user-preview.service';
import { addJalaliDays, currentTehranJalaliDate, fish24ReportPeriodBounds, tehranSaturdayWeekday } from '../../../../core/fish24/reports/fish24-report-calendar';
import { Fish24RoleStore } from '../../../../core/fish24/roles/fish24-role.store';

export type InternalSmsSource = 'user-direct' | 'user-group' | 'invoice-direct' | 'transaction-direct';
export type InternalSmsSenderRole = Fish24RoleId;

export interface InternalSentSmsRecord {
  readonly id: string;
  readonly sentAt: string;
  readonly employerId: string;
  readonly mobile: string;
  readonly employerName: string;
  readonly employerCompanyName: string | null;
  readonly message: string;
  readonly senderRole: InternalSmsSenderRole;
  readonly source: InternalSmsSource;
  readonly submissionKey: string;
}

interface CompletedMockSmsInput {
  readonly recipient: BusinessUserRecord;
  readonly message: string;
  readonly senderRole: Fish24RoleId;
  readonly source: InternalSmsSource;
  readonly submissionKey: string;
  readonly sentAt?: string;
}

// Explicit preview-only records. They represent in-scope internal-panel sends,
// not production history and not the customer data shown in the legacy screenshot.
function reportDemoSms(now:Date):readonly InternalSentSmsRecord[]{const today=currentTehranJalaliDate(now);const previous=fish24ReportPeriodBounds('month',today,tehranSaturdayWeekday(now)).previous!.start!;const row=(id:string,sentAt:string,senderRole:InternalSmsSenderRole,employerId:string,mobile:string,name:string):InternalSentSmsRecord=>({id,sentAt,employerId,mobile,employerName:name,employerCompanyName:null,message:'پیام دستی نمایشی گزارشات عمومی',senderRole,source:'user-direct',submissionKey:`report-${id}`});return[
  row('5004',today,'super-admin','1001','09121234567','مریم احمدی'),row('5005',today,'sales-expert','1002','09129876543','رضا کریمی'),row('5006',today,'support-expert','1007','09123334455','حامد اکبری'),row('5007',today,'super-admin','1002','09129876543','رضا کریمی'),
  row('5008',previous,'sales-expert','1001','09121234567','مریم احمدی'),row('5009',addJalaliDays(previous,1),'support-expert','1007','09123334455','حامد اکبری')
];}
const PREVIEW_HISTORY: readonly InternalSentSmsRecord[] = [
  { id: '5003', sentAt: '1405/06/22', employerId: '1001', mobile: '09121234567', employerName: 'مریم احمدی', employerCompanyName: 'مجموعه نمونه سپهر', message: 'درخواست شما در پنل داخلی بررسی شد. در صورت نیاز به راهنمایی بیشتر با تیم پشتیبانی در تماس باشید.', senderRole: 'support-expert', source: 'user-direct', submissionKey: 'preview-5003' },
  { id: '5002', sentAt: '1405/06/21', employerId: '1002', mobile: '09129876543', employerName: 'رضا کریمی', employerCompanyName: 'شرکت راهکار نوین', message: 'اطلاعات حساب کاربری شما در پیش‌نمایش پنل داخلی بررسی شد.', senderRole: 'sales-expert', source: 'user-group', submissionKey: 'preview-5002' },
  { id: '5001', sentAt: '1405/06/20', employerId: '1007', mobile: '09123334455', employerName: 'حامد اکبری', employerCompanyName: 'کارگاه توسعه پارس', message: 'فاکتور شماره 00022343 در فهرست فاکتورهای رسمی قابل مشاهده است.', senderRole: 'super-admin', source: 'invoice-direct', submissionKey: 'preview-5001' },
  ...reportDemoSms(new Date())
];

@Injectable({ providedIn: 'root' })
export class InternalSmsHistoryPreviewService {
  private readonly roleStore: Fish24RoleStore;
  constructor(roleStore?: Fish24RoleStore) { this.roleStore = roleStore ?? new Fish24RoleStore(); }
  private readonly recordsState = signal<readonly InternalSentSmsRecord[]>(PREVIEW_HISTORY);
  private submissionSequence = 0;
  private recordSequence = 5009;

  readonly records = this.recordsState.asReadonly();

  nextSubmissionKey(scope: InternalSmsSource): string {
    this.submissionSequence += 1;
    return `${scope}-${this.submissionSequence}`;
  }

  recordCompletedMockSend(input: CompletedMockSmsInput): boolean {
    const message = input.message.trim();
    const mobile = normalizeFish24Digits(input.recipient.mobile).replace(/\D/g, '');
    if (!this.isInternalRole(input.senderRole) || !input.recipient.roles.includes('employer') || !message || !/^09\d{9}$/.test(mobile) || !input.submissionKey.trim()) return false;
    if (this.recordsState().some(record => record.submissionKey === input.submissionKey)) return false;

    this.recordSequence += 1;
    const record: InternalSentSmsRecord = {
      id: String(this.recordSequence),
      sentAt: input.sentAt ?? this.currentJalaliDate(),
      employerId: String(input.recipient.id),
      mobile,
      employerName: input.recipient.fullName?.trim() || mobile,
      employerCompanyName: input.recipient.companyName.trim() || null,
      message,
      senderRole: input.senderRole,
      source: input.source,
      submissionKey: input.submissionKey.trim()
    };
    this.recordsState.update(records => [record, ...records]);
    return true;
  }

  canExport(roles: readonly Fish24RoleId[]): boolean {
    return roles.some(role => (role === 'super-admin' || role === 'sales-expert') && this.hasSmsHistoryAccess(role));
  }

  private isInternalRole(role: Fish24RoleId): role is InternalSmsSenderRole {
    return this.hasSmsHistoryAccess(role);
  }

  private hasSmsHistoryAccess(roleId: Fish24RoleId): boolean {
    const role = this.roleStore.role(roleId);
    return !!role && role.kind === 'internal' && role.isActive && !role.isRemoved && role.permissionCodes.includes(1007);
  }

  private currentJalaliDate(): string {
    const parts = new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-latn', { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value ?? '';
    return `${value('year')}/${value('month')}/${value('day')}`;
  }
}
