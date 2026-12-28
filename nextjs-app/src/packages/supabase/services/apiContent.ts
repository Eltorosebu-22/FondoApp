import type { Audience, ContentItemInterface, ContentPageInterface } from '@/packages/types/ContentInterface'
import { run, type Result } from '@/packages/utils/result'
import type { Db } from '../client'
import { supaReadWorkouts } from './apiWorkouts'

export const supaReadContent = async (db: Db, tenantId: string): Promise<Result<ContentPageInterface>> => {
  const c = db.schema('coaching')
  const [contents, removed, workouts, removedWorkouts, profile] = await Promise.all([
    run(c.from('contents').select('id, kind, title, body, video_url, audience, deleted_at').eq('tenant_id', tenantId).order('created_at', { ascending: false })),
    run(c.from('content_removals').select('content_id, reason').eq('tenant_id', tenantId)),
    supaReadWorkouts(db, tenantId),
    run(db.schema('training').from('workout_removals').select('workout_id, reason').eq('tenant_id', tenantId)),
    run(c.from('coach_profiles').select('listing_status').eq('tenant_id', tenantId).maybeSingle()),
  ])
  for (const part of [contents, removed, workouts, removedWorkouts, profile]) if (part.error) return part
  const reasons = new Map([...(removed.data ?? []).map((r) => [r.content_id, r.reason] as const), ...(removedWorkouts.data ?? []).map((r) => [r.workout_id, r.reason] as const)])
  const alive = (workouts.data ?? []).filter((w) => !w.deleted)
  return {
    data: {
      items: [
        ...(contents.data ?? []).map((x): ContentItemInterface => ({ id: x.id, kind: x.kind as 'video' | 'tip', title: x.title, body: x.body ?? '', videoUrl: x.video_url ?? '', audience: x.audience as Audience, isDeleted: x.deleted_at !== null, removedReason: reasons.get(x.id) ?? null })),
        ...alive.filter((w) => w.visibility !== 'private').map((w): ContentItemInterface => ({ id: w.id, kind: 'workout', title: w.title, body: '', videoUrl: '', audience: w.visibility as Audience, isDeleted: false, removedReason: reasons.get(w.id) ?? null })),
      ],
      workouts: alive.filter((w) => w.visibility === 'private' && !w.isEmpty).map((w) => ({ id: w.id, title: w.title })),
      isListed: profile.data?.listing_status === 'listed',
    },
    error: null,
  }
}
export const supaSaveContent = (db: Db, x: ContentItemInterface) =>
  run(db.schema('coaching').rpc('save_content', {
    p_id: x.id, p_kind: x.kind, p_title: x.title, p_audience: x.audience, p_published: true, ...(x.body.trim() ? { p_body: x.body } : {}), ...(x.kind === 'video' ? { p_video_url: x.videoUrl.trim() } : {}),
  }))
export const supaDeleteContent = (db: Db, id: string, deleted: boolean) => run(db.schema('coaching').rpc('set_content_deleted', { p_id: id, p_deleted: deleted }))
