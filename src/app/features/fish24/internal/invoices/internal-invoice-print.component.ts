import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import type { EmployerInvoicePartyPreview } from '../../employer/invoices/employer-invoice-preview.data';

type Party = { [K in keyof EmployerInvoicePartyPreview]: string | null };

interface PrintInvoice {
  sourceIdentity: string;
  invoiceNumber: string;
  issuedAt: string;
  mobile: string | null;
  seller: Party;
  buyer: Party;
  line: {
    code: null;
    description: string | null;
    quantity: null;
    unit: null;
    unitAmountRial: null;
    totalAmountRial: string;
    discountAmountRial: string;
    afterDiscountAmountRial: string;
    taxAmountRial: string;
    finalAmountRial: string;
  };
}

@Component({
  selector: 'app-internal-invoice-print',
  standalone: true,
  imports: [ContentSkeletonComponent, RouterLink],
  templateUrl: '../../official-invoice.html',
  styleUrl: '../../official-invoice.css'
})
export class InternalInvoicePrintComponent {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly formatter = new Intl.NumberFormat('en-US');
  readonly returnRoute = '/fish24/internal/invoices';
  readonly showSignature = false;
  readonly invoice = signal<PrintInvoice | null>(null);
  readonly status = signal('');

  get mobile(): string | null {
    return this.invoice()?.mobile ?? null;
  }

  constructor() {
    this.route.paramMap.pipe(
      switchMap(params => {
        this.invoice.set(null);
        this.status.set('');
        const id = params.get('sourceIdentity') ?? '';
        if (!/^issued-[1-9][0-9]{0,9}$/.test(id)) return of(null);
        return this.http.get<PrintInvoice>('/api/internal/invoices/' + id + '/print').pipe(
          catchError(() => of(null))
        );
      }),
      takeUntilDestroyed()
    ).subscribe(invoice => {
      if (!invoice || invoice.sourceIdentity !== this.route.snapshot.paramMap.get('sourceIdentity')) {
        this.status.set('فاکتور برای چاپ در دسترس نیست.');
        return;
      }
      this.invoice.set(invoice);
    });
  }

  formatAmount(value: string): string {
    return this.formatter.format(BigInt(value));
  }

  async printInvoice(): Promise<void> {
    const current = this.invoice();
    if (!current) return;
    await document.fonts.load('13px "Fish24OfficialInvoiceIranSans"');
    await document.fonts.ready;
    if (current === this.invoice()) window.print();
  }
}
