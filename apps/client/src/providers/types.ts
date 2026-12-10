export type ProviderProfile = {
  id: number;
  role: 'provider' | 'taker' | 'admin';
  name: string | null;
  email: string;
  location: string | null;
  profile_pic: string | null;
  profile_photo_url: string | null;
  category_id: number | null;
  category_name: string | null;
  service_price_npr: number | null;
  latitude: number | null;
  longitude: number | null;
  verification_status: 'pending' | 'approved' | 'rejected' | null;
  rejection_reason: string | null;
  citizenship_front_url: string | null;
  citizenship_back_url: string | null;
  citizenship_created_at: string | null;
  citizenship_updated_at: string | null;
};

export type ProviderBookingStatus =
  | 'pending'
  | 'accepted'
  | 'in_progress'
  | 'completed'
  | 'declined'
  | 'cancelled';

export type ProviderBooking = {
  id: number | string;
  customer_id: number;
  booking_reference_number: number;
  title: string;
  description: string;
  budget: string | null;
  location: string;
  customer_location: string | null;
  customer_profile_pic: string | null;
  service_address: string | null;
  customer_phone: string | null;
  scheduled_at: string | null;
  status: ProviderBookingStatus;
  created_at: string;
  accepted_at: string | null;
  completed_at: string | null;
  is_hidden: boolean;
  chat_expired: boolean;
  customer_name: string;
  customer_email: string;
  rating: number | null;
  review_comment: string | null;
  review_created_at: string | null;
};

export type ProviderMessage = {
  id: number | string;
  body: string;
  created_at: string;
  sender_id: number;
  sender_name: string;
};

export type ProviderReview = {
  id: number;
  rating: number;
  comment: string;
  created_at: string;
  customer_name: string;
  customer_profile_pic: string | null;
  booking_title: string;
};

export type ProviderReviewSummary = {
  reviews: ProviderReview[];
  average_rating: number;
  total_reviews: number;
};
