import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { BookingCreateFacade } from '../../facade/booking-create.facade';

@Component({
  selector: 'app-booking-create-form',
  imports: [DatePipe],
  templateUrl: './booking-create-form.component.html',
  styleUrl: './booking-create-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BookingCreateFormComponent {
  protected readonly facade = inject(BookingCreateFacade);
  readonly created = output<void>();

  onSubmit(event: SubmitEvent): void {
    event.preventDefault();
    this.facade.submit(() => this.created.emit());
  }
}
