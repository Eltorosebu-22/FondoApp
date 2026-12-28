export type Audience = 'athletes' | 'public'
export interface ContentItemInterface { id: string; kind: 'video' | 'tip' | 'workout'; title: string; body: string; videoUrl: string; audience: Audience; isDeleted: boolean; removedReason: string | null }
export interface ContentPageInterface { items: ContentItemInterface[]; workouts: { id: string; title: string }[]; isListed: boolean }
