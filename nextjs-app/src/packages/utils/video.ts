// Igual a training.valid_video_url: solo YouTube y Vimeo (ADR-020).
const VIDEO = /^https:\/\/((www\.|m\.)?youtube\.com\/(watch\?v=|shorts\/)[A-Za-z0-9_-]+|youtu\.be\/[A-Za-z0-9_-]+|(www\.)?vimeo\.com\/[0-9]+|player\.vimeo\.com\/video\/[0-9]+)([?&/][^\s<>"]*)?$/
export const isVideoUrl = (url: string): boolean => url.length <= 300 && VIDEO.test(url)
