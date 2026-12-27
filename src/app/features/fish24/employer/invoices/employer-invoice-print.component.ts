import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  EMPLOYER_INVOICE_BUYER_PREVIEW,
  EMPLOYER_INVOICE_SELLER_PREVIEW,
  EmployerInvoicePreview
} from './employer-invoice-preview.data';
import { Fish24FinancialPreviewService } from '../../../../core/fish24/financial/fish24-financial-preview.service';

@Component({
  selector: 'app-employer-invoice-print',
  standalone: true,
  imports: [RouterLink],
  templateUrl: '../../official-invoice.html',
  styleUrl: '../../official-invoice.css'
})
export class EmployerInvoicePrintComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly financial = inject(Fish24FinancialPreviewService);
  private readonly amountFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

  readonly invoice = signal<(EmployerInvoicePreview & {
    seller: typeof EMPLOYER_INVOICE_SELLER_PREVIEW;
    buyer: typeof EMPLOYER_INVOICE_BUYER_PREVIEW;
  }) | null>(null);
  readonly returnRoute = '/fish24/employer/invoices';
  readonly showSignature = true;
  readonly mobile = '09000000000';
  readonly status = signal('');

  ngOnInit(): void {
    const invoiceId = Number(this.route.snapshot.paramMap.get('id'));
    const invoice = this.financial.findInvoice(invoiceId);

    if (!invoice) {
      void this.router.navigate(['/fish24/employer/invoices'], { replaceUrl: true });
      return;
    }

    this.invoice.set({ ...invoice, seller: EMPLOYER_INVOICE_SELLER_PREVIEW, buyer: EMPLOYER_INVOICE_BUYER_PREVIEW });
  }

  async printInvoice(): Promise<void> {
    await document.fonts.load('13px "Fish24OfficialInvoiceIranSans"');
    await document.fonts.ready;
    window.print();
  }

  formatAmount(amount: number): string {
    return this.amountFormatter.format(amount);
  }
}
