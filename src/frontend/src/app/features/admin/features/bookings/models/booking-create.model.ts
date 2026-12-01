export interface BookingShowtimeOption {
  id: number;
  movieTitle: string;
  branchName: string;
  hallName: string;
  startsAt: string;
  price: number;
}

export interface CreateBookingPayload {
  customerEmail: string;
  movieShowTimeId: number;
  seatIds: number[];
}
