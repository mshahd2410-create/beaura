import { supabase } from '@/lib/supabase';

type BookingNotification = {
  userId: string;
  bookingId: string;
  type: 'booking_created' | 'booking_confirmed' | 'booking_rejected' | 'booking_cancelled' | 'completion_pending' | 'dispute_opened' | 'admin_update' | 'travel_fee_quote' | 'travel_fee_accepted' | 'travel_fee_declined' | 'new_message' | 'reschedule_requested' | 'reschedule_accepted' | 'reschedule_declined';
  title: string;
  message: string;
  href?: string | null;
};

export async function createBookingNotification(input: BookingNotification) {
  const { error } = await supabase.rpc('create_booking_notification', {
    p_user_id: input.userId,
    p_booking_id: input.bookingId,
    p_type: input.type,
    p_title: input.title,
    p_message: input.message,
    p_href: input.href ?? null,
  });
  if (error) {
    console.warn('Could not create booking notification:', error.message);
    return { success: false, error };
  }
  return { success: true };
}
