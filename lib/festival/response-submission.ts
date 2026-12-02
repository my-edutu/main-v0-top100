import { z } from 'zod'
import { festivalDispatchSchema, festivalRsvpSchema, type FestivalDispatch, type FestivalRsvp } from './interest'
import { internationalDispatchSchema } from './international-dispatch'
import { IWO_DISPATCH_TYPE, iwoDispatchSchema } from './iwo-dispatch'

export type FestivalResponseSubmission = { rsvp: FestivalRsvp } | { dispatch: FestivalDispatch }

export const festivalResponseSubmissionSchema = z.union([
  z.object({ rsvp: festivalRsvpSchema }).strict(),
  z.object({ dispatch: festivalDispatchSchema }).strict(),
  z.object({ internationalDispatch: internationalDispatchSchema }).strict(),
  z.object({ iwoDispatch: iwoDispatchSchema }).strict(),
]).transform((submission): FestivalResponseSubmission => {
  if ('iwoDispatch' in submission) return { dispatch: { ...submission.iwoDispatch, requestType: IWO_DISPATCH_TYPE } }
  if ('internationalDispatch' in submission) return { dispatch: submission.internationalDispatch }
  return submission
})
