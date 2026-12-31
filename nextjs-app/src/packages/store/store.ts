import { combineReducers, configureStore } from '@reduxjs/toolkit'
import { adminSlice } from './slices/admin.slice'
import { agendaSlice } from './slices/agenda.slice'
import { athleteSlice } from './slices/athlete.slice'
import { billingSlice } from './slices/billing.slice'
import { bookingSlice } from './slices/booking.slice'
import { builderReducer } from './slices/builder.slice'
import { calendarSlice } from './slices/calendar.slice'
import { catalogSlice } from './slices/catalog.slice'
import { contentSlice } from './slices/content.slice'
import { feesSlice } from './slices/fees.slice'
import { lastResultsReducer } from './slices/lastResults.slice'
import { noticesSlice } from './slices/notices.slice'
import { noticeSettingsSlice } from './slices/noticeSettings.slice'
import { profileSlice } from './slices/profile.slice'
import { progressSlice } from './slices/progress.slice'
import { enrollmentsSlice } from './slices/enrollments.slice'
import { programReducer } from './slices/program.slice'
import { programsSlice } from './slices/programs.slice'
import { rosterReducer } from './slices/roster.slice'
import { sessionReducer } from './slices/session.slice'
import { settingsSlice } from './slices/settings.slice'
import { techniqueSlice } from './slices/technique.slice'
import { uiReducer } from './slices/ui.slice'
import { weekReducer } from './slices/week.slice'
import { workoutsSlice } from './slices/workouts.slice'

// Fuera de makeStore: combineReducers usa Math.random() y Next no lo permite al prerenderizar.
const reducer = combineReducers({
  admin: adminSlice.reducer,
  agenda: agendaSlice.reducer,
  athlete: athleteSlice.reducer,
  billing: billingSlice.reducer,
  booking: bookingSlice.reducer,
  builder: builderReducer,
  calendar: calendarSlice.reducer,
  catalog: catalogSlice.reducer,
  content: contentSlice.reducer,
  fees: feesSlice.reducer,
  lastResults: lastResultsReducer,
  notices: noticesSlice.reducer,
  noticeSettings: noticeSettingsSlice.reducer,
  profile: profileSlice.reducer,
  progress: progressSlice.reducer,
  enrollments: enrollmentsSlice.reducer,
  program: programReducer,
  programs: programsSlice.reducer,
  roster: rosterReducer,
  session: sessionReducer,
  settings: settingsSlice.reducer,
  technique: techniqueSlice.reducer,
  ui: uiReducer,
  week: weekReducer,
  workouts: workoutsSlice.reducer,
})

export const makeStore = () => configureStore({ reducer })

export type AppStore = ReturnType<typeof makeStore>
export type RootState = ReturnType<AppStore['getState']>
