export type ReminderHours = 1 | 2 | 3 | 6 | 12
export interface NoticeSettingsInterface {
  athlete_day_before: boolean; athlete_before: boolean; athlete_before_hours: number; athlete_workouts: boolean
  coach_morning: boolean; coach_before: boolean; coach_before_hours: number; coach_bookings: boolean; coach_cancellations: boolean; coach_requests: boolean; coach_workout_done: boolean
}
export interface AccountInterface { name: string; brand: string; email: string; city: string }
export interface ContactInterface { whatsapp: string; greeting: string; replyHours: string; email: string; visibility: 'athletes' | 'public' | 'nobody'; bookingUrl: string; videoRoomUrl: string }
export interface PreferencesInterface { weight: 'kg' | 'lb'; distance: 'km' | 'mi'; weekStart: 'monday' | 'sunday'; timezone: string }
export interface SettingsInterface { account: AccountInterface; contact: ContactInterface; preferences: PreferencesInterface; notices: NoticeSettingsInterface; photo: { tenantId: string; at: string | null } }
