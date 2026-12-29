import { Injectable, signal } from '@angular/core';

export type DocumentPageValidationError =
  | 'no-mobile-marker'
  | 'multiple-mobile-markers'
  | 'duplicate-mobile';

export interface ReviewDraft {
  readonly file: File;
  readonly headers: Record<string, string>;
}

export interface ReviewQuote {
  readonly documentTitle: string;
  readonly companyName: string;
  readonly months: number;
  readonly expiresAt: string;
  readonly payable: string;
  readonly freeCredit: boolean;
  readonly pages: readonly {pageNumber: number; mobile: string}[];
}

export const DOCUMENT_PAGE_ERROR_LABELS: Readonly<Record<DocumentPageValidationError, string>> = {
  'no-mobile-marker': 'نشانگر موبایل در صفحه پیدا نشد.',
  'multiple-mobile-markers': 'بیش از یک نشانگر موبایل در صفحه پیدا شد.',
  'duplicate-mobile': 'شماره موبایل این صفحه در صفحه دیگری تکرار شده است.'
};

@Injectable({ providedIn: 'root' })
export class EmployerDocumentWorkflowService {
  private readonly current = signal<ReviewDraft | null>(null);
  readonly draft = this.current.asReadonly();

  prepare(draft: ReviewDraft): void {
    this.current.set(draft);
  }

  clear(): void {
    this.current.set(null);
  }
}
