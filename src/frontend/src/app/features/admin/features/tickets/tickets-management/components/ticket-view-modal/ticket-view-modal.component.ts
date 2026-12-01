import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, from, of, switchMap } from 'rxjs';
import { toDataURL } from 'qrcode';
import { TicketViewData as TicketViewDataModel } from '../../../models/ticket.models';

export type TicketViewData = TicketViewDataModel;

@Component({
  selector: 'app-ticket-view-modal',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ticket-view-modal.component.html',
  styleUrl: './ticket-view-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TicketViewModalComponent {
  readonly ticket = input.required<TicketViewData>();
  readonly closeModal = output<void>();
  readonly viewBooking = output<string>();

  readonly qrImage = toSignal(toObservable(this.ticket).pipe(switchMap(ticket =>
    ticket.qrToken ? from(toDataURL(ticket.qrToken, { width: 160, margin: 2 })).pipe(catchError(() => of(''))) : of(''),
  )), { initialValue: '' });

  onBackdropClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('ticket-modal-overlay')) {
      this.closeModal.emit();
    }
  }
}
